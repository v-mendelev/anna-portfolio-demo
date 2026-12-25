/**
 * Build-time gate for legal documents.
 *
 * - Public launch (PUBLIC_SITE_INDEXABLE=true): every document must be final
 *   and free of placeholders. No override.
 * - Production host build (DEPLOY_TARGET=timeweb): the same, unless
 *   LEGAL_DRAFTS_ALLOWED=true — a technical-domain preview, noindex, with a
 *   visible draft notice on each draft page.
 * - Local, CI, GitHub Pages: drafts allowed (they render with the notice).
 */
import { assertPublishable, type LegalDocument } from './document';

export interface LegalGateEnv {
  DEPLOY_TARGET?: string;
  PUBLIC_SITE_INDEXABLE?: string;
  LEGAL_DRAFTS_ALLOWED?: string;
}

/** True when this build must contain only final documents. */
export function legalDocumentsMustBeFinal(env: LegalGateEnv): boolean {
  if (env.PUBLIC_SITE_INDEXABLE === 'true') return true;
  return env.DEPLOY_TARGET === 'timeweb' && env.LEGAL_DRAFTS_ALLOWED !== 'true';
}

export function legalBuildGate(docs: readonly LegalDocument[], env: LegalGateEnv): void {
  if (legalDocumentsMustBeFinal(env)) assertPublishable(docs);
}
