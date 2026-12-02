import { describe, expect, it } from 'vitest';
import {
  FRESH_MS,
  deploysUrl,
  lookupDeployCommit,
  pickRunningDeploy,
  type FetchLike,
} from './timeweb-deploy';

const SHA = '594361d57a709f2215a29fe33edb420f7fbaf6b2';
const OTHER = '8595f7ba8106a835dc472ef066f6d4949270e8f1';
const TOKEN = 'eyJ-test-token-0123456789';
const NOW = Date.parse('2026-11-29T15:00:00Z');
const URL = 'https://api.timeweb.cloud/api/v1/apps/7604/deploys?limit=20&offset=0';
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const running = (sha = SHA, status = 'building_code', started = ago(3)) => ({
  status,
  commit_sha: sha,
  started_at: started,
  ended_at: null,
});
const done = (sha = OTHER, status = 'success') => ({
  status,
  commit_sha: sha,
  started_at: ago(60),
  ended_at: ago(55),
});

describe('deploysUrl', () => {
  it('uses only the fixed official HTTPS origin and a numeric app id', () => {
    expect(deploysUrl('7604')).toBe(URL);
    expect(deploysUrl(' 7604 ')).toBe(URL);
    for (const bad of ['', 'abc', '7604/../../x', '7604?x=1', '-1', '1'.repeat(13)]) {
      expect(deploysUrl(bad), bad).toBeNull();
    }
  });
});

describe('pickRunningDeploy', () => {
  it('takes the single recent, unfinished deploy — at any in-progress status', () => {
    for (const status of ['cloning_code', 'installing_dependencies', 'building_code']) {
      expect(pickRunningDeploy({ deploys: [running(SHA, status), done()] }, NOW)).toEqual({
        sha: SHA,
      });
    }
  });

  it('never takes a finished, successful or "latest" deploy', () => {
    expect(pickRunningDeploy({ deploys: [done(SHA), done(OTHER, 'failure')] }, NOW)).toEqual({
      error: 'no recent deploy in progress',
      retry: true,
    });
  });

  it('ignores a stale stuck deploy instead of taking it for ours', () => {
    const stale = running(OTHER, 'building_code', new Date(NOW - FRESH_MS - 60_000).toISOString());
    expect(pickRunningDeploy({ deploys: [stale] }, NOW)).toEqual({
      error: 'no recent deploy in progress',
      retry: true,
    });
  });

  it('treats an in-progress status with an end time as finished', () => {
    expect(pickRunningDeploy({ deploys: [{ ...running(), ended_at: ago(1) }] }, NOW)).toMatchObject(
      { error: 'no recent deploy in progress' },
    );
  });

  it('refuses concurrent deploys as ambiguous', () => {
    expect(
      pickRunningDeploy({ deploys: [running(SHA), running(OTHER, 'cloning_code')] }, NOW),
    ).toEqual({ error: '2 deploys in progress', retry: false });
  });

  it('rejects malformed answers', () => {
    expect(pickRunningDeploy({}, NOW)).toEqual({
      error: 'response has no deploys list',
      retry: false,
    });
    expect(pickRunningDeploy(null, NOW)).toMatchObject({ retry: false });
    expect(pickRunningDeploy({ deploys: [running('abc')] }, NOW)).toEqual({
      error: 'running deploy has no valid commit_sha',
      retry: false,
    });
    expect(
      pickRunningDeploy({ deploys: [{ ...running(), started_at: 'never' }] }, NOW),
    ).toMatchObject({ error: 'no recent deploy in progress' });
  });
});

type Reply =
  { status: number; body?: unknown; type?: string; url?: string; redirected?: boolean } | Error;

function fakeFetch(replies: Reply[]) {
  const calls: { url: string; init: Parameters<FetchLike>[1] }[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
    if (!reply) throw new Error('no reply');
    if (reply instanceof Error) throw reply;
    return {
      ok: reply.status >= 200 && reply.status < 300,
      status: reply.status,
      url: reply.url ?? url,
      redirected: reply.redirected ?? false,
      headers: {
        get: (n: string) => (n === 'content-type' ? (reply.type ?? 'application/json') : null),
      },
      json: async () => reply.body,
    };
  };
  return { fetch, calls };
}

