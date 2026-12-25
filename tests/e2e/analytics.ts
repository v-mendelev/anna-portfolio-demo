/**
 * Test-only analytics setup.
 *
 * TEST_METRIKA_ID is put into the E2E build (playwright.config.ts) so the
 * consent code has a counter to (not) load. It is deliberately not a real
 * counter, and every request to Yandex in the tests is answered by a local
 * stub or aborted — nothing reaches Yandex.
 *
 * The site enables analytics only on its production host, so the consent
 * tests open the build under that hostname: requests to it are served from
 * the local preview server by route interception (no DNS, no real site).
 */
import type { BrowserContext, Request } from '@playwright/test';
import { siteConfig } from '../../src/site/site.config';

export const TEST_METRIKA_ID = '999999999999';

/** The production hostname from the site config (the demo has a placeholder one). */
export const PRODUCTION_HOST = siteConfig.deploy.timewebUrl
  ? new URL(siteConfig.deploy.timewebUrl).hostname
  : 'invalid.test';

/** Is this build a public demo (analytics must never run)? */
export const IS_DEMO = Boolean(siteConfig.demo);

/** Stub for tag.js: counts loads and leaves Metrica-like traces to clean up. */
const TAG_STUB = `
window.__tagLoads = (window.__tagLoads || 0) + 1;
document.cookie = '_ym_uid=1; path=/';
document.cookie = '_ym_d=1; path=/';
try { localStorage.setItem('_ym${TEST_METRIKA_ID}_lastHit', '1'); } catch (e) {}
`;

export interface AnalyticsTraffic {
  /** Every request to a Yandex host (stubbed or aborted). */
  yandex: string[];
  /** Every request to a host other than the (mapped) site. */
  foreign: string[];
}

/**
 * Serves `baseURL`'s build under http://<production host>/ and stubs Yandex.
 * Returns the production-host URL of the site base and a live traffic log.
 */
export async function mapProductionHost(
  context: BrowserContext,
  baseURL: string,
): Promise<{ siteUrl: string; traffic: AnalyticsTraffic }> {
  const local = new URL(baseURL);
  const siteUrl = `http://${PRODUCTION_HOST}${local.pathname}`;
  const traffic: AnalyticsTraffic = { yandex: [], foreign: [] };

  await context.route(`http://${PRODUCTION_HOST}/**`, async (route) => {
    const url = new URL(route.request().url());
    const response = await route.fetch({ url: `${local.origin}${url.pathname}${url.search}` });
    await route.fulfill({ response });
  });
  await context.route(
    /^https?:\/\/([a-z0-9-]+\.)*(yandex\.[a-z]+|yastatic\.net|webvisor\.(com|org))\//,
    (route) => {
      const url = route.request().url();
      if (url === 'https://mc.yandex.ru/metrika/tag.js') {
        return route.fulfill({ contentType: 'application/javascript', body: TAG_STUB });
      }
      return route.abort();
    },
  );
  context.on('request', (r: Request) => {
    const url = r.url();
    if (/^(data|blob):/.test(url)) return;
    const host = new URL(url).hostname;
    if (/(^|\.)(yandex\.[a-z]+|yastatic\.net|webvisor\.(com|org))$/.test(host))
      traffic.yandex.push(url);
    if (host !== PRODUCTION_HOST) traffic.foreign.push(url);
  });
  return { siteUrl, traffic };
}
