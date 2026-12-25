import { describe, expect, it } from 'vitest';
import {
  METRIKA_GOALS,
  METRIKA_INIT_OPTIONS,
  METRIKA_TAG_URL,
  cookieDeletions,
  cookieNames,
  isMetrikaCookie,
  isMetrikaGoal,
  isMetrikaStorageKey,
  loadMetrika,
  metrikaAvailable,
  parseCounterId,
  reachGoal,
} from './metrika';

/** Minimal document: records appended scripts. */
function fakeDocument(): { doc: Document; scripts: { src: string; async: boolean }[] } {
  const scripts: { src: string; async: boolean }[] = [];
  const doc = {
    createElement: () => ({ async: false, src: '', dataset: {} }),
    head: { append: (el: { src: string; async: boolean }) => scripts.push(el) },
  } as unknown as Document;
  return { doc, scripts };
}

describe('Metrica gate', () => {
  const gate = {
    counterId: 99999999,
    allowedHosts: ['example.ru'],
    hostname: 'example.ru',
    demo: false,
  };

  it('accepts only a numeric counter ID', () => {
    expect(parseCounterId('12345678')).toBe(12345678);
    expect(parseCounterId(' 12345678 ')).toBe(12345678);
    for (const bad of [
      undefined,
      null,
      '',
      '0',
      '123',
      'abc',
      '1234567x',
      '0123456',
      '1e9',
      '12345678; alert(1)',
    ]) {
      expect(parseCounterId(bad), String(bad)).toBeNull();
    }
  });

  it('runs only on the production host, with a counter, outside the demo', () => {
    expect(metrikaAvailable(gate)).toBe(true);
    expect(metrikaAvailable({ ...gate, hostname: 'EXAMPLE.RU.' })).toBe(true);
    expect(metrikaAvailable({ ...gate, hostname: 'www.example.ru' })).toBe(false);
    expect(metrikaAvailable({ ...gate, hostname: 'example-app.twc1.net' })).toBe(false);
    expect(metrikaAvailable({ ...gate, hostname: '127.0.0.1' })).toBe(false);
    expect(metrikaAvailable({ ...gate, hostname: 'example.ru.evil.example' })).toBe(false);
    expect(metrikaAvailable({ ...gate, counterId: null })).toBe(false);
    expect(metrikaAvailable({ ...gate, demo: true })).toBe(false);
    expect(metrikaAvailable({ ...gate, allowedHosts: [] })).toBe(false);
  });
});

describe('Metrica loader', () => {
  it('loads the official tag once with tracking extras off', () => {
    const win: Parameters<typeof loadMetrika>[0] = {};
    const { doc, scripts } = fakeDocument();
    expect(loadMetrika(win, doc, 99999999)).toBe(true);
    expect(loadMetrika(win, doc, 99999999)).toBe(false);
    expect(scripts).toEqual([expect.objectContaining({ src: METRIKA_TAG_URL, async: true })]);
    expect(win.ym?.a).toEqual([[99999999, 'init', { ...METRIKA_INIT_OPTIONS }]]);
    expect(METRIKA_INIT_OPTIONS).toMatchObject({
      webvisor: false,
      clickmap: false,
      trackLinks: false,
      trackHash: false,
      ecommerce: false,
    });
  });

  it('sends only fixed goals, and nothing before loading', () => {
    const win: Parameters<typeof loadMetrika>[0] = {};
    expect(reachGoal(win, 'contact_phone')).toBe(false);
    loadMetrika(win, fakeDocument().doc, 99999999);
    expect(reachGoal(win, 'contact_phone')).toBe(true);
    expect(reachGoal(win, 'contact_with arbitrary text')).toBe(false);
    expect(reachGoal(win, { goal: 'x' })).toBe(false);
    expect(win.ym?.a?.slice(1)).toEqual([[99999999, 'reachGoal', 'contact_phone']]);
  });

  it('goal names are fixed identifiers allowed by Metrica', () => {
    for (const g of METRIKA_GOALS) {
      expect(g).toMatch(/^[a-z]+(?:_[a-z]+)*$/);
      expect(isMetrikaGoal(g)).toBe(true);
    }
    expect(isMetrikaGoal('contact_whatsapp')).toBe(false);
  });
});

describe('Metrica traces', () => {
  it('recognises Metrica cookies and storage keys on the site domain', () => {
    expect(['_ym_uid', '_ym_d', '_ym_isad', 'gdpr'].every(isMetrikaCookie)).toBe(true);
    expect(isMetrikaCookie('site-consent')).toBe(false);
    expect(['_ym12_lastHit', '_ym_retryReqs', 'ytm_tag_1_2', 'zz'].every(isMetrikaStorageKey)).toBe(
      true,
    );
    expect(isMetrikaStorageKey('site-consent')).toBe(false);
    expect(cookieNames('a=1; _ym_uid=2;b=')).toEqual(['a', '_ym_uid', 'b']);
  });

  it('expires a cookie on the host and on each parent domain', () => {
    expect(cookieDeletions('_ym_uid', 'example.ru')).toEqual([
      '_ym_uid=; Max-Age=0; Path=/',
      '_ym_uid=; Max-Age=0; Path=/; Domain=example.ru',
      '_ym_uid=; Max-Age=0; Path=/; Domain=.example.ru',
    ]);
  });
});
