/**
 * The commit of the Timeweb App Platform deploy that is running this build,
 * read from the documented deploy list API:
 *   GET https://api.timeweb.cloud/api/v1/apps/{app_id}/deploys
 *   → { meta: { total }, deploys: [{ commit_sha, status, started_at, ended_at, … }] }
 *
 * Security:
 * - Requests go only to the fixed official HTTPS origin below; there is no
 *   override (tests inject `fetch` instead). Redirects are rejected, so the
 *   token is never sent anywhere else.
 * - The token is used only in the Authorization header. Nothing here logs or
 *   returns it; errors are reduced to short, fixed reasons.
 *
 * Reliability — a SHA is returned only when the deploy is identified beyond
 * doubt; everything else is an error (the caller then writes "unknown"):
 * - exactly ONE deploy is in progress (a documented in-progress status,
 *   `ended_at` null) and it started recently (FRESH_MS) — a stale, stuck
 *   deploy can never be taken for ours; two in progress means "ambiguous";
 * - never "latest deploy", "latest successful deploy" or "latest commit";
 * - bounded retries (exponential backoff) for network errors, timeouts,
 *   HTTP 429/5xx and for "no deploy in progress yet" (status propagation lag);
 *   401/403/404 and malformed answers fail at once.
 */
// Self-contained on purpose: scripts/build-info.ts runs under plain Node,
// whose TypeScript loader does not resolve extension-less relative imports.
const FULL_SHA = /^[0-9a-f]{40}$/;
function normalizeSha(value: string | null): string | null {
  const sha = value?.trim().toLowerCase() ?? '';
  return FULL_SHA.test(sha) ? sha : null;
}

export const TIMEWEB_API_ORIGIN = 'https://api.timeweb.cloud';

/** Documented deploy statuses of a deploy that has not finished yet. */
export const IN_PROGRESS_STATUSES: ReadonlySet<string> = new Set([
  'created',
  'started',
  'preparing_environment',
  'cloning_code',
  'installing_dependencies',
  'building_code',
]);

/** A deploy older than this is never taken for the running one. */
export const FRESH_MS = 2 * 60 * 60 * 1000;

/** Deploys requested per call: far more than can be in progress at once. */
export const PAGE_SIZE = 20;

export type Pick = { sha: string } | { error: string; retry: boolean };

/** Deploy list URL for a numeric app id, on the fixed official origin. */
export function deploysUrl(appId: string): string | null {
  const id = appId.trim();
  if (!/^\d{1,12}$/.test(id)) return null;
  return `${TIMEWEB_API_ORIGIN}/api/v1/apps/${id}/deploys?limit=${PAGE_SIZE}&offset=0`;
}

interface Deploy {
  status?: unknown;
  commit_sha?: unknown;
  started_at?: unknown;
  ended_at?: unknown;
}

/**
 * The single in-progress, recent deploy of a deploy list response.
 * `now` is the current time in ms.
 */
export function pickRunningDeploy(body: unknown, now: number): Pick {
  const list = (body as { deploys?: unknown } | null)?.deploys;
  if (!Array.isArray(list)) return { error: 'response has no deploys list', retry: false };
  const running = (list as Deploy[]).filter((d) => {
    if (typeof d !== 'object' || d === null) return false;
    if (typeof d.status !== 'string' || !IN_PROGRESS_STATUSES.has(d.status)) return false;
    if (d.ended_at !== null && d.ended_at !== undefined) return false;
    const started = typeof d.started_at === 'string' ? Date.parse(d.started_at) : NaN;
    return Number.isFinite(started) && now - started <= FRESH_MS && started - now <= 5 * 60_000;
  });
  if (running.length === 0) {
    // Our deploy may not be listed as in progress yet: worth another look.
    return { error: 'no recent deploy in progress', retry: true };
  }
  if (running.length > 1) return { error: `${running.length} deploys in progress`, retry: false };
  const sha = normalizeSha(
    typeof running[0]?.commit_sha === 'string' ? running[0].commit_sha : null,
  );
  return sha ? { sha } : { error: 'running deploy has no valid commit_sha', retry: false };
}

export type FetchLike = (
  url: string,
  init: { headers: Record<string, string>; redirect: 'error'; signal: AbortSignal },
) => Promise<{
  ok: boolean;
  status: number;
  url: string;
  redirected: boolean;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}>;

export interface LookupOptions {
  token: string | undefined;
  appId: string | undefined;
  fetch: FetchLike;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  attempts?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
}

const TOKEN_SHAPE = /^[\x21-\x7e]{16,4096}$/;

/** The running deploy's commit, or a short reason why it is not known. */
export async function lookupDeployCommit(
  options: LookupOptions,
): Promise<{ sha: string | null; reason: string }> {
  const token = options.token?.trim();
  if (!token || !options.appId) return { sha: null, reason: 'not configured' };
  if (!TOKEN_SHAPE.test(token)) return { sha: null, reason: 'TIMEWEB_CLOUD_TOKEN is malformed' };
  const url = deploysUrl(options.appId);
  if (!url) return { sha: null, reason: 'TIMEWEB_APP_ID is not numeric' };

  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const attempts = options.attempts ?? 4;
  const baseDelay = options.baseDelayMs ?? 1000;
  let reason = 'not tried';

  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt > 0) await sleep(baseDelay * 2 ** (attempt - 1));
    let retry: boolean;
    try {
      const res = await options.fetch(url, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
      });
      if (res.redirected || !res.url.startsWith(`${TIMEWEB_API_ORIGIN}/`)) {
        return { sha: null, reason: 'unexpected response origin' };
      }
      if (!res.ok) {
        reason = `HTTP ${res.status}`;
        retry = res.status === 429 || res.status >= 500;
      } else if (!(res.headers.get('content-type') ?? '').includes('application/json')) {
        return { sha: null, reason: 'response is not JSON' };
      } else {
        const pick = pickRunningDeploy(await res.json(), now());
        if ('sha' in pick) return { sha: pick.sha, reason: 'ok' };
        reason = pick.error;
        retry = pick.retry;
      }
    } catch (error) {
      // Only the error class: messages can echo request details.
      reason =
        error instanceof Error && error.name ? `request failed (${error.name})` : 'request failed';
      retry = true;
    }
    if (!retry) break;
  }
  return { sha: null, reason };
}
