/**
 * Browser side of the cookie notice and analytics (runs on every page).
 * Reads its configuration from the notice element's data attributes.
 *
 * Order of guarantees:
 * 1. Analytics impossible here (no counter, other host, demo) → nothing is
 *    shown, nothing is stored, nothing is requested.
 * 2. No current "yes" → Metrica is not loaded; leftover Metrica cookies and
 *    storage on this domain are removed.
 * 3. "Yes" → tag.js is loaded once; fixed goals are sent on clicks/plays.
 * 4. Withdrawal → choice saved, identifiers removed, page reloaded so the
 *    already-running counter stops.
 */
import {
  cookieDeletions,
  cookieNames,
  isMetrikaCookie,
  isMetrikaStorageKey,
  loadMetrika,
  metrikaAvailable,
  parseCounterId,
  reachGoal,
} from '../analytics/metrika';
import { currentDecision, saveDecision, type KeyValueStore } from './consent';

function safeStorage(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    const s = window[kind];
    const probe = '__consent_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

/** Removes the Metrica identifiers this page can remove (own domain only). */
export function removeMetrikaTraces(): void {
  for (const name of cookieNames(document.cookie).filter(isMetrikaCookie)) {
    for (const deletion of cookieDeletions(name, location.hostname)) document.cookie = deletion;
  }
  for (const kind of ['localStorage', 'sessionStorage'] as const) {
    const s = safeStorage(kind);
    if (!s) continue;
    const keys: string[] = [];
    for (let i = 0; i < s.length; i += 1) {
      const key = s.key(i);
      if (key !== null && isMetrikaStorageKey(key)) keys.push(key);
    }
    for (const key of keys) s.removeItem(key);
  }
}

export function initConsent(): void {
  const banner = document.querySelector<HTMLElement>('[data-consent-banner]');
  if (!banner) return;
  const version = banner.dataset.version ?? '';
  const gate = {
    counterId: parseCounterId(banner.dataset.counter),
    allowedHosts: (banner.dataset.hosts ?? '').split(/\s+/).filter(Boolean),
    hostname: location.hostname,
    demo: banner.dataset.demo === 'true',
  };
  // Fail closed: without a valid retention period analytics never starts.
  const maxAgeMonths = Number(banner.dataset.maxAgeMonths);
  if (!Number.isInteger(maxAgeMonths) || maxAgeMonths < 1) return;
  if (!version || !metrikaAvailable(gate)) return;
  const counterId = gate.counterId;
  const decide = () => currentDecision(store, version, { maxAgeMonths });

  const store: KeyValueStore | null = safeStorage('localStorage');
  const status = banner.querySelector<HTMLElement>('[data-consent-status]');
  const openers = document.querySelectorAll<HTMLElement>('[data-consent-open]');
  let running = false;

  const start = (): void => {
    running = loadMetrika(window as never, document, counterId) || running;
  };
  const show = (focus: boolean): void => {
    const decision = decide();
    if (status) {
      status.textContent = decision
        ? decision.analytics
          ? 'Сейчас аналитика разрешена.'
          : 'Сейчас аналитика выключена.'
        : '';
      status.hidden = !decision;
    }
    banner.hidden = false;
    if (focus) banner.querySelector<HTMLElement>('[data-consent-title]')?.focus();
  };
  const hide = (): void => {
    banner.hidden = true;
  };

  for (const opener of openers) {
    opener.hidden = false;
    opener.addEventListener('click', () => show(true));
  }

  banner.querySelector('[data-consent-accept]')?.addEventListener('click', () => {
    saveDecision(store, version, true);
    hide();
    start();
  });
  banner.querySelector('[data-consent-reject]')?.addEventListener('click', () => {
    saveDecision(store, version, false);
    hide();
    removeMetrikaTraces();
    // tag.js cannot be unloaded: reload so it is gone from this page too.
    if (running) location.reload();
  });

  // Fixed goals only (METRIKA_GOALS); reachGoal ignores anything else and
  // does nothing while Metrica is not loaded.
  const sent = new Set<string>();
  const send = (goal: string | undefined): void => {
    if (!goal || sent.has(goal)) return;
    if (reachGoal(window as never, goal)) sent.add(goal);
  };
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-goal]');
      send(el?.dataset.goal);
    },
    true,
  );
  document.addEventListener(
    'play',
    (e) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-goal-play]');
      send(el?.dataset.goalPlay);
    },
    true,
  );

  const decision = decide();
  if (decision?.analytics) {
    start();
  } else {
    removeMetrikaTraces();
    if (!decision) show(false);
  }
}
