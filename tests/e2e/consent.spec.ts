/**
 * Cookie notice and Yandex Metrica: analytics only after an explicit "yes",
 * never on another host, in the demo, after "no" or after withdrawal.
 * Yandex is stubbed (tests/e2e/analytics.ts); nothing leaves the machine.
 */
import type { Page } from '@playwright/test';
import { CONSENT_STORAGE_KEY } from '../../src/lib/consent/consent';
import { IS_DEMO, mapProductionHost } from './analytics';
import { expect, test } from './fixtures';

const banner = (page: Page) => page.locator('[data-consent-banner]');
const accept = (page: Page) => page.getByRole('button', { name: 'Разрешить аналитику' });
const reject = (page: Page) => page.getByRole('button', { name: 'Только необходимые' });
const settings = (page: Page) => page.getByRole('button', { name: 'Настройки cookie' });

async function storedRecord(page: Page): Promise<unknown> {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
    CONSENT_STORAGE_KEY,
  );
}

async function ymCalls(page: Page): Promise<unknown[][]> {
  return page.evaluate(() => {
    const ym = (window as unknown as { ym?: { a?: unknown[][] } }).ym;
    return ym?.a ?? [];
  });
}

/** Stops link navigation (tel:, mailto:, new tabs) after the site's own handlers ran. */
async function swallowNavigation(page: Page): Promise<void> {
  await page.evaluate(() =>
    window.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a')) e.preventDefault();
    }),
  );
}

test.describe('@smoke consent off the production host', () => {
  test('no notice, no settings, no storage and no analytics on any other host', async ({
    page,
    context,
    baseURL,
  }) => {
    const foreign: string[] = [];
    const origin = new URL(baseURL ?? 'http://invalid').origin;
    context.on('request', (r) => {
      if (!/^(data|blob):/.test(r.url()) && new URL(r.url()).origin !== origin)
        foreign.push(r.url());
    });
    await page.goto('');
    await page.waitForLoadState('networkidle');
    await expect(banner(page)).toBeHidden();
    await expect(settings(page)).toBeHidden();
    expect(foreign).toEqual([]);
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
    // The counter ID is in the build, but nothing was loaded.
    await expect(page.locator('script[src*="mc.yandex"]')).toHaveCount(0);
    expect(await page.evaluate(() => 'ym' in window)).toBe(false);
  });
});

