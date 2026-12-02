/**
 * Runs the real scripts/build-info.ts the way a build host would, in temporary
 * project folders with NO git executable on PATH (Timeweb's build image has
 * none): with a .git directory, with only an archive-substituted commit file,
 * with nothing (must write "unknown" with reasons), and — through a test-only
 * fetch preload (tests/fixtures/mock-timeweb-fetch.mjs) — against canned
 * Timeweb API answers. Also checks that the token never reaches the log or
 * the written file.
 */
import { execFile } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';

const SHA = '594361d57a709f2215a29fe33edb420f7fbaf6b2';
const OTHER = '8595f7ba8106a835dc472ef066f6d4949270e8f1';
const TOKEN = 'eyJ-canary-token-must-never-leak-0123456789';
const PLACEHOLDER = { 'scripts/build-commit.txt': '$Format:%H$\n' };
const PRELOAD = pathToFileURL(resolve('tests/fixtures/mock-timeweb-fetch.mjs')).href;
const dirs: string[] = [];

function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'build-info-'));
  dirs.push(root);
  for (const rel of [
    'scripts/build-info.ts',
    'src/lib/deploy/build-info.ts',
    'src/lib/deploy/timeweb-deploy.ts',
  ]) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    copyFileSync(rel, join(root, rel));
  }
  mkdirSync(join(root, 'public'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
  return root;
}

interface Info {
  sha: string;
  source: string;
  unresolved?: Record<string, string>;
}

interface Run {
  log: string;
  file: string;
  info: Info;
  calls: { url: string; redirect: string; auth: string | null }[];
}

/**
 * Runs the script with only node on PATH and no commit variables. With
 * `reply`, the test-only preload answers every fetch with it.
 */
async function run(root: string, env: Record<string, string> = {}, reply?: unknown): Promise<Run> {
  const callsFile = join(root, 'calls.jsonl');
  const fullEnv: Record<string, string> = { PATH: dirname(process.execPath), ...env };
  if (process.env.SystemRoot) fullEnv.SystemRoot = process.env.SystemRoot;
  const args = ['scripts/build-info.ts'];
  if (reply !== undefined) {
    args.unshift('--import', PRELOAD);
    fullEnv.MOCK_TIMEWEB_REPLY = JSON.stringify(reply);
    fullEnv.MOCK_TIMEWEB_CALLS = callsFile;
  }
  const { stdout } = await promisify(execFile)(process.execPath, args, {
    cwd: root,
    env: fullEnv,
    encoding: 'utf8',
  });
  const file = readFileSync(join(root, 'public/build-info.json'), 'utf8');
  const calls = existsSync(callsFile)
    ? readFileSync(callsFile, 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as Run['calls'][number])
    : [];
  return { log: stdout, file, info: JSON.parse(file) as Info, calls };
}

const fresh = () => new Date(Date.now() - 2 * 60_000).toISOString();
const deploy = (status: string, sha: string) => ({
  status,
  commit_sha: sha,
  started_at: fresh(),
  ended_at: null,
});
const TIMEWEB = { TIMEWEB_CLOUD_TOKEN: TOKEN, TIMEWEB_APP_ID: '7604' };

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('scripts/build-info.ts without a git executable', () => {
  it('reads the commit from .git files (branch ref)', async () => {
    const root = project({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.git/refs/heads/main': `${SHA}\n`,
    });
    expect((await run(root)).info).toEqual({ sha: SHA, source: 'git-files' });
  });

  it('reads the commit from .git files (detached HEAD)', async () => {
    const root = project({ '.git/HEAD': `${SHA}\n` });
    expect((await run(root)).info).toEqual({ sha: SHA, source: 'git-files' });
  });

  it('missing .git: reads the commit written by export-subst into an archive', async () => {
    const root = project({ 'scripts/build-commit.txt': `${SHA}\n` });
    expect((await run(root)).info).toEqual({ sha: SHA, source: 'archive' });
  });

  it('missing .git, no archive, no variables: "unknown" with the reasons', async () => {
    const root = project(PLACEHOLDER);
    const { log, info } = await run(root);
    expect(info).toEqual({
      sha: 'unknown',
      source: 'unknown',
      unresolved: {
        env: 'no commit variable',
        git: 'git unavailable',
        gitFiles: '.git absent',
        archive: 'not substituted (not an archive export)',
        timewebApi: 'not configured',
      },
    });
    expect(log).toContain('commit-like variable names: none');
  });
});

describe('scripts/build-info.ts on Timeweb (deploy list API, test-only fetch)', () => {
  it('takes the commit of the running deploy; token only in the header, never in log or file', async () => {
    const root = project(PLACEHOLDER);
    const r = await run(root, TIMEWEB, {
      status: 200,
      body: {
        deploys: [deploy('building_code', SHA), { ...deploy('success', OTHER), ended_at: fresh() }],
      },
    });
    expect(r.info).toEqual({ sha: SHA, source: 'timeweb-api' });
    expect(r.calls).toEqual([
      {
        url: 'https://api.timeweb.cloud/api/v1/apps/7604/deploys?limit=20&offset=0',
        redirect: 'error',
        auth: `Bearer ${TOKEN}`,
      },
    ]);
    expect(r.log).not.toContain(TOKEN);
    expect(r.file).not.toContain(TOKEN);
  });

  it('is not asked when a local source already has the commit', async () => {
    const root = project({ '.git/HEAD': `${SHA}\n` });
    const r = await run(root, TIMEWEB, {
      status: 200,
      body: { deploys: [deploy('building_code', OTHER)] },
    });
    expect(r.info).toEqual({ sha: SHA, source: 'git-files' });
    expect(r.calls).toHaveLength(0);
  });

  it('has no endpoint override: TIMEWEB_API_BASE is ignored', async () => {
    const root = project(PLACEHOLDER);
    const r = await run(
      root,
      { ...TIMEWEB, TIMEWEB_API_BASE: 'http://attacker.example' },
      { status: 200, body: { deploys: [deploy('building_code', SHA)] } },
    );
    expect(r.calls.every((c) => c.url.startsWith('https://api.timeweb.cloud/'))).toBe(true);
    expect(r.info.sha).toBe(SHA);
  });

  it.each([
    [{ status: 401 }, 'HTTP 401'],
    [
      {
        status: 200,
        body: { deploys: [deploy('building_code', SHA), deploy('cloning_code', OTHER)] },
      },
      '2 deploys in progress',
    ],
    [{ status: 200, body: '<html>', type: 'text/html' }, 'response is not JSON'],
  ])('API answers %j: "unknown" (%s), never a guess; token not logged', async (reply, reason) => {
    const root = project(PLACEHOLDER);
    const r = await run(root, TIMEWEB, reply);
    expect(r.info.sha).toBe('unknown');
    expect(r.info.unresolved?.timewebApi).toBe(reason);
    expect(r.log).not.toContain(TOKEN);
    expect(r.file).not.toContain(TOKEN);
  });

  it('rejects a non-numeric app id without making a request', async () => {
    const root = project(PLACEHOLDER);
    const r = await run(
      root,
      { ...TIMEWEB, TIMEWEB_APP_ID: '7604/../../x' },
      { status: 200, body: { deploys: [deploy('building_code', SHA)] } },
    );
    expect(r.info.unresolved?.timewebApi).toBe('TIMEWEB_APP_ID is not numeric');
    expect(r.calls).toHaveLength(0);
  });
});
