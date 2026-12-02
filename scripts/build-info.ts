#!/usr/bin/env node
/**
 * Writes public/build-info.json with the source commit, before `astro build`
 * on hosts that build the site themselves (Timeweb App Platform: see
 * `pnpm build:timeweb` and DEPLOYMENT.md). GitHub Pages writes the same file
 * in its workflow and does not run this script.
 *
 * Sources, in order (see src/lib/deploy/build-info.ts): a CI variable, the
 * `git` binary, the .git files, scripts/build-commit.txt (substituted by
 * `export-subst` in archive exports) and, only if all of those are empty, the
 * Timeweb Cloud deploy list API (needs TIMEWEB_CLOUD_TOKEN and TIMEWEB_APP_ID).
 * Without any of them the file says "unknown" with the reasons, the production
 * check fails on purpose, and the build log shows why (never secret values).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  commitLikeEnvNames,
  resolveBuildInfo,
  resolveGitDirHead,
} from '../src/lib/deploy/build-info.ts';
import { lookupDeployCommit } from '../src/lib/deploy/timeweb-deploy.ts';

function gitBinaryHead(): string | null {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
}

/** The git directory: ./.git, or the target of a `gitdir:` file (worktrees). */
function gitDir(): string | null {
  if (!existsSync('.git')) return null;
  if (statSync('.git').isDirectory()) return resolve('.git');
  const pointer = /^gitdir:\s*(.+)$/m.exec(readFileSync('.git', 'utf8'))?.[1]?.trim();
  return pointer ? resolve(pointer) : null;
}

function gitFilesHead(dir: string | null): string | null {
  if (!dir) return null;
  // Worktrees keep refs in the common git directory.
  const common = existsSync(join(dir, 'commondir'))
    ? resolve(dir, readFileSync(join(dir, 'commondir'), 'utf8').trim())
    : dir;
  const read = (path: string): string | null => {
    for (const base of path === 'HEAD' ? [dir] : [dir, common]) {
      const file = join(base, path);
      if (existsSync(file) && statSync(file).isFile()) return readFileSync(file, 'utf8');
    }
    return null;
  };
  return resolveGitDirHead(read);
}

function archiveCommit(): string | null {
  const file = 'scripts/build-commit.txt';
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

const dir = gitDir();
const binary = gitBinaryHead();
const files = gitFilesHead(dir);
const archive = archiveCommit();
const local = resolveBuildInfo(process.env, { gitBinary: binary, gitFiles: files, archive });
// The network is used only when nothing local identifies the commit.
const api =
  local.sha === 'unknown'
    ? await lookupDeployCommit({
        token: process.env.TIMEWEB_CLOUD_TOKEN,
        appId: process.env.TIMEWEB_APP_ID,
        // The platform fetch; requests go only to the fixed official origin.
        fetch: (url, init) => fetch(url, init),
      })
    : null;
const reasons: Record<string, string> = {
  env: 'no commit variable',
  git: binary === null ? 'git unavailable' : 'no HEAD',
  gitFiles: dir ? 'HEAD not resolvable' : '.git absent',
  archive:
    archive === null
      ? 'build-commit.txt absent'
      : archive.includes('$Format')
        ? 'not substituted (not an archive export)'
        : 'invalid',
  timewebApi: api?.reason ?? 'not tried',
};
const info =
  local.sha !== 'unknown'
    ? local
    : resolveBuildInfo(process.env, { timewebApi: api?.sha ?? null }, reasons);
writeFileSync('public/build-info.json', `${JSON.stringify(info)}\n`);
process.stdout.write(`build-info.json: ${info.sha} (from ${info.source})\n`);
if (info.sha === 'unknown') {
  process.stdout.write(
    `build-info diagnostics: ${JSON.stringify(reasons)}; commit-like variable names: ${commitLikeEnvNames(process.env).join(', ') || 'none'}\n`,
  );
}
