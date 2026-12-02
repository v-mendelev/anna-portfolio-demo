import { describe, expect, it } from 'vitest';
import { decideCiSkip, syncTitle } from './ci-skip';

const MAIN = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const SYNC_MSG = `Merge pull request #50 from owner/main\n\n${syncTitle('main', 'dev')}`;

describe('decideCiSkip', () => {
  it('skips only the content-neutral sync merge (tree identical to main)', () => {
    expect(
      decideCiSkip({
        eventName: 'push',
        headCommitMessage: SYNC_MSG,
        headTree: MAIN,
        mainTree: MAIN,
      }),
    ).toEqual({ skip: true, reason: 'content-neutral sync: tree identical to main' });
  });

  // Regression (2026-12-02, promotion PR #52): an approved change landed on
  // dev, then the sync merge on top of it. Its CI was skipped, so the dev tip
  // had no CI run and the promotion stalled.
  it('runs full CI for a sync merge on top of an approved, unpromoted change', () => {
    const r = decideCiSkip({
      eventName: 'push',
      headCommitMessage: SYNC_MSG,
      headTree: OTHER,
      mainTree: MAIN,
    });
    expect(r.skip).toBe(false);
    expect(r.reason).toContain('to be promoted');
  });

  it('runs full CI when main cannot be read, for other pushes and other events', () => {
    const base = { eventName: 'push', headCommitMessage: SYNC_MSG, headTree: MAIN };
    expect(decideCiSkip({ ...base, mainTree: null }).skip).toBe(false);
    expect(decideCiSkip({ ...base, mainTree: 'not-a-tree' }).skip).toBe(false);
    expect(decideCiSkip({ ...base, mainTree: MAIN, headCommitMessage: 'feat: x (#9)' }).skip).toBe(
      false,
    );
    // The title alone (e.g. a squash with that subject) is not a sync merge.
    expect(
      decideCiSkip({ ...base, mainTree: MAIN, headCommitMessage: syncTitle('main', 'dev') }).skip,
    ).toBe(false);
    for (const eventName of ['pull_request', 'workflow_dispatch', 'workflow_call'])
      expect(decideCiSkip({ ...base, mainTree: MAIN, eventName }).skip).toBe(false);
  });
});
