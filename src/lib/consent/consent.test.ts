import { describe, expect, it } from 'vitest';
import {
  CONSENT_STORAGE_KEY,
  analyticsAllowed,
  consentVersion,
  currentDecision,
  parseConsent,
  saveDecision,
  type KeyValueStore,
} from './consent';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

const V1 = 'cookie@1+privacy@1+p1';
const V2 = 'cookie@2+privacy@1+p1';

describe('consent record', () => {
  it('is off by default: no record means no analytics and a decision is needed', () => {
    const store = memoryStore();
    expect(currentDecision(store, V1)).toBeNull();
    expect(analyticsAllowed(store, V1)).toBe(false);
    expect(analyticsAllowed(null, V1)).toBe(false);
  });

  it('stores accept and reject separately, with version and time, no identifiers', () => {
    const store = memoryStore();
    expect(saveDecision(store, V1, true, new Date('2026-12-07T10:00:00Z'))).toBe(true);
    expect(JSON.parse(store.data.get(CONSENT_STORAGE_KEY) ?? '')).toEqual({
      f: 1,
      version: V1,
      analytics: true,
      decidedAt: '2026-12-07T10:00:00.000Z',
    });
    expect(analyticsAllowed(store, V1)).toBe(true);
    saveDecision(store, V1, false);
    expect(analyticsAllowed(store, V1)).toBe(false);
    expect(currentDecision(store, V1)?.analytics).toBe(false);
  });

  it('asks again once the retention period has passed (calendar months)', () => {
    const store = memoryStore();
    saveDecision(store, V1, true, new Date('2026-12-24T12:00:00Z'));
    const at = (iso: string) => ({ now: new Date(iso), maxAgeMonths: 12 });
    expect(analyticsAllowed(store, V1, at('2027-12-24T11:59:59Z'))).toBe(true);
    expect(analyticsAllowed(store, V1, at('2027-12-24T12:00:00Z'))).toBe(false);
    expect(currentDecision(store, V1, at('2028-06-01T00:00:00Z'))).toBeNull();
    // A "no" expires the same way: the visitor is simply asked again.
    saveDecision(store, V1, false, new Date('2026-01-31T00:00:00Z'));
    expect(currentDecision(store, V1, at('2026-12-31T00:00:00Z'))?.analytics).toBe(false);
    expect(currentDecision(store, V1, at('2027-01-31T00:00:00Z'))).toBeNull();
    // Without a retention period the record does not expire.
    expect(currentDecision(store, V1, { now: new Date('2030-01-01T00:00:00Z') })).not.toBeNull();
  });

  it('ignores a record dated in the future (clock change or tampering)', () => {
    const store = memoryStore();
    saveDecision(store, V1, true, new Date('2027-03-01T00:00:00Z'));
    expect(analyticsAllowed(store, V1, { now: new Date('2027-01-01T00:00:00Z') })).toBe(false);
    expect(analyticsAllowed(store, V1, { now: new Date('2027-02-28T12:00:00Z') })).toBe(true);
  });

  it('asks again when the consent version changes (documents or purposes)', () => {
    const store = memoryStore();
    saveDecision(store, V1, true);
    expect(currentDecision(store, V2)).toBeNull();
    expect(analyticsAllowed(store, V2)).toBe(false);
  });

  it('treats malformed or tampered records as no decision', () => {
    for (const raw of [
      'yes',
      '{}',
      '{"f":1,"version":"x","analytics":"true","decidedAt":"2026-01-01"}',
      '{"f":2,"version":"x","analytics":true,"decidedAt":"2026-01-01"}',
      '{"f":1,"version":"x","analytics":true,"decidedAt":"nope"}',
      'x'.repeat(600),
    ]) {
      expect(parseConsent(raw), raw.slice(0, 30)).toBeNull();
    }
  });

  it('survives a browser that refuses storage', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => undefined,
    };
    expect(saveDecision(broken, V1, true)).toBe(false);
    expect(analyticsAllowed(broken, V1)).toBe(false);
  });

  it('builds a version from document versions and purposes', () => {
    expect(consentVersion(['cookie-consent@1.0', 'privacy-policy@1.0', 'p'])).toBe(
      'cookie-consent@1.0+privacy-policy@1.0+p',
    );
    expect(() => consentVersion([])).toThrow();
    expect(() => consentVersion(['a+b'])).toThrow();
    expect(() => consentVersion([' '])).toThrow();
  });
});
