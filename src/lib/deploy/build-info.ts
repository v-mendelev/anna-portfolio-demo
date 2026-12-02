/**
 * build-info.json: which source commit a deployed site was built from.
 *
 * GitHub Pages writes it in its workflow (GITHUB_SHA). Hosts that build the
 * site themselves (Timeweb App Platform) run `scripts/build-info.ts` before
 * `astro build`. The commit is taken from the first source that has it:
 *
 *   1. a CI commit variable (GITHUB_SHA, …), when a host sets one;
 *   2. `git rev-parse HEAD`, when git is installed;
 *   3. the .git files of the checkout (no git binary needed);
 *   4. scripts/build-commit.txt — committed as `$Format:%H$` and marked
 *      `export-subst` in .gitattributes, so an archive export (GitHub tarball
 *      or zip) carries the archived commit's SHA in it;
 *   5. the Timeweb Cloud API: the app's deploy list (documented endpoint
 *      `GET /api/v1/apps/{app_id}/deploys`) has the `commit_sha` of the one
 *      recent, unfinished deploy — the one running this build (see
 *      timeweb-deploy.ts). Used only when TIMEWEB_CLOUD_TOKEN and
 *      TIMEWEB_APP_ID are set as app variables.
 *
 * Timeweb's build environment has none of 1–4 (no commit variable, no git, no
 * .git, no archive export), so production relies on 5.
 *
 * Nothing is ever guessed: no "current main", no hardcoded SHA. When no source
 * has a full 40-character SHA the file says "unknown" and lists why (no secret
 * values), and the deployment check fails on purpose.
 *
 * Pure: no process, network or file access, so it can be unit-tested.
 */

/** Commit variables set by common CI/build hosts, in priority order. */
export const COMMIT_ENV_VARS = [
  'GITHUB_SHA',
  'SOURCE_COMMIT',
  'COMMIT_SHA',
  'GIT_COMMIT',
  'CI_COMMIT_SHA',
  'COMMIT_REF',
] as const;

const FULL_SHA = /^[0-9a-f]{40}$/;

/** A full 40-character hex commit SHA (lower-case), or null. */
export function normalizeSha(value: string | undefined | null): string | null {
  const sha = value?.trim().toLowerCase() ?? '';
  return FULL_SHA.test(sha) ? sha : null;
}

export type BuildInfoSource =
  (typeof COMMIT_ENV_VARS)[number] | 'git' | 'git-files' | 'archive' | 'timeweb-api' | 'unknown';

export interface BuildInfo {
  sha: string;
  /** Where the SHA came from. */
  source: BuildInfoSource;
  run?: string;
  /** Only when sha is "unknown": why each source had nothing (no secret values). */
  unresolved?: Record<string, string>;
}

export interface CommitSources {
  /** Output of `git rev-parse HEAD`, or null when git is unavailable. */
  gitBinary?: string | null;
  /** HEAD resolved from the .git files (resolveGitDirHead), or null. */
  gitFiles?: string | null;
  /** Content of scripts/build-commit.txt (substituted only in archives), or null. */
  archive?: string | null;
  /** commit_sha of the running Timeweb deploy (timeweb-deploy.ts), or null. */
  timewebApi?: string | null;
}

export function resolveBuildInfo(
  env: Readonly<Record<string, string | undefined>>,
  sources: CommitSources = {},
  reasons: Record<string, string> = {},
): BuildInfo {
  for (const name of COMMIT_ENV_VARS) {
    const sha = normalizeSha(env[name]);
    if (sha) return { sha, source: name, ...(env.GITHUB_RUN_ID ? { run: env.GITHUB_RUN_ID } : {}) };
  }
  const ordered: [BuildInfoSource, string | null | undefined][] = [
    ['git', sources.gitBinary],
    ['git-files', sources.gitFiles],
    ['archive', sources.archive],
    ['timeweb-api', sources.timewebApi],
  ];
  for (const [source, value] of ordered) {
    const sha = normalizeSha(value);
    if (sha) return { sha, source };
  }
  return {
    sha: 'unknown',
    source: 'unknown',
    ...(Object.keys(reasons).length ? { unresolved: reasons } : {}),
  };
}

/**
 * Resolves HEAD from the files of a .git directory, for build hosts that check
 * the repository out but have no `git` binary. `readFile` returns a file's
 * text relative to the git directory, or null when it does not exist.
 * Handles a detached HEAD, loose refs and packed-refs; returns null otherwise.
 */
export function resolveGitDirHead(readFile: (path: string) => string | null): string | null {
  const head = readFile('HEAD')?.trim();
  if (!head) return null;
  const detached = normalizeSha(head);
  if (detached) return detached;
  const ref = /^ref:\s*(\S+)$/.exec(head)?.[1];
  if (!ref) return null;
  const loose = normalizeSha(readFile(ref));
  if (loose) return loose;
  for (const line of (readFile('packed-refs') ?? '').split('\n')) {
    const [sha, name] = line.trim().split(/\s+/);
    if (name === ref) return normalizeSha(sha);
  }
  return null;
}

/** Names (never values) of variables that look like commit info, for build logs. */
export function commitLikeEnvNames(env: Readonly<Record<string, string | undefined>>): string[] {
  return Object.keys(env)
    .filter((k) => /COMMIT|SHA|GIT|REVISION|SOURCE_VERSION/i.test(k))
    .sort();
}
