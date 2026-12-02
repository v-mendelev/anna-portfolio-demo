import { describe, expect, it } from 'vitest';
import { authEnv, pushDemo } from './demo-push';

const TOKEN = 'ghs_canary_token_must_not_leak_0123456789';

function fakeGit(state: { remote: string; head: string; parent: string }) {
  const calls: { args: string[]; env: NodeJS.ProcessEnv }[] = [];
  const git = (args: string[], env: NodeJS.ProcessEnv) => {
    calls.push({ args, env });
    const cmd = args.slice(2);
    if (cmd[0] === 'ls-remote') return state.remote ? `${state.remote}\trefs/heads/main` : '';
    if (cmd[0] === 'rev-parse') return cmd[1] === 'HEAD' ? state.head : state.parent;
    if (cmd[0] === 'push') return '';
    throw new Error(`unexpected git ${cmd.join(' ')}`);
  };
  return { git, calls };
}

describe('demo push', () => {
  const base = { cloneDir: '/tmp/demo', repository: 'owner/site-demo', token: TOKEN };

  it('fast-forwards main to the prepared commit; the token only travels in env config', () => {
    const { git, calls } = fakeGit({
      remote: 'a'.repeat(40),
      head: 'b'.repeat(40),
      parent: 'a'.repeat(40),
    });
    expect(pushDemo({ ...base, git })).toEqual({ status: 'pushed', sha: 'b'.repeat(40) });
    const push = calls.find((c) => c.args.includes('push'));
    expect(push?.args).toEqual([
      '-C',
      '/tmp/demo',
      'push',
      '--quiet',
      'https://github.com/owner/site-demo.git',
      'HEAD:refs/heads/main',
    ]);
    for (const c of calls) expect(c.args.join(' ')).not.toContain(TOKEN);
    expect(push?.env.GIT_CONFIG_VALUE_0).toBe(authEnv(TOKEN).GIT_CONFIG_VALUE_0);
  });

  it('never overwrites: refuses when the demo moved since the commit was prepared', () => {
    const { git, calls } = fakeGit({
      remote: 'c'.repeat(40),
      head: 'b'.repeat(40),
      parent: 'a'.repeat(40),
    });
    expect(pushDemo({ ...base, git }).status).toBe('diverged');
    expect(calls.some((c) => c.args.includes('push'))).toBe(false);
  });

  it('does nothing when the demo already has the commit', () => {
    const { git, calls } = fakeGit({
      remote: 'b'.repeat(40),
      head: 'b'.repeat(40),
      parent: 'a'.repeat(40),
    });
    expect(pushDemo({ ...base, git })).toEqual({ status: 'unchanged' });
    expect(calls.some((c) => c.args.includes('push'))).toBe(false);
  });

  it('rejects a malformed repository name before running git', () => {
    const { git, calls } = fakeGit({ remote: '', head: '', parent: '' });
    expect(() => pushDemo({ ...base, repository: 'https://evil.example/x', git })).toThrow();
    expect(calls).toHaveLength(0);
  });

  it('sends the token as a basic auth header for github.com only', () => {
    const env = authEnv(TOKEN);
    expect(env.GIT_CONFIG_KEY_0).toBe('http.https://github.com/.extraheader');
    expect(env.GIT_CONFIG_VALUE_0).toBe(
      `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${TOKEN}`).toString('base64')}`,
    );
  });
});