async function lookup(
  replies: Reply[],
  extra: Partial<Parameters<typeof lookupDeployCommit>[0]> = {},
) {
  const f = fakeFetch(replies);
  const sleeps: number[] = [];
  const result = await lookupDeployCommit({
    token: TOKEN,
    appId: '7604',
    fetch: f.fetch,
    now: () => NOW,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    ...extra,
  });
  return { result, calls: f.calls, sleeps };
}

describe('lookupDeployCommit', () => {
  it('asks the exact URL once, with the token only in the header and redirects disabled', async () => {
    const { result, calls } = await lookup([{ status: 200, body: { deploys: [running()] } }]);
    expect(result).toEqual({ sha: SHA, reason: 'ok' });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(URL);
    expect(calls[0]?.init.redirect).toBe('error');
    expect(calls[0]?.init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it('rejects a redirected or foreign-origin response', async () => {
    for (const reply of [
      { status: 200, body: { deploys: [running()] }, redirected: true },
      { status: 200, body: { deploys: [running()] }, url: 'https://evil.example/api/v1/apps/7604' },
    ]) {
      const { result, calls } = await lookup([reply]);
      expect(result).toEqual({ sha: null, reason: 'unexpected response origin' });
      expect(calls).toHaveLength(1);
    }
  });

  it('retries transient failures with backoff, then succeeds', async () => {
    const { result, calls, sleeps } = await lookup([
      new TypeError('fetch failed'),
      { status: 503 },
      { status: 429 },
      { status: 200, body: { deploys: [running()] } },
    ]);
    expect(result).toEqual({ sha: SHA, reason: 'ok' });
    expect(calls).toHaveLength(4);
    expect(sleeps).toEqual([1000, 2000, 4000]);
  });

  it('retries while the deploy is not shown as in progress yet (status lag)', async () => {
    const { result, calls } = await lookup([
      { status: 200, body: { deploys: [done()] } },
      { status: 200, body: { deploys: [running(), done()] } },
    ]);
    expect(result).toEqual({ sha: SHA, reason: 'ok' });
    expect(calls).toHaveLength(2);
  });

  it('gives up after a bounded number of attempts', async () => {
    const { result, calls } = await lookup([{ status: 502 }]);
    expect(result).toEqual({ sha: null, reason: 'HTTP 502' });
    expect(calls).toHaveLength(4);
  });

  it('does not retry permanent errors or ambiguous answers', async () => {
    for (const [reply, reason] of [
      [{ status: 401 }, 'HTTP 401'],
      [{ status: 403 }, 'HTTP 403'],
      [{ status: 200, body: { deploys: [running(SHA), running(OTHER)] } }, '2 deploys in progress'],
      [{ status: 200, body: '<html>', type: 'text/html' }, 'response is not JSON'],
    ] as const) {
      const { result, calls } = await lookup([reply]);
      expect(result).toEqual({ sha: null, reason });
      expect(calls).toHaveLength(1);
    }
  });

  it('makes no request without a valid configuration', async () => {
    for (const [extra, reason] of [
      [{ token: undefined }, 'not configured'],
      [{ appId: '' }, 'not configured'],
      [{ token: 'short' }, 'TIMEWEB_CLOUD_TOKEN is malformed'],
      [{ token: 'has space inside the token value' }, 'TIMEWEB_CLOUD_TOKEN is malformed'],
      [{ appId: '7604/../x' }, 'TIMEWEB_APP_ID is not numeric'],
    ] as const) {
      const { result, calls } = await lookup(
        [{ status: 200, body: { deploys: [running()] } }],
        extra,
      );
      expect(result).toEqual({ sha: null, reason });
      expect(calls).toHaveLength(0);
    }
  });

  it('never puts the token or error details into the reason', async () => {
    const { result } = await lookup([new Error(`connect failed for Bearer ${TOKEN}`)], {
      attempts: 1,
    });
    expect(result).toEqual({ sha: null, reason: 'request failed (Error)' });
    expect(JSON.stringify(result)).not.toContain(TOKEN);
  });
});
