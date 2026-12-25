/**
 * Wiring of a site's legal documents: registry, paths and the consent version.
 * Generic; the documents themselves are in src/site/legal/.
 */
import { consentVersion } from '../consent/consent';
import type { LegalDocument } from './document';

export interface LegalSite {
  documents: readonly LegalDocument[];
  /** Slug of the privacy policy (linked from the cookie notice). */
  privacySlug: string;
  /** Slug of the cookie / analytics document (linked from the notice). */
  cookieSlug: string;
  /**
   * Identifier of the analytics purposes and tools. Change it when purposes,
   * tools or data materially change: visitors are asked again.
   */
  analyticsPurposes: string;
  /**
   * How long the visitor's cookie choice is kept, in calendar months, as the
   * privacy policy states; after that the notice asks again.
   */
  consentMaxAgeMonths: number;
}

export function defineLegalSite(site: LegalSite): LegalSite {
  const slugs = site.documents.map((d) => d.slug);
  if (new Set(slugs).size !== slugs.length) throw new Error('legal: duplicate document slug');
  for (const slug of [site.privacySlug, site.cookieSlug]) {
    if (!slugs.includes(slug)) throw new Error(`legal: unknown document "${slug}"`);
  }
  for (const slug of slugs) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`legal: bad slug "${slug}"`);
  }
  if (
    !Number.isInteger(site.consentMaxAgeMonths) ||
    site.consentMaxAgeMonths < 1 ||
    site.consentMaxAgeMonths > 120
  ) {
    throw new Error('legal: consentMaxAgeMonths must be a whole number of months (1–120)');
  }
  return site;
}

/** Path of a document page relative to the site base (trailing slash). */
export function legalPath(slug: string): string {
  return `/${slug}/`;
}

export function findDocument(site: LegalSite, slug: string): LegalDocument {
  const doc = site.documents.find((d) => d.slug === slug);
  if (!doc) throw new Error(`legal: unknown document "${slug}"`);
  return doc;
}

/** Version a stored analytics choice must match; new document versions ask again. */
export function siteConsentVersion(site: LegalSite): string {
  const cookie = findDocument(site, site.cookieSlug);
  const privacy = findDocument(site, site.privacySlug);
  return consentVersion([
    `${cookie.slug}@${cookie.version}`,
    `${privacy.slug}@${privacy.version}`,
    site.analyticsPurposes,
  ]);
}
