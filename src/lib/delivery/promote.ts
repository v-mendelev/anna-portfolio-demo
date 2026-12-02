/**
 * dev → main promotion (runs on every push to dev/main and on demand).
 *
 * 1. If main is not contained in dev (main's "up to date" rule needs it), open
 *    or reuse one main → dev sync PR — only when that merge cannot change dev.
 * 2. Otherwise classify every commit in main..dev. Create or update the single
 *    promotion PR (head dev, base main). Only when every commit is neutral or
 *    from an approved feature PR AND the CI push run of exactly the dev SHA
 *    passed (required check "CI passed" by GitHub Actions) does the App merge
 *    it itself, bound to that SHA. CI still running → wait (CI completion
 *    re-runs this); CI failed → blocked. Anything else keeps the PR open for a
 *    human decision.
 *
 * No native auto-merge: a private repository on GitHub Free has no rulesets,
 * so GitHub would merge an auto-merge PR without waiting for any check. The
 * App enforces the required checks itself (fail closed).
 *
 * Idempotent: repeated runs reuse the same PRs and never merge twice.
 */
import type { DeliveryConfig } from './config.ts';
import {
  approvalKey,
  evaluateBranchCi,
  evaluatePromotion,
  evaluateSync,
  isApprovalRecordedFor,
  type PromotionDecision,
  type RangeCommit,
} from './policy.ts';
import type { CiApi, CommitInfo, GitHubApi, Logger, PullRequest } from './types.ts';

export const PROMOTION_MARKER = '<!-- delivery:promotion -->';
export const SYNC_MARKER = '<!-- delivery:sync -->';
export const PROMOTION_MERGE_METHOD = 'MERGE';

export type PromotionOutcome =
  | { status: 'up-to-date' }
  | { status: 'sync-pending'; pr: number }
  | { status: 'sync-blocked'; reason: string }
  | { status: 'superseded'; reason: string }
  /** Approved, but the CI push run of the dev SHA has not passed yet. */
  | { status: 'promotion-waiting-ci'; pr: number; sha: string; reason: string }
  | { status: 'promotion-merged'; pr: number; sha: string }
  | { status: 'promotion-blocked'; pr: number; sha: string; reasons: string[] };

export interface PromotionContext {
  api: GitHubApi;
  ci: CiApi;
  cfg: DeliveryConfig;
  appBotLogin: string;
  log: Logger;
}

async function requireBranch(api: GitHubApi, branch: string): Promise<string> {
  const sha = await api.getBranchSha(branch);
  if (sha === null) throw new Error(`Branch ${branch} does not exist.`);
  return sha;
}

function short(sha: string): string {
  return sha.slice(0, 12);
}

export function promotionBody(
  decision: PromotionDecision,
  devSha: string,
  cfg: DeliveryConfig,
): string {
  const lines = [
    PROMOTION_MARKER,
    `Automated promotion of \`${cfg.devBranch}\` → \`${cfg.mainBranch}\` at \`${devSha}\`.`,
    '',
  ];
  if (decision.action === 'nothing-to-promote') return [...lines, 'Nothing to promote.'].join('\n');
  lines.push('### Approved changes');
  if (decision.pullRequests.length === 0) lines.push('- (none)');
  for (const pr of decision.pullRequests)
    lines.push(`- #${pr.number} ${pr.title} (\`${short(pr.head.sha)}\`)`);
  if (decision.action === 'blocked') {
    lines.push(
      '',
      '### ⛔ Not promoted automatically',
      `\`${cfg.devBranch}\` contains changes without a recorded publish approval. Auto-merge is OFF.`,
      'Review them and merge this PR manually, or approve the listed PRs (`/publish-approve <sha>`).',
      '',
    );
    for (const b of decision.blockers)
      lines.push(`- ${b.sha ? `\`${short(b.sha)}\`: ` : ''}${b.reason}`);
  } else {
    lines.push(
      '',
      `The delivery App merges exactly \`${short(devSha)}\` once its CI run on \`${cfg.devBranch}\` has passed.`,
    );
    if (decision.neutral.length > 0)
      lines.push(`Neutral (no content change) commits: ${decision.neutral.length}.`);
  }
  return lines.join('\n');
}

async function rangeCommits(
  api: GitHubApi,
  commits: readonly CommitInfo[],
  devBranch: string,
): Promise<RangeCommit[]> {
  const known = new Map(commits.map((c) => [c.sha, c]));
  // Squash/merge commits on dev are matched to their PR by merge_commit_sha;
  // the commit→PR association API is a fallback (it targets the default branch).
  const byMergeCommit = new Map<string, PullRequest>();
  for (const pr of await api.listMergedPullRequests(devBranch)) {
    if (pr.mergeCommitSha) byMergeCommit.set(pr.mergeCommitSha, pr);
  }
  const result: RangeCommit[] = [];
  for (const commit of commits) {
    const parentSha = commit.parents[0];
    let firstParentTreeSha: string | null = null;
    if (parentSha !== undefined) {
      firstParentTreeSha = (known.get(parentSha) ?? (await api.getCommit(parentSha))).treeSha;
    }
    // The open promotion PR (dev → main) also "contains" every commit; only PRs merged into dev count.
    const direct = byMergeCommit.get(commit.sha);
    const associated = direct ? [] : await api.listPullRequestsForCommit(commit.sha);
    const pullRequests = [...(direct ? [direct] : []), ...associated].filter(
      (pr) => pr.merged && pr.base.ref === devBranch,
    );
    result.push({ sha: commit.sha, treeSha: commit.treeSha, firstParentTreeSha, pullRequests });
  }
  return result;
}

