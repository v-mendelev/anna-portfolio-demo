import { describe, expect, it } from 'vitest';
import {
  approvalSummary,
  blockingApprovals,
  changedSinceCandidate,
  parseApprovals,
} from './approvals';

const item = (over: Record<string, unknown> = {}) => ({
  id: 'site-content',
  area: 'content',
  item: 'Site content',
  status: 'pending',
  basis: 'client review',
  ...over,
});
const inv = (...items: unknown[]) => JSON.stringify({ items });
const publication = item({ id: 'go', area: 'publication', item: 'Publish' });

describe('parseApprovals', () => {
  it('accepts a valid inventory', () => {
    const r = parseApprovals(
      inv(item(), item({ id: 'x', status: 'approved', decided: '2026-12-01' }), publication),
    );
    expect(r.items).toHaveLength(3);
    expect(r.items[1]).toMatchObject({ status: 'approved', decided: '2026-12-01' });
  });

  it('rejects invalid JSON and empty inventories', () => {
    expect(() => parseApprovals('{')).toThrow('not valid JSON');
    expect(() => parseApprovals(inv())).toThrow('no items');
    expect(() => parseApprovals('null')).toThrow('no items');
  });

  it('requires a publication item', () => {
    expect(() => parseApprovals(inv(item()))).toThrow('no publication approval item');
  });

  it('requires a dated decision for approved and withheld items', () => {
    expect(() => parseApprovals(inv(item({ status: 'approved' }), publication))).toThrow(
      'site-content: a decision needs a date',
    );
    expect(() =>
      parseApprovals(inv(item({ status: 'withheld', decided: '1 Dec' }), publication)),
    ).toThrow('decided must be YYYY-MM-DD');
  });

  it('rejects unknown areas and statuses, duplicate and malformed ids', () => {
    expect(() => parseApprovals(inv(item({ area: 'technical' }), publication))).toThrow(
      'unknown area',
    );
    expect(() => parseApprovals(inv(item({ status: 'ok' }), publication))).toThrow(
      'unknown status',
    );
    expect(() => parseApprovals(inv(item(), item(), publication))).toThrow('duplicate id');
    expect(() => parseApprovals(inv(item({ id: 'Bad Id' }), publication))).toThrow('bad id');
    expect(() => parseApprovals(inv(item({ basis: ' ' }), publication))).toThrow('no basis');
  });
});

describe('blockingApprovals / approvalSummary', () => {
  const parsed = parseApprovals(
    inv(
      item(),
      item({ id: 'a', status: 'approved', decided: '2026-12-01' }),
      item({ id: 'w', area: 'legal', status: 'withheld', decided: '2026-12-01' }),
      publication,
    ),
  );

  it('lists only pending items, in order', () => {
    expect(blockingApprovals(parsed).map((i) => i.id)).toEqual(['site-content', 'go']);
  });

  it('counts items per area and status', () => {
    expect(approvalSummary(parsed)).toEqual({
      content: { pending: 1, approved: 1, withheld: 0 },
      legal: { pending: 0, approved: 0, withheld: 1 },
      publication: { pending: 1, approved: 0, withheld: 0 },
    });
  });

  it('nothing blocks once everything is decided', () => {
    const done = parseApprovals(
      inv(item({ status: 'approved', decided: '2026-12-01' }), {
        ...publication,
        status: 'approved',
        decided: '2026-12-02',
      }),
    );
    expect(blockingApprovals(done)).toEqual([]);
  });
});

describe('candidate binding', () => {
  const sha = 'a'.repeat(40);
  it('accepts a full candidate SHA and rejects anything else', () => {
    expect(parseApprovals(inv(publication)).candidate).toBeUndefined();
    expect(parseApprovals(JSON.stringify({ candidate: sha, items: [publication] })).candidate).toBe(
      sha,
    );
    expect(() =>
      parseApprovals(JSON.stringify({ candidate: 'abc123', items: [publication] })),
    ).toThrow('candidate must be a full 40-character commit SHA');
  });

  it('after the candidate, only documentation may change', () => {
    expect(
      changedSinceCandidate([
        'docs/release-approvals.json',
        'docs/RELEASE.md',
        'README.md',
        'src/site/content.ts',
        'public/media/x.mp4',
        'scripts/docs/x.md',
      ]),
    ).toEqual(['src/site/content.ts', 'public/media/x.mp4', 'scripts/docs/x.md']);
  });
});
