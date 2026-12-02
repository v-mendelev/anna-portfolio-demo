import { content } from '../../src/site/content';
import { expect, test } from './fixtures';

/**
 * Privacy and rights regressions of the built site:
 * - no cookies, no localStorage/sessionStorage, no request to any other host
 *   (fonts, scripts and media are self-hosted; no analytics or trackers);
 * - media that was removed or is withheld for rights reasons is not in the
 *   build and not reachable by a direct URL.
 */
// Removed for good. (The public demo has a synthetic card with
// the same id, so a key still present in the content is not "removed".)
const REMOVED = ['work/conference'].filter(
  (key) => !content.projects.some((p) => `work/${p.id}` === key),
);
const withheld = [
  ...content.projects.filter((p) => p.held).map((p) => `work/${p.id}`),
  ...(content.showreel.held ? ['showreel'] : []),
];

test.describe('@smoke privacy', () => {
  test('no cookies, no web storage and no third-party requests, even after interaction', async ({
    page,
    context,
    baseURL,
  }) => {
    const origin = new URL(baseURL ?? 'http://invalid').origin;
    const foreign: string[] = [];
    page.on('request', (r) => {
      const url = r.url();
      if (!/^(data|blob):/.test(url) && new URL(url).origin !== origin) foreign.push(url);
    });
    await page.goto('');
    // Typical visitor actions: filter the work, scroll to the end. (Video
    // playback is same-origin by construction; it is tested in home.spec.ts.)
    const filter = page.locator('#work [data-filter]:not([data-filter="all"])').first();
    await filter.click();
    await page.locator('#work [data-filter="all"]').click();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForLoadState('networkidle');

    expect(foreign, 'requests to other hosts').toEqual([]);
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => document.cookie)).toBe('');
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
    // No third-party embeds or scripts at all.
    await expect(page.locator('iframe, script[src^="http"]')).toHaveCount(0);
  });

  test('removed and withheld media are not in the page and answer 404 by direct URL', async ({
    page,
    request,
  }) => {
    await page.goto('');
    const html = await page.content();
    for (const key of [...REMOVED, ...withheld]) {
      expect(html, key).not.toContain(`media/${key}/`);
      for (const file of ['video.mp4', 'poster.webp']) {
        const res = await request.get(`media/${key}/${file}`);
        expect(res.status(), `${key}/${file}`).toBe(404);
      }
    }
  });
});
