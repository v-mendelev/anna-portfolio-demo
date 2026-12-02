/**
 * Release approval inventory: the decisions a release needs besides green CI.
 * The data lives in the project (a JSON file next to its content review);
 * this module only validates it and says what still blocks a release.
 *
 * Areas are kept apart on purpose:
 * - content: the client approves what the site shows;
 * - legal: permissions, licences, consents, policies;
 * - publication: the explicit go-ahead to publish a specific build.
 * Technical readiness is not recorded here: CI and the release checks prove it.
 */

export const APPROVAL_AREAS = ['content', 'legal', 'publication'] as const;
export type ApprovalArea = (typeof APPROVAL_AREAS)[number];

/**
 * pending — undecided: blocks every release;
 * approved — decided and shipped;
 * withheld — decided to stay out of the build until resolved.
 */
export const APPROVAL_STATUSES = ['pending', 'approved', 'withheld'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export interface ApprovalItem {
  id: string;
  area: ApprovalArea;
  item: string;
  status: ApprovalStatus;
  /** What is needed to decide (pending) or what the decision rests on. */
  basis: string;
  /** ISO date of the decision; required unless pending. */
  decided?: string;
}

export interface ApprovalInventory {
  /**
   * Full SHA of the build the decisions were made on. Required once nothing
   * is pending: a release target must descend from it and differ from it
   * only in documentation (see `changedSinceCandidate`).
   */
  candidate?: string;
  items: ApprovalItem[];
}

const SHA_RE = /^[0-9a-f]{40}$/;

/**
 * Paths a release target may change after the approved candidate: only
 * documentation, which is not part of the built site.
 */
export function changedSinceCandidate(paths: readonly string[]): string[] {
  return paths.filter((p) => !(p.startsWith('docs/') || /^[^/]+\.md$/.test(p)));
}

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v);

const text = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** Parse and validate; throws with a list of problems (no values echoed but ids). */
export function parseApprovals(json: string): ApprovalInventory {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('approval inventory is not valid JSON');
  }
  const list = (raw as { items?: unknown } | null)?.items;
  const candidate = (raw as { candidate?: unknown } | null)?.candidate;
  if (!Array.isArray(list) || list.length === 0) throw new Error('approval inventory has no items');

  const problems: string[] = [];
  const seen = new Set<string>();
  const items: ApprovalItem[] = [];
  list.forEach((entry: unknown, i) => {
    const e = (entry ?? {}) as Record<string, unknown>;
    const where = text(e.id) ? e.id : `#${i}`;
    if (!text(e.id) || !/^[a-z0-9-]+$/.test(e.id)) problems.push(`${where}: bad id`);
    else if (seen.has(e.id)) problems.push(`${where}: duplicate id`);
    else seen.add(e.id);
    if (!isOneOf(APPROVAL_AREAS, e.area)) problems.push(`${where}: unknown area`);
    if (!isOneOf(APPROVAL_STATUSES, e.status)) problems.push(`${where}: unknown status`);
    if (!text(e.item)) problems.push(`${where}: no item`);
    if (!text(e.basis)) problems.push(`${where}: no basis`);
    if (e.decided !== undefined && !(text(e.decided) && /^\d{4}-\d{2}-\d{2}$/.test(e.decided)))
      problems.push(`${where}: decided must be YYYY-MM-DD`);
    if (e.status !== 'pending' && e.decided === undefined)
      problems.push(`${where}: a decision needs a date`);
    if (
      text(e.id) &&
      isOneOf(APPROVAL_AREAS, e.area) &&
      isOneOf(APPROVAL_STATUSES, e.status) &&
      text(e.item) &&
      text(e.basis)
    ) {
      items.push({
        id: e.id,
        area: e.area,
        item: e.item,
        status: e.status,
        basis: e.basis,
        ...(text(e.decided) ? { decided: e.decided } : {}),
      });
    }
  });
  if (!items.some((it) => it.area === 'publication')) problems.push('no publication approval item');
  if (candidate !== undefined && !(typeof candidate === 'string' && SHA_RE.test(candidate)))
    problems.push('candidate must be a full 40-character commit SHA');
  if (problems.length > 0) throw new Error(`approval inventory: ${problems.join('; ')}`);
  return { ...(typeof candidate === 'string' ? { candidate } : {}), items };
}

/** Items that block any release (undecided), in file order. */
export function blockingApprovals(inv: ApprovalInventory): ApprovalItem[] {
  return inv.items.filter((it) => it.status === 'pending');
}

/** Count of items per area and status, for reports. */
export function approvalSummary(
  inv: ApprovalInventory,
): Record<ApprovalArea, Record<ApprovalStatus, number>> {
  const zero = (): Record<ApprovalStatus, number> => ({ pending: 0, approved: 0, withheld: 0 });
  const out = { content: zero(), legal: zero(), publication: zero() };
  for (const it of inv.items) out[it.area][it.status] += 1;
  return out;
}
