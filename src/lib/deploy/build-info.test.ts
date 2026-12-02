import { describe, expect, it } from 'vitest';
import {
  commitLikeEnvNames,
  normalizeSha,
  resolveBuildInfo,
  resolveGitDirHead,
} from './build-info';

const SHA = '8595f7ba8106a835dc472ef066f6d4949270e8f1';
const OTHER = '594361d57a709f2215a29fe33edb420f7fbaf6b2';

describe('normalizeSha', () => {
  it('accepts only full 40-character hex SHAs', () => {
    expect(normalizeSha(SHA)).toBe(SHA);
    expect(normalizeSha(` ${SHA.toUpperCase()}\n`)).toBe(SHA);
    expect(normalizeSha('8595f7b')).toBeNull();
    expect(normalizeSha('unknown')).toBeNull();
    expect(normalizeSha('$Format:%H$')).toBeNull();
    expect(normalizeSha(undefined)).toBeNull();
  });
});

describe('resolveBuildInfo', () => {
  it('prefers a CI commit variable over everything else', () => {
    expect(
      resolveBuildInfo(
        { GITHUB_SHA: SHA, GITHUB_RUN_ID: '42' },
        { gitBinary: OTHER, archive: OTHER },
      ),
    ).toEqual({ sha: SHA, source: 'GITHUB_SHA', run: '42' });
  });

  it('uses the git binary when there is no commit variable', () => {
    expect(resolveBuildInfo({}, { gitBinary: `${SHA}\n`, archive: OTHER })).toEqual({
      sha: SHA,
      source: 'git',
    });
  });

  it('missing git binary: falls back to the .git files', () => {
    expect(resolveBuildInfo({}, { gitBinary: null, gitFiles: SHA })).toEqual({
      sha: SHA,
      source: 'git-files',
    });
  });

  it('missing git and missing .git: uses the archive-substituted commit file', () => {
    expect(resolveBuildInfo({}, { gitBinary: null, gitFiles: null, archive: `${SHA}\n` })).toEqual({
      sha: SHA,
      source: 'archive',
    });
  });

  it('missing git, .git and commit variables: "unknown", never a guess', () => {
    expect(resolveBuildInfo({}, { gitBinary: null, gitFiles: null, archive: null })).toEqual({
      sha: 'unknown',
      source: 'unknown',
    });
    // A git checkout leaves the placeholder unsubstituted: still unknown.
    expect(resolveBuildInfo({}, { archive: '$Format:%H$\n' })).toEqual({
      sha: 'unknown',
      source: 'unknown',
    });
  });

  it('ignores malformed values from every source', () => {
    expect(
      resolveBuildInfo(
        { COMMIT_SHA: 'abc', GITHUB_SHA: '' },
        { gitBinary: 'fatal: not a git repository', gitFiles: 'deadbeef', archive: 'garbage' },
      ),
    ).toEqual({ sha: 'unknown', source: 'unknown' });
  });
});

describe('resolveGitDirHead (checkout without a git binary)', () => {
  const files = (map: Record<string, string>) => (p: string) => map[p] ?? null;

  it('reads a branch HEAD from a loose ref', () => {
    expect(
      resolveGitDirHead(files({ HEAD: 'ref: refs/heads/main\n', 'refs/heads/main': `${SHA}\n` })),
    ).toBe(SHA);
  });

  it('reads a branch HEAD from packed-refs', () => {
    const packed = `# pack-refs with: peeled fully-peeled sorted\n${'a'.repeat(40)} refs/heads/dev\n${SHA} refs/heads/main\n`;
    expect(resolveGitDirHead(files({ HEAD: 'ref: refs/heads/main', 'packed-refs': packed }))).toBe(
      SHA,
    );
  });

  it('reads a detached HEAD', () => {
    expect(resolveGitDirHead(files({ HEAD: `${SHA}\n` }))).toBe(SHA);
  });

  it('returns null when nothing resolves (never guesses)', () => {
    expect(resolveGitDirHead(files({}))).toBeNull();
    expect(resolveGitDirHead(files({ HEAD: 'ref: refs/heads/main' }))).toBeNull();
    expect(resolveGitDirHead(files({ HEAD: 'garbage' }))).toBeNull();
  });
});

describe('commitLikeEnvNames', () => {
  it('lists names only, never values', () => {
    const names = commitLikeEnvNames({
      GIT_BRANCH: 'main',
      COMMIT_REF: 'x',
      SECRET_TOKEN: 's',
      HOME: '/',
    });
    expect(names).toEqual(['COMMIT_REF', 'GIT_BRANCH']);
  });
});

describe('resolveBuildInfo with the Timeweb source', () => {
  it('is the last source, and reports reasons only when nothing resolves', () => {
    expect(resolveBuildInfo({}, { archive: '$Format:%H$', timewebApi: SHA })).toEqual({
      sha: SHA,
      source: 'timeweb-api',
    });
    expect(resolveBuildInfo({}, { gitFiles: OTHER, timewebApi: SHA }).sha).toBe(OTHER);
    expect(resolveBuildInfo({}, {}, { timewebApi: 'HTTP 401' })).toEqual({
      sha: 'unknown',
      source: 'unknown',
      unresolved: { timewebApi: 'HTTP 401' },
    });
  });
});
