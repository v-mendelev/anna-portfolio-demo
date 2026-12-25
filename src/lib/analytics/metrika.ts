/**
 * Yandex Metrica, loaded only after the visitor allowed analytics.
 *
 * Official docs (checked 2026-12-07):
 * - snippet and init parameters: https://yandex.ru/support/metrica/ru/code/counter-initialize.html
 * - goals: https://yandex.ru/support/metrica/ru/objects/reachgoal.html
 * - cookies: https://yandex.ru/support/metrica/ru/general/cookie-usage.html
 *
 * Differences from the stock snippet, on purpose:
 * - no <noscript> pixel (it would send a hit without consent and without JS);
 * - Webvisor, click map, automatic link tracking, hash tracking and e-commerce
 *   are off; only page views, traffic sources, bounce accuracy and the fixed
 *   goals below are collected;
 * - nothing is loaded unless: a valid counter ID was configured at build, the
 *   page is served from the approved production host, the build is not a demo,
 *   and the visitor said yes for the current consent version.
 */

/** Official tag URL (counter-initialize). */
export const METRIKA_TAG_URL = 'https://mc.yandex.ru/metrika/tag.js';

/** The only goal identifiers the site sends. Fixed names; never user input. */
export const METRIKA_GOALS = [
  'contact_telegram',
  'contact_phone',
  'contact_email',
  'contact_youdo',
  'portfolio_filter',
  'portfolio_play',
  'showreel_play',
  'portfolio_disk',
] as const;
export type MetrikaGoal = (typeof METRIKA_GOALS)[number];

export function isMetrikaGoal(value: unknown): value is MetrikaGoal {
  return typeof value === 'string' && (METRIKA_GOALS as readonly string[]).includes(value);
}

/**
 * Init parameters (all explicit, so a changed default upstream changes nothing here).
 * Form analytics is part of Webvisor in Metrica: webvisor:false keeps it off.
 */
export const METRIKA_INIT_OPTIONS = {
  webvisor: false,
  clickmap: false,
  trackLinks: false,
  trackHash: false,
  accurateTrackBounce: true,
  ecommerce: false,
  childIframe: false,
  sendTitle: true,
  defer: false,
} as const;

/** A counter ID is digits only (Metrica counters are numeric). */
export function parseCounterId(value: string | undefined | null): number | null {
  const v = (value ?? '').trim();
  if (!/^[1-9]\d{3,11}$/.test(v)) return null;
  return Number(v);
}

export interface MetrikaGate {
  counterId: number | null;
  /** Hostnames where real analytics may run (the production domain only). */
  allowedHosts: readonly string[];
  /** Current page hostname. */
  hostname: string;
  /** Public demo build. */
  demo: boolean;
}

/** Can analytics exist at all on this page (before asking the visitor)? */
export function metrikaAvailable(gate: MetrikaGate): gate is MetrikaGate & { counterId: number } {
  if (gate.demo || gate.counterId === null) return false;
  const host = gate.hostname.toLowerCase().replace(/\.$/, '');
  return gate.allowedHosts.some((h) => h.toLowerCase() === host);
}

type YmFn = ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number };
interface MetrikaWindow {
  ym?: YmFn;
  __siteMetrikaLoaded?: number;
}

/**
 * Loads tag.js once and initialises the counter. Returns false when it was
 * already loaded (no duplicate init). Equivalent to the official async
 * snippet: a queueing `ym` stub, then the script element.
 */
export function loadMetrika(win: MetrikaWindow, doc: Document, counterId: number): boolean {
  if (win.__siteMetrikaLoaded !== undefined) return false;
  win.__siteMetrikaLoaded = counterId;
  const queue: YmFn =
    win.ym ??
    Object.assign(
      function ym(...args: unknown[]) {
        (queue.a = queue.a ?? []).push(args);
      },
      { l: Date.now() },
    );
  win.ym = queue;
  const script = doc.createElement('script');
  script.async = true;
  script.src = METRIKA_TAG_URL;
  script.dataset.metrika = '';
  doc.head.append(script);
  queue(counterId, 'init', { ...METRIKA_INIT_OPTIONS });
  return true;
}

/** Sends a fixed goal; ignores anything not in METRIKA_GOALS or when not loaded. */
export function reachGoal(win: MetrikaWindow, goal: unknown): boolean {
  const id = win.__siteMetrikaLoaded;
  if (id === undefined || !win.ym || !isMetrikaGoal(goal)) return false;
  win.ym(id, 'reachGoal', goal);
  return true;
}

/** Cookie names Metrica sets on the site's own domain (cookie-usage page). */
export function isMetrikaCookie(name: string): boolean {
  return /^_ym/.test(name) || name === 'gdpr';
}

/** Web storage keys Metrica uses on the site's domain (cookie-usage page). */
export function isMetrikaStorageKey(key: string): boolean {
  return /^_ym/.test(key) || /^ytm_/.test(key) || key === 'zz';
}

/**
 * Expiring-cookie strings that delete a first-party cookie for this host and
 * its parent domains (Metrica sets them on the registrable domain).
 */
export function cookieDeletions(name: string, hostname: string): string[] {
  const expired = `${name}=; Max-Age=0; Path=/`;
  const parts = hostname.split('.');
  const domains: string[] = [];
  for (let i = 0; i < parts.length - 1; i += 1) domains.push(parts.slice(i).join('.'));
  return [
    expired,
    ...domains.flatMap((d) => [`${expired}; Domain=${d}`, `${expired}; Domain=.${d}`]),
  ];
}

/** Names of the cookies in a `document.cookie` string. */
export function cookieNames(cookieString: string): string[] {
  return cookieString
    .split(';')
    .map((c) => c.split('=')[0]?.trim() ?? '')
    .filter((n) => n.length > 0);
}
