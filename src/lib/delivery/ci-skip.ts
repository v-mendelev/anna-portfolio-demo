/**
 * May CI skip a push to dev? Only the content-neutral main → dev sync merge:
 * a merge commit of the delivery sync PR whose tree is identical to main's,
 * i.e. dev has nothing left to promote.
 *
 * Why the tree check: an approved change can land on dev just before the sync
 * merge (both are App merges, triggered by different events). The sync merge
 * then becomes the dev tip that promotion must verify. If its CI were skipped,
 * the promotion (which requires a successful CI push run of exactly the dev
 * SHA) would stall. When the tree differs from main, CI runs in full instead.
 */

/** Title of the sync PR created by promote.ts (`chore(delivery): sync main → dev`). */
export function syncTitle(mainBranch: string, devBranch: string): string {
  return `chore(delivery): sync ${mainBranch} → ${devBranch}`;
}

export interface CiSkipInput {
  eventName: string;
  headCommitMessage: string;
  /** Tree id of the pushed commit. */
  headTree: string;
  /** Tree id of main's tip, or null if it could not be read. */
  mainTree: string | null;
  mainBranch?: string;
  devBranch?: string;
}

export function decideCiSkip(input: CiSkipInput): { skip: boolean; reason: string } {
  const title = syncTitle(input.mainBranch ?? 'main', input.devBranch ?? 'dev');
  const msg = input.headCommitMessage;
  if (input.eventName !== 'push') return { skip: false, reason: 'not a push' };
  if (!(msg.startsWith('Merge pull request') && msg.includes(title)))
    return { skip: false, reason: 'not the sync merge' };
  if (!input.mainTree || !/^[0-9a-f]{40,64}$/.test(input.mainTree))
    return { skip: false, reason: 'main tree unknown: full CI' };
  if (input.headTree !== input.mainTree)
    return {
      skip: false,
      reason: 'sync merge, but dev differs from main (to be promoted): full CI',
    };
  return { skip: true, reason: 'content-neutral sync: tree identical to main' };
}
