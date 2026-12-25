/**
 * DEMO legal documents: entirely synthetic texts for the public demonstration
 * of the KADR design. They describe an invented person and have no legal
 * effect. The production documents are never exported.
 */
import { defineLegalSite } from '../../lib/legal/site';
import { cookieConsent, offer, privacyPolicy } from './documents';

export const legalSite = defineLegalSite({
  documents: [privacyPolicy, offer, cookieConsent],
  privacySlug: privacyPolicy.slug,
  cookieSlug: cookieConsent.slug,
  analyticsPurposes: 'demo-none',
  consentMaxAgeMonths: 12,
});