/** Merged PRs whose final head SHA carries the App's approval record for that same PR. */
async function approvedPullRequests(
  api: GitHubApi,
  commits: readonly RangeCommit[],
  ctx: PromotionContext,
): Promise<Set<string>> {
  const prs = new Map<string, PullRequest>();
  for (const pr of commits.flatMap((c) => c.pullRequests))
    prs.set(approvalKey(pr.number, pr.head.sha), pr);
  const approved = new Set<string>();
  for (const [key, pr] of prs) {
    const statuses = await api.listStatuses(pr.head.sha);
    if (isApprovalRecordedFor(statuses, ctx.cfg, ctx.appBotLogin, pr.number)) approved.add(key);
  }
  return approved;
}

async function ensurePullRequest(
  api: GitHubApi,
  existing: PullRequest | undefined,
  input: { head: string; base: string; title: string; body: string },
): Promise<PullRequest> {
  if (existing) {
    await api.updatePullRequest(existing.number, { title: input.title, body: input.body });
    return api.getPullRequest(existing.number);
  }
  return api.createPullRequest(input);
}

async function syncMainIntoDev(ctx: PromotionContext, mainSha: string): Promise<PromotionOutcome> {
  const { api, cfg, log } = ctx;
  const [existing] = await api.findOpenPullRequests(cfg.mainBranch, cfg.devBranch);
  const pr = await ensurePullRequest(api, existing, {
    head: cfg.mainBranch,
    base: cfg.devBranch,
    title: `chore(delivery): sync ${cfg.mainBranch} → ${cfg.devBranch}`,
    body: [
      SYNC_MARKER,
      `Merges \`${cfg.mainBranch}\` (\`${short(mainSha)}\`) back into \`${cfg.devBranch}\` so the next promotion`,
      `PR is up to date with \`${cfg.mainBranch}\`. Verified content-neutral: it does not change any file in \`${cfg.devBranch}\`.`,
    ].join('\n'),
  });
  if (pr.head.sha !== mainSha)
    return { status: 'superseded', reason: `${cfg.mainBranch} moved during sync` };
  if (pr.autoMergeEnabled) await api.disableAutoMerge(pr);
  // Verified content-neutral above: it changes no file of dev, so it needs no CI.
  const result = await api.mergePullRequest(pr.number, mainSha, PROMOTION_MERGE_METHOD);
  if (result === 'head-moved')
    return { status: 'superseded', reason: `${cfg.mainBranch} moved during sync` };
  if (result !== 'merged')
    throw new Error(`Sync PR #${pr.number} could not be merged (${result}).`);
  log.info(`Sync PR #${pr.number} (${cfg.mainBranch} → ${cfg.devBranch}) merged at ${mainSha}.`);
  return { status: 'sync-pending', pr: pr.number };
}