test.describe('consent on the production host', () => {
  test.skip(IS_DEMO, 'the public demo never offers analytics (checked below)');

  test('first visit: notice with two equal choices, no request before a decision', async ({
    page,
    context,
    baseURL,
  }) => {
    const { siteUrl, traffic } = await mapProductionHost(context, baseURL ?? '');
    await page.goto(siteUrl);
    await expect(banner(page)).toBeVisible();
    await expect(accept(page)).toBeVisible();
    await expect(reject(page)).toBeVisible();
    // Same styling for both answers; nothing preselected; no other consents bundled in.
    expect(await accept(page).getAttribute('class')).toBe(await reject(page).getAttribute('class'));
    await expect(banner(page).locator('input, [aria-checked], [aria-pressed="true"]')).toHaveCount(
      0,
    );
    await expect(banner(page).getByRole('link', { name: 'Cookie и аналитика' })).toHaveAttribute(
      'href',
      /\/cookie-consent\/$/,
    );
    await expect(
      banner(page).getByRole('link', { name: 'Политика конфиденциальности' }),
    ).toHaveAttribute('href', /\/privacy-policy\/$/);
    // The site works with the notice open (not a modal).
    await page.locator('#work [data-filter]:not([data-filter="all"])').first().click();
    await page.waitForLoadState('networkidle');
    expect(traffic.yandex).toEqual([]);
    expect(await storedRecord(page)).toBeNull();
    expect(await context.cookies()).toEqual([]);
  });

  test('"Только необходимые": no analytics now, after reload or on other pages', async ({
    page,
    context,
    baseURL,
  }) => {
    const { siteUrl, traffic } = await mapProductionHost(context, baseURL ?? '');
    await page.goto(siteUrl);
    await reject(page).click();
    await expect(banner(page)).toBeHidden();
    expect(await storedRecord(page)).toMatchObject({ analytics: false });
    await page.reload();
    await expect(banner(page)).toBeHidden();
    await page.goto(`${siteUrl}privacy-policy/`);
    await expect(banner(page)).toBeHidden();
    await page.waitForLoadState('networkidle');
    expect(traffic.yandex).toEqual([]);
    expect(await context.cookies()).toEqual([]);
  });

  test('"Разрешить аналитику": loads the counter once, sends only fixed goals', async ({
    page,
    context,
    baseURL,
  }) => {
    const { siteUrl, traffic } = await mapProductionHost(context, baseURL ?? '');
    await page.goto(siteUrl);
    expect(traffic.yandex).toEqual([]);
    await accept(page).click();
    await expect(banner(page)).toBeHidden();
    await expect
      .poll(() => page.evaluate(() => (window as { __tagLoads?: number }).__tagLoads))
      .toBe(1);
    expect(traffic.yandex).toEqual(['https://mc.yandex.ru/metrika/tag.js']);
    expect(await storedRecord(page)).toMatchObject({ analytics: true });

    const calls = await ymCalls(page);
    expect(calls[0]).toEqual([
      expect.any(Number),
      'init',
      expect.objectContaining({ webvisor: false, clickmap: false, trackLinks: false }),
    ]);

    await swallowNavigation(page);
    const contact = page.locator('#contact [data-contacts] a[data-goal]').first();
    const contactGoal = await contact.getAttribute('data-goal');
    await contact.click();
    await page.locator('#work [data-filter]:not([data-filter="all"])').first().click();
    const goals = (await ymCalls(page)).filter((c) => c[1] === 'reachGoal').map((c) => c[2]);
    expect(goals).toEqual([contactGoal, 'portfolio_filter']);
    // A goal call carries no parameters: no URL, number or text.
    for (const c of (await ymCalls(page)).filter((call) => call[1] === 'reachGoal')) {
      expect(c).toHaveLength(3);
    }

    // Next page: counter loaded once again (new page), no duplicate init within a page.
    await page.goto(`${siteUrl}cookie-consent/`);
    await expect
      .poll(() => page.evaluate(() => (window as { __tagLoads?: number }).__tagLoads))
      .toBe(1);
    expect((await ymCalls(page)).filter((c) => c[1] === 'init')).toHaveLength(1);
    await expect(page.locator('script[src="https://mc.yandex.ru/metrika/tag.js"]')).toHaveCount(1);
    // No noscript tracking pixel anywhere.
    expect(await page.content()).not.toMatch(/mc\.yandex\.ru\/watch/);
  });

  test('withdrawal: identifiers removed, counter gone after reload, choice kept', async ({
    page,
    context,
    baseURL,
  }) => {
    const { siteUrl, traffic } = await mapProductionHost(context, baseURL ?? '');
    await page.goto(siteUrl);
    await accept(page).click();
    await expect.poll(() => page.evaluate(() => document.cookie)).toContain('_ym_uid');

    await settings(page).click();
    await expect(banner(page)).toBeVisible();
    await expect(banner(page).locator('[data-consent-status]')).toHaveText(
      'Сейчас аналитика разрешена.',
    );
    await expect(page.locator('[data-consent-title]')).toBeFocused();
    const before = traffic.yandex.length;
    await Promise.all([page.waitForEvent('load'), reject(page).click()]);

    await expect(banner(page)).toBeHidden();
    expect(await page.evaluate(() => document.cookie)).not.toMatch(/_ym/);
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([CONSENT_STORAGE_KEY]);
    expect(await storedRecord(page)).toMatchObject({ analytics: false });
    expect(await page.evaluate(() => 'ym' in window)).toBe(false);
    await page.waitForLoadState('networkidle');
    expect(traffic.yandex.length).toBe(before);

    // The decision can be changed back at any time.
    await settings(page).click();
    await expect(banner(page).locator('[data-consent-status]')).toHaveText(
      'Сейчас аналитика выключена.',
    );
  });

  test('a new document version asks again and keeps analytics off until answered', async ({
    page,
    context,
    baseURL,
  }) => {
    const { siteUrl, traffic } = await mapProductionHost(context, baseURL ?? '');
    await page.goto(siteUrl);
    await page.evaluate((key) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          f: 1,
          version: 'cookie-consent@old+privacy-policy@old+x',
          analytics: true,
          decidedAt: '2026-01-01T00:00:00Z',
        }),
      );
      document.cookie = '_ym_uid=stale; path=/';
    }, CONSENT_STORAGE_KEY);
    await page.reload();
    await expect(banner(page)).toBeVisible();
    await expect(banner(page).locator('[data-consent-status]')).toBeHidden();
    await page.waitForLoadState('networkidle');
    expect(traffic.yandex).toEqual([]);
    // Identifiers from the outdated consent are removed.
    expect(await page.evaluate(() => document.cookie)).not.toMatch(/_ym/);
  });

  test('a choice is kept for 12 months (policy 8.3), then the notice asks again', async ({
    page,
    context,
    baseURL,
  }) => {
    const { siteUrl, traffic } = await mapProductionHost(context, baseURL ?? '');
    await page.goto(siteUrl);
    const store = (monthsAgo: number) =>
      page.evaluate(
        ({ key, monthsAgo }) => {
          const version =
            document.querySelector<HTMLElement>('[data-consent-banner]')?.dataset.version;
          const decidedAt = new Date();
          decidedAt.setUTCMonth(decidedAt.getUTCMonth() - monthsAgo);
          localStorage.setItem(
            key,
            JSON.stringify({ f: 1, version, analytics: true, decidedAt: decidedAt.toISOString() }),
          );
          document.cookie = '_ym_uid=old; path=/';
        },
        { key: CONSENT_STORAGE_KEY, monthsAgo },
      );

    // 11 months old: still valid, the counter loads without asking.
    await store(11);
    await page.reload();
    await expect.poll(() => traffic.yandex).toEqual(['https://mc.yandex.ru/metrika/tag.js']);
    await expect(banner(page)).toBeHidden();

    // 13 months old: expired — asked again, nothing loaded, old identifiers removed.
    await store(13);
    const loaded = traffic.yandex.length;
    await page.reload();
    await expect(banner(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(traffic.yandex.length).toBe(loaded);
    expect(await page.evaluate(() => document.cookie)).not.toMatch(/_ym/);
  });

  test('on a phone the notice fits the screen and its buttons are easy to tap', async ({
    page,
    context,
    baseURL,
  }) => {
    const { siteUrl } = await mapProductionHost(context, baseURL ?? '');
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(siteUrl);
      await expect(banner(page)).toBeVisible();
      const box = await banner(page).boundingBox();
      expect(box?.height ?? 999).toBeLessThan(700 * 0.85);
      for (const button of [accept(page), reject(page)]) {
        const b = await button.boundingBox();
        expect(b?.height ?? 0).toBeGreaterThanOrEqual(44);
        expect((b?.x ?? -1) >= 0 && (b?.x ?? 0) + (b?.width ?? 0) <= width).toBe(true);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });
});

test.describe('@smoke consent in the public demo', () => {
  test.skip(!IS_DEMO, 'demo-only check');

  test('the demo never offers or loads analytics, even under the configured host', async ({
    page,
    context,
    baseURL,
  }) => {
    const { siteUrl, traffic } = await mapProductionHost(context, baseURL ?? '');
    await page.goto(siteUrl);
    await page.waitForLoadState('networkidle');
    await expect(banner(page)).toBeHidden();
    await expect(settings(page)).toBeHidden();
    expect(traffic.yandex).toEqual([]);
  });
});
