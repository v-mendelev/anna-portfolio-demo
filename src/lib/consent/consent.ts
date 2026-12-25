/**
 * Visitor's analytics choice, kept in the visitor's own browser.
 *
 * Generic: no site texts or IDs here. The stored record holds only the choice,
 * the consent version it was given for and the time; no identifiers of the
 * visitor. Analytics is off unless a valid record for the CURRENT version says
 * `analytics: true` — a missing, unreadable, older or tampered record means
 * "not decided" (analytics stays off and the notice is shown again). A record
 * also expires after the retention period the site states (`maxAgeMonths`).
 *
 * Limitation (documented in docs/LEGAL-AUDIT.md): a record in localStorage is
 * not legal evidence of consent — the visitor can clear or edit it, and the
 * site operator never sees it. It only remembers the choice for this browser.
 */

/** localStorage key of the record. Strictly necessary: it stores the choice itself. */
export const CONSENT_STORAGE_KEY = 'site-consent';

/** Format version of the stored record (not the documents' version). */
const RECORD_FORMAT = 1;

export interface ConsentRecord {
  /** Record format. */
  f: typeof RECORD_FORMAT;
  /** Consent version the choice was made for (documents + purposes). */
  version: string;
  /** Optional analytics allowed. */
  analytics: boolean;
  /** When the choice was made, ISO 8601. */
  decidedAt: string;
}

/** Minimal Storage surface (localStorage), injectable for tests. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Parses a stored record; anything malformed is treated as no decision. */
export function parseConsent(raw: string | null): ConsentRecord | null {
  if (!raw || raw.length > 512) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (r.f !== RECORD_FORMAT) return null;
  if (typeof r.version !== 'string' || r.version.length === 0 || r.version.length > 200) {
    return null;
  }
  if (typeof r.analytics !== 'boolean') return null;
  if (typeof r.decidedAt !== 'string' || Number.isNaN(Date.parse(r.decidedAt))) return null;
  return { f: RECORD_FORMAT, version: r.version, analytics: r.analytics, decidedAt: r.decidedAt };
}

export interface DecisionOptions {
  /** Current time (injectable for tests). */
  now?: Date;
  /**
   * Retention of the choice in calendar months; an older record counts as
   * no decision. Omitted: no expiry.
   */
  maxAgeMonths?: number;
}

/** A record older than `maxAgeMonths` calendar months, or dated in the future, is no longer valid. */
export function decisionExpired(
  record: ConsentRecord,
  now: Date,
  maxAgeMonths: number | undefined,
): boolean {
  const decided = new Date(record.decidedAt);
  if (decided.getTime() > now.getTime() + 24 * 60 * 60 * 1000) return true; // clock or tampering
  if (maxAgeMonths === undefined) return false;
  const expires = new Date(decided);
  expires.setUTCMonth(expires.getUTCMonth() + maxAgeMonths);
  return now.getTime() >= expires.getTime();
}

/** The visitor's decision for `version`, or null when they must be asked (again). */
export function currentDecision(
  store: KeyValueStore | null,
  version: string,
  options: DecisionOptions = {},
): ConsentRecord | null {
  if (!store) return null;
  let raw: string | null;
  try {
    raw = store.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
  const record = parseConsent(raw);
  if (!record || record.version !== version) return null;
  return decisionExpired(record, options.now ?? new Date(), options.maxAgeMonths) ? null : record;
}

/** Analytics may run only with an explicit, unexpired "yes" for the current version. */
export function analyticsAllowed(
  store: KeyValueStore | null,
  version: string,
  options: DecisionOptions = {},
): boolean {
  return currentDecision(store, version, options)?.analytics === true;
}

/** Saves a decision. Returns false when the browser refuses storage (choice then lasts for the page only). */
export function saveDecision(
  store: KeyValueStore | null,
  version: string,
  analytics: boolean,
  now: Date = new Date(),
): boolean {
  if (!store) return false;
  const record: ConsentRecord = {
    f: RECORD_FORMAT,
    version,
    analytics,
    decidedAt: now.toISOString(),
  };
  try {
    store.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/**
 * Consent version: changes whenever a document the consent relies on gets a
 * new version or the analytics purposes change — the visitor is asked again.
 */
export function consentVersion(parts: readonly string[]): string {
  const clean = parts.map((p) => p.trim());
  if (clean.length === 0 || clean.some((p) => p.length === 0 || p.includes('+'))) {
    throw new Error('consentVersion: every part must be a non-empty string without "+"');
  }
  return clean.join('+');
}