export async function runPromotion(ctx: PromotionContext): Promise<PromotionOutcome> {
  const { api, cfg, log } = ctx;
  const devSha = await requireBranch(api, cfg.devBranch);
  const mainSha = await requireBranch(api, cfg.mainBranch);
  // Fail closed: switch off any existing promotion auto-merge first. It is
  // re-enabled (bound to the current dev SHA) only at the end of a run that
  // completes with a "promote" decision, so an error, timeout or early return
  // can never leave an auto-merge armed for content nobody evaluated.
  const [stale] = await api.findOpenPullRequests(cfg.devBranch, cfg.mainBranch);
  if (stale?.autoMergeEnabled) await api.disableAutoMerge(stale);

  const comparison = await api.compare(mainSha, devSha);
  const [devCommit, mainCommit] = [await api.getCommit(devSha), await api.getCommit(mainSha)];

  // Step 1: dev must contain main.
  if (comparison.behindBy > 0) {
    const sync = evaluateSync({
      mainSha,
      mainTree: mainCommit.treeSha,
      devTree: devCommit.treeSha,
      mergeBaseSha: comparison.mergeBase.sha,
      mergeBaseTree: comparison.mergeBase.treeSha,
    });
    if (sync === 'blocked') {
      const reason = `${cfg.mainBranch} has changes that ${cfg.devBranch} does not contain; sync manually`;
      await api.createStatus(devSha, {
        state: 'failure',
        context: cfg.promotionContext,
        description: reason,
      });
      log.warn(reason);
      return { status: 'sync-blocked', reason };
    }
    if (sync === 'sync') return syncMainIntoDev(ctx, mainSha);
  }

  // Step 2: classify main..dev.
  const commits = await rangeCommits(api, comparison.commits, cfg.devBranch);
  const decision = evaluatePromotion(
    {
      devTree: devCommit.treeSha,
      mainTree: mainCommit.treeSha,
      commits,
      totalCommits: comparison.totalCommits,
      files: comparison.files,
      filesTruncated: comparison.filesTruncated,
      approvedPullRequests: await approvedPullRequests(api, commits, ctx),
    },
    cfg,
  );
  if (decision.action === 'nothing-to-promote') {
    log.info(`${cfg.mainBranch} already has the content of ${cfg.devBranch}; nothing to promote.`);
    return { status: 'up-to-date' };
  }

  const [existing] = await api.findOpenPullRequests(cfg.devBranch, cfg.mainBranch);
  const pr = await ensurePullRequest(api, existing, {
    head: cfg.devBranch,
    base: cfg.mainBranch,
    title: `Promote ${cfg.devBranch} → ${cfg.mainBranch} (${devSha.slice(0, 7)})`,
    body: promotionBody(decision, devSha, cfg),
  });
  if (pr.head.sha !== devSha)
    return { status: 'superseded', reason: `${cfg.devBranch} moved; a newer run decides` };

  if (decision.action === 'blocked') {
    if (pr.autoMergeEnabled) await api.disableAutoMerge(pr);
    const reasons = decision.blockers.map((b) => b.reason);
    await api.createStatus(devSha, {
      state: 'failure',
      context: cfg.promotionContext,
      description: `Not promoted automatically: ${decision.blockers.length} unapproved item(s)`,
    });
    log.warn(`Promotion PR #${pr.number} left for manual review: ${reasons.join('; ')}`);
    return { status: 'promotion-blocked', pr: pr.number, sha: devSha, reasons };
  }

  // Required checks, enforced here (no rulesets on a private Free repository).
  const ci = await devCi(ctx, devSha);
  const approved = decision.pullRequests.map((p) => `#${p.number}`).join(', ') || 'neutral only';
  if (ci.state === 'pending' || ci.state === 'missing') {
    await api.createStatus(devSha, {
      state: 'pending',
      context: cfg.promotionContext,
      description: `Approved (${approved}); waiting for CI: ${ci.reason}`.slice(0, 140),
    });
    log.info(`Promotion PR #${pr.number} waits for CI on ${devSha}: ${ci.reason}`);
    return { status: 'promotion-waiting-ci', pr: pr.number, sha: devSha, reason: ci.reason };
  }
  if (ci.state === 'failed') {
    await api.createStatus(devSha, {
      state: 'failure',
      context: cfg.promotionContext,
      description: `Not promoted: ${ci.reason}`.slice(0, 140),
    });
    log.warn(`Promotion PR #${pr.number} blocked: ${ci.reason}`);
    return { status: 'promotion-blocked', pr: pr.number, sha: devSha, reasons: [ci.reason] };
  }

  // Re-read right before merging: the PR head and dev must still be devSha.
  const fresh = await api.getPullRequest(pr.number);
  if (fresh.head.sha !== devSha || (await api.getBranchSha(cfg.devBranch)) !== devSha)
    return { status: 'superseded', reason: `${cfg.devBranch} moved; a newer run decides` };
  await api.createStatus(devSha, {
    state: 'success',
    context: cfg.promotionContext,
    description: `Approved for promotion: ${approved}; ${ci.reason}`.slice(0, 140),
  });
  const merged = await api.mergePullRequest(pr.number, devSha, PROMOTION_MERGE_METHOD);
  if (merged === 'merged') {
    log.info(`Promotion PR #${pr.number} merged ${devSha} into ${cfg.mainBranch}.`);
    return { status: 'promotion-merged', pr: pr.number, sha: devSha };
  }
  if (merged === 'head-moved')
    return { status: 'superseded', reason: `${cfg.devBranch} moved; a newer run decides` };
  throw new Error(`Promotion PR #${pr.number} could not be merged (${merged}).`);
}

/** CI verdict of the dev push run for exactly `devSha` (run + its required check). */
async function devCi(ctx: PromotionContext, devSha: string) {
  const { ci, cfg } = ctx;
  const runs = await ci.listWorkflowRuns(cfg.ciWorkflowPath.split('/').pop() ?? '', devSha, 'push');
  const input = { branch: cfg.devBranch, sha: devSha, runs };
  const first = evaluateBranchCi({ ...input, checks: [] }, cfg);
  const run = runs.find((r) => r.id === first.runId);
  if (!run || run.status !== 'completed' || run.conclusion !== 'success') return first;
  const checks = await ci.listCheckRuns(run.checkSuiteId, cfg.requiredCheck);
  return evaluateBranchCi({ ...input, checks }, cfg);
}
