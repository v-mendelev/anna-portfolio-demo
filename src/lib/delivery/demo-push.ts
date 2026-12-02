/**
 * Pushes the demo commit prepared (and privacy-checked) by
 * scripts/demo/prepare.ts to the public demo repository, with a short-lived
 * App installation token minted for that repository only.
 *
 * - Fast-forward only: the prepared commit's parent must still be the demo's
 *   current main, so nothing published there is ever overwritten.
 * - The token reaches git through environment configuration (never in a URL,
 *   an argument or a file) and is never logged.
 * - The App cannot write .github/ (no `workflows` permission), so the demo's
 *   own workflows can only change by hand.
 */
import { execFileSync } from 'node:child_process';

export interface DemoPushOptions {
  cloneDir: string;
  repository: string;
  token: string;
  branch?: string;
  /** Injected in tests. */
  git?: (args: string[], env: NodeJS.ProcessEnv) => string;
}

export type DemoPushOutcome =
  | { status: 'pushed'; sha: string }
  | { status: 'unchanged' }
  | { status: 'diverged'; reason: string };

const REPO_RE = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

/** Git configuration (via environment) that sends the token as a header. */
export function authEnv(token: string): NodeJS.ProcessEnv {
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64');
  return {
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${basic}`,
    GIT_TERMINAL_PROMPT: '0',
  };
}

export function pushDemo(options: DemoPushOptions): DemoPushOutcome {
  const { cloneDir, repository, token } = options;
  const branch = options.branch ?? 'main';
  if (!REPO_RE.test(repository)) throw new Error('Demo repository must look like "owner/name".');
  const run =
    options.git ??
    ((args, env) =>
      execFileSync('git', args, { encoding: 'utf8', env: { ...process.env, ...env } }).trim());
  const git = (...args: string[]) => run(['-C', cloneDir, ...args], {});
  const auth = authEnv(token);
  const url = `https://github.com/${repository}.git`;

  const remote = run(['-C', cloneDir, 'ls-remote', url, `refs/heads/${branch}`], auth).split(
    /\s/,
  )[0];
  const head = git('rev-parse', 'HEAD');
  if (remote === head) return { status: 'unchanged' };
  const parent = git('rev-parse', 'HEAD^');
  if (!remote || parent !== remote)
    return { status: 'diverged', reason: `${branch} moved since the commit was prepared` };
  run(['-C', cloneDir, 'push', '--quiet', url, `HEAD:refs/heads/${branch}`], auth);
  return { status: 'pushed', sha: head };
}
