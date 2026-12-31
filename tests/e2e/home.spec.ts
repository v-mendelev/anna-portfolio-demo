import { engagement, longDate, publishedProjects } from '../../src/lib/portfolio';
import { content } from '../../src/site/content';
import { siteConfig } from '../../src/site/site.config';
import { expect, test } from './fixtures';
import { SITE_FONTS, SITE_SECTIONS } from './routes';

// Expected texts come from the site content, so the same spec runs against
// the real site and the public demo (synthetic content, scripts/demo/).
const { person, contacts, testimonials = [] } = content;
// Rights review: withheld projects and a withheld showreel are not rendered.
const published = publishedProjects(content.projects);
const reelHeld = content.showreel.placeholder;
const usedCats = content.categories
  .map((c) => ({ id: c.id, n: published.filter((p) => p.category === c.id).length }))
  .filter((c) => c.n > 0);
const external = (href: string | undefined) => /^https?:/.test(href ?? '');

/** The home page: structure, real media, honest placeholders, filters, actions, motion, metadata. */
test.describe('@smoke home page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('');
  });

  test('renders every section in order, and nothing from the old concepts', async ({ page }) => {
    const ids = await page
      .locator('main > section[id]')
      .evaluateAll((sections) => sections.map((s) => s.id));
    expect(ids).toEqual([...SITE_SECTIONS]);
    await expect(page.locator('.kadr')).toHaveCount(1);
    await expect(page.locator('[data-concept], [data-testid="back-to-design"]')).toHaveCount(0);
    await expect(page.locator('a[href*="design/"]')).toHaveCount(0);
    // Wording of the old design-concept pages (the bio may say «концепцию»).
    await expect(page.locator('body')).not.toContainText(
      /концепци[яи] (дизайна|сайта)|концепция [«"]|Склейка|Рапид/i,
    );
    // Only the public demo carries a notice, on top of the page.
    const notice = page.getByTestId('demo-notice');
    if (siteConfig.demo) await expect(notice).toHaveText(siteConfig.demo.notice);
    else {
      await expect(notice).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText(/демоверси|демонстрац/i);
    }
  });

  test('no placeholder or demo notice is left, except a withheld showreel', async ({ page }) => {
    // A withheld showreel is the only labelled placeholder (honest, not a fake player).
    const outside = page.locator('main > section:not(#showreel)');
    await expect(outside.locator('[data-placeholder]')).toHaveCount(0);
    await expect(page.locator('#showreel [data-placeholder]')).toHaveCount(reelHeld ? 1 : 0);
    await expect(outside).not.toContainText(['Заглушка']);

    // No demo notes, pending labels or "coming soon" text outside the showreel.
    await expect(page.locator('[data-work-note], [data-roles-pending]')).toHaveCount(0);
    const note = page.locator('[data-footer-note]');
    if (reelHeld) await expect(note).toContainText('шоурил');
    else await expect(note).toHaveCount(0);
    // (The public demo says, on purpose, that its content is invented.)
    const pending = /уточняется|появится позже|Здесь будет|Сайт наполняется/;
    for (const section of await outside.all()) {
      await expect(section).not.toContainText(
        siteConfig.demo ? pending : new RegExp(`вымышлен|${pending.source}`),
      );
    }
  });

  test('contacts: Telegram, phone, e-mail and a profile are real, working links', async ({
    page,
  }) => {
    const links = page.locator('[data-contacts] a');
    expect(contacts.map((c) => c.id)).toEqual(['telegram', 'phone', 'email', 'youdo']);
    await expect(links).toHaveCount(contacts.length);
    for (const [i, c] of contacts.entries()) {
      expect(c.href, c.id).toBeTruthy();
      await expect(links.nth(i)).toHaveAttribute('href', c.href ?? '');
      await expect(links.nth(i)).toHaveText(c.value ?? c.label);
      await expect(page.locator('[data-contacts] > div', { hasText: c.label })).toHaveCount(1);
      // External profiles open in a new tab, without access to this page.
      if (external(c.href)) {
        await expect(links.nth(i)).toHaveAttribute('target', '_blank');
        await expect(links.nth(i)).toHaveAttribute('rel', 'noopener noreferrer');
      } else await expect(links.nth(i)).not.toHaveAttribute('target');
    }
    expect(contacts[1]?.href).toMatch(/^tel:\+\d{11}$/);
    expect(contacts[2]?.href).toMatch(/^mailto:/);
    // The contact CTA opens Telegram.
    const cta = page.locator('#contact a.kadr-btn');
    await expect(cta).toHaveCount(1);
    await expect(cta).toHaveAttribute('href', contacts[0]?.href ?? '');
    await expect(cta).toHaveText('Написать: Telegram');
    for (const link of await links.all()) {
      await link.focus();
      await expect(link).toBeFocused();
    }
  });

  test('about: the portrait at its own ratio and the biography', async ({ page, request }) => {
    const img = page.locator('#about img');
    await expect(img).toHaveAttribute('alt', person.portraitAlt ?? '');
    expect(person.portraitAlt).toContain(person.name);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(900);
    const box = await page.locator('#about [data-footage]').boundingBox();
    expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(2 / 3, 2);
    const avif = await page.locator('#about picture source').getAttribute('srcset');
    expect((await request.get(avif ?? '')).headers()['content-type']).toContain('image/avif');
    const paragraphs = page.locator('#about [data-bio] p');
    await expect(paragraphs).toHaveCount(person.bio.length);
    await expect(paragraphs).toHaveText([...person.bio]);
  });

  test('testimonials: exactly the three approved reviews, in KADR frames', async ({ page }) => {
    const cards = page.locator('#testimonials [data-testimonial]');
    await expect(cards).toHaveCount(3);
    await expect(page.locator('#testimonials h2')).toHaveText('Отзывы');
    await expect(cards.locator('.kadr-author')).toHaveText(testimonials.map((t) => t.author));
    for (const t of testimonials) {
      const card = page.locator(`[data-testimonial="${t.id}"]`);
      await expect(card.locator('blockquote')).toHaveText(t.quote);
      if (t.role) await expect(card).toContainText(t.role);
      if (t.context) await expect(card).toContainText(`Задание «${t.context}»`);
      // Ratings and dates only where the source has them; never invented.
      if (t.rating) await expect(card).toContainText(`Оценка: ${t.rating},0 из 5`);
      else await expect(card).not.toContainText('Оценка');
      if (t.date) {
        await expect(card.locator('time')).toHaveAttribute('datetime', t.date);
        await expect(card.locator('time')).toHaveText(/^\d{1,2} [а-я]+ \d{4}$/);
      } else await expect(card.locator('time')).toHaveCount(0);
    }
    // The first review is the rated one (layout of the reference card).
    expect(testimonials[0]?.rating).toBe(5);
    expect(testimonials.slice(1).every((t) => !t.rating && !t.date)).toBe(true);
    for (const card of await cards.all()) {
      await expect(card.locator('.vf')).toHaveCSS('color', 'rgb(26, 43, 255)');
      await expect(card.locator('blockquote')).toHaveCSS('color', 'rgb(0, 0, 0)');
      await expect(card.locator('.kadr-author')).toHaveCSS('color', 'rgb(26, 43, 255)');
    }
  });

  test('the three review cards form one balanced row on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const boxes = await page
      .locator('#testimonials [data-testimonial]')
      .evaluateAll((els) =>
        els
          .map((el) => el.getBoundingClientRect())
          .map((r) => ({ top: r.top, h: r.height, w: r.width })),
      );
    expect(boxes).toHaveLength(3);
    const [first] = boxes;
    for (const box of boxes) {
      expect(Math.abs(box.top - (first?.top ?? 0))).toBeLessThan(1);
      expect(Math.abs(box.h - (first?.h ?? 0))).toBeLessThan(1);
      expect(Math.abs(box.w - (first?.w ?? 0))).toBeLessThan(1);
    }
    const clipped = await page
      .locator('#testimonials blockquote')
      .evaluateAll((els) => els.filter((el) => el.scrollHeight > el.clientHeight + 1).length);
    expect(clipped).toBe(0);
  });

  test('hero: name, pitch and actions only — no still frame', async ({ page }) => {
    const hero = page.locator('#top');
    await expect(hero.locator('img, picture, video, [data-footage]')).toHaveCount(0);
    await expect(hero.locator('a.kadr-btn')).toHaveText(['Обсудить проект', 'Смотреть шоурил']);
    // The showreel keeps its player and poster — or, while withheld, no player at all.
    if (reelHeld) await expect(page.locator('#showreel video')).toHaveCount(0);
    else
      await expect(page.locator('#showreel video')).toHaveAttribute(
        'poster',
        /showreel\/poster\.webp$/,
      );
  });

  test('every player has a real, playable file; nothing autoplays', async ({ page, request }) => {
    const videos = page.locator('video');
    // Published projects + the showreel (unless withheld).
    await expect(videos).toHaveCount(published.filter((p) => p.video).length + (reelHeld ? 0 : 1));
    await expect(page.locator('dialog')).toHaveCount(0);
    await expect(page.locator('[data-showreel-media]')).toHaveAttribute(
      'data-showreel-media',
      reelHeld ? 'placeholder' : 'video',
    );
    for (const video of await videos.all()) {
      await expect(video).toHaveAttribute('controls', '');
      // Never muted behind the visitor's back: a video either has sound or no sound controls.
      await expect(video).not.toHaveAttribute('muted');
      const key = await video.evaluate((v: HTMLVideoElement) => v.src.split('/media/')[1]);
      const item = [content.showreel, ...published].find((p) => p.video === key);
      if (item?.sound) await expect(video).not.toHaveAttribute('data-silent');
      else await expect(video).toHaveAttribute('data-silent', '');
      await expect(video).toHaveAttribute('preload', 'none');
      await expect(video).not.toHaveAttribute('autoplay');
      const [src, poster] = await video.evaluate((v: HTMLVideoElement) => [v.src, v.poster]);
      for (const url of [src, poster]) {
        const res = await request.head(url ?? '');
        expect(res.status(), url).toBe(200);
      }
      expect(await video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    }
    // Every button on the page does something: menu, menu close, a filter, or
    // the cookie notice (accept, reject, reopen — tested in consent.spec.ts).
    const buttons = await page
      .locator('button')
      .evaluateAll((els) =>
        els.filter(
          (b) =>
            !b.hasAttribute('data-menu-toggle') &&
            !b.hasAttribute('data-menu-close') &&
            !b.hasAttribute('data-filter') &&
            !b.hasAttribute('data-consent-accept') &&
            !b.hasAttribute('data-consent-reject') &&
            !b.hasAttribute('data-consent-open'),
        ),
      );
    expect(buttons).toHaveLength(0);
  });

  test('every in-page link and CTA points at a section that exists', async ({ page }) => {
    const hrefs = await page
      .locator('a[href^="#"]')
      .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
    expect(hrefs.length).toBeGreaterThan(5);
    for (const href of new Set(hrefs)) {
      await expect(page.locator(href), `${href} has a target`).toHaveCount(1);
    }
  });

  test('primary actions are blue, in KADR style, and land on their sections', async ({ page }) => {
    await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
    const discuss = page.locator('#top a', { hasText: 'Обсудить проект' });
    const reel = page.getByTestId('showreel-open');
    await expect(reel).toHaveText(/Смотреть шоурил/);
    // Solid electric blue, white text; the second action is outlined in blue.
    await expect(discuss).toHaveCSS('background-color', 'rgb(26, 43, 255)');
    await expect(discuss).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(reel).toHaveCSS('border-top-color', 'rgb(26, 43, 255)');
    await expect(reel).toHaveCSS('color', 'rgb(26, 43, 255)');

    await reel.click();
    await expect(page).toHaveURL(/#showreel$/);
    await expect(page.locator('#showreel h2')).toBeInViewport();
    await discuss.click();
    await expect(page).toHaveURL(/#contact$/);
    await expect(page.locator('#contact h2')).toBeInViewport();
  });

  test('headings are bright blue; running text and descriptions are black', async ({ page }) => {
    const blue = 'rgb(26, 43, 255)';
    const black = 'rgb(0, 0, 0)';
    await expect(page.locator('h1')).toHaveCSS('color', blue);
    for (const h of await page.locator('main h2').all()) await expect(h).toHaveCSS('color', blue);
    for (const h of await page.locator('main h3').all()) await expect(h).toHaveCSS('color', blue);
    await expect(page.locator('#top p').first()).toHaveCSS('color', black);
    await expect(page.locator('#showreel p').first()).toHaveCSS('color', black);
    await expect(page.locator('#services dd').first()).toHaveCSS('color', black);
    await expect(page.locator('#about p').first()).toHaveCSS('color', black);
    await expect(page.locator('#testimonials blockquote').first()).toHaveCSS('color', black);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  });

  test('portfolio cards keep blue viewfinder frames', async ({ page }) => {
    const cards = page.locator('#work [data-category]');
    for (const card of await cards.all()) {
      const vf = card.locator('.vf');
      await expect(vf).toHaveCount(1);
      await expect(vf).toHaveCSS('color', 'rgb(26, 43, 255)');
      expect(await vf.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain(
        'linear-gradient',
      );
    }
  });

  test('work published elsewhere: a local still, credits, dated counters and a plain link', async ({
    page,
    request,
  }) => {
    const elsewhere = published.filter((p) => p.publication);
    await expect(page.locator('#work [data-publication]')).toHaveCount(elsewhere.length);
    await expect(page.locator('iframe')).toHaveCount(0);
    // The stills load lazily, so watch the network while they scroll into view.
    const origin = new URL(page.url()).origin;
    const foreign: string[] = [];
    page.on('request', (r) => {
      const url = r.url();
      if (/^https?:/.test(url) && new URL(url).origin !== origin) foreign.push(url);
    });
    for (const p of elsewhere) {
      const pub = p.publication;
      if (!pub) continue;
      const card = page.locator(`#work article[aria-labelledby="project-${p.id}"]`);
      await expect(card.locator('video')).toHaveCount(0);
      const img = card.locator('[data-footage] img');
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(720);
      // What the browser chose to show, not only what the markup offers.
      const src = await img.evaluate((i: HTMLImageElement) => i.currentSrc);
      const still = new URL(src, page.url());
      expect(still.origin).toBe(origin);
      expect(still.pathname.endsWith(`/media/${p.poster ?? ''}`), still.pathname).toBe(true);
      expect((await request.get(src)).status()).toBe(200);
      for (const line of pub.credits) await expect(card).toContainText(line);
      await expect(card.locator('[data-engagement] li')).toHaveText(engagement(pub));
      await expect(card.locator('time')).toHaveAttribute('datetime', pub.observed);
      await expect(card.locator('time')).toHaveText(longDate(pub.observed));
      const link = card.locator('a');
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute('href', pub.href);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    expect(foreign).toEqual([]);
  });

  test('filters the portfolio by category', async ({ page }) => {
    const work = page.locator('#work');
    const visible = work.locator('[data-category]:visible');
    await expect(visible).toHaveCount(published.length);
    // Only categories with published work get a filter.
    await expect(work.locator('[data-filter]:not([data-filter="all"])')).toHaveCount(
      usedCats.length,
    );
    expect(usedCats.length).toBeGreaterThan(1);
    const [first, second] = usedCats;

    await work.locator(`[data-filter="${first?.id ?? ''}"]`).click();
    await expect(visible).toHaveCount(first?.n ?? 0);
    await expect(work.locator(`[data-filter="${first?.id ?? ''}"]`)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(work.locator('[data-filter="all"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(work.locator('[data-filter-status]')).toHaveText(
      `Показано работ: ${first?.n ?? 0}`,
    );
    // The active filter turns blue; inactive ones stay black.
    await expect(work.locator(`[data-filter="${first?.id ?? ''}"]`)).toHaveCSS(
      'color',
      'rgb(26, 43, 255)',
    );
    await expect(work.locator(`[data-filter="${second?.id ?? ''}"]`)).toHaveCSS(
      'color',
      'rgb(0, 0, 0)',
    );

    // The counter counts works, not players: external ones have no video.
    const status = work.locator('[data-filter-status]');
    for (const c of usedCats) {
      await work.locator(`[data-filter="${c.id}"]`).click();
      await expect(visible).toHaveCount(c.n);
      await expect(status).toHaveText(`Показано работ: ${c.n}`);
    }
    await work.locator('[data-filter="all"]').click();
    await expect(visible).toHaveCount(published.length);
    await expect(status).toHaveText(`Показано работ: ${published.length}`);
  });

  test('frames each video at its own ratio: vertical 9:16, horizontal wide', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const card of await page.locator('#work [data-category]').all()) {
      const box = await card.locator('[data-footage]').boundingBox();
      const ratio = (box?.width ?? 0) / (box?.height ?? 1);
      const orientation = await card.getAttribute('data-orientation');
      if (orientation === 'vertical') expect(ratio).toBeCloseTo(9 / 16, 2);
      else expect(ratio).toBeGreaterThanOrEqual(1.59);
    }
  });

  test('plays one video at a time and pauses a card when it is filtered out', async ({ page }) => {
    const work = page.locator('#work');
    // Real playback (no codec assumptions): play() is called on muted videos.
    const play = (id: string) =>
      page.evaluate(async (sel) => {
        const v = document.querySelector<HTMLVideoElement>(sel);
        if (!v) return 'missing';
        v.muted = true;
        try {
          await v.play();
          return 'playing';
        } catch (e) {
          return String(e);
        }
      }, `#work [data-category] article[aria-labelledby="project-${id}"] video`);
    const paused = (id: string) =>
      page
        .locator(`#work article[aria-labelledby="project-${id}"] video`)
        .evaluate((v: HTMLVideoElement) => v.paused);

    expect(await play('fashion')).toBe('playing');
    expect(await play('podcast')).toBe('playing');
    await expect.poll(() => paused('fashion')).toBe(true);
    expect(await paused('podcast')).toBe(false);

    await work.locator('[data-filter="reels"]').click();
    await expect.poll(() => paused('podcast')).toBe(true);
  });

  test('filters work from the keyboard', async ({ page }) => {
    const last = usedCats.at(-1);
    const filter = page.locator(`#work [data-filter="${last?.id ?? ''}"]`);
    await filter.focus();
    await page.keyboard.press('Enter');
    await expect(filter).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#work [data-category]:visible')).toHaveCount(last?.n ?? 0);
    await page.locator('#work [data-filter="all"]').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('#work [data-category]:visible')).toHaveCount(published.length);
  });

  test("each project shows the owner's roles, each circled in blue", async ({ page }) => {
    const cards = page.locator('#work [data-category]');
    for (const card of await cards.all()) {
      const marks = card.locator('.kadr-mark');
      // Unconfirmed roles are not guessed: such a card shows none.
      if ((await marks.count()) === 0) continue;
      for (const mark of await marks.all()) {
        await expect(mark).toHaveCSS('color', 'rgb(0, 0, 0)');
        const loop = mark.locator('.kadr-mark-loop');
        await expect(loop).toHaveAttribute('aria-hidden', 'true');
        await expect(loop).toHaveCSS('background-color', 'rgb(26, 43, 255)');
      }
    }
    await expect(page.locator('#work [data-category]').first().locator('.kadr-mark')).toHaveText([
      'Съёмка',
      'Монтаж',
    ]);
    // Editing-only work is never presented as filmed.
    await expect(
      page.locator('#work article[aria-labelledby="project-podcast"] .kadr-mark'),
    ).toHaveText(['Монтаж']);
    // Removed at the owner's request.
    for (const id of ['corporate', 'motorcycles', 'dance-reel']) {
      await expect(page.locator(`#project-${id}`)).toHaveCount(0);
    }
    await expect(page.locator('#work')).not.toContainText(/Корпоратив|Мотобат|Танцевальный рилс/);
  });

  test('loads only same-origin resources (no CDN or third-party media)', async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL ?? 'http://invalid').origin;
    const external: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      // WebKit hands its video elements same-origin blob: URLs; those are local.
      const local = url.startsWith(origin) || url.startsWith(`blob:${origin}/`);
      if (!local && !url.startsWith('data:')) external.push(url);
    });
    await page.reload();
    await page.waitForLoadState('networkidle');
    expect(external).toEqual([]);
  });

  test('renders with its self-hosted typeface', async ({ page }) => {
    await page.evaluate(() => document.fonts.ready);
    const loaded = await page.evaluate(() =>
      [...document.fonts]
        .filter((face) => face.status === 'loaded')
        .map((face) => face.family.replace(/["']/g, '')),
    );
    for (const family of SITE_FONTS) expect(loaded).toContain(family);
  });

  test('runs no animations when reduced motion is requested', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await page.evaluate(() => window.scrollTo(0, window.innerHeight));
    await page.locator(`#work [data-filter="${usedCats.at(-1)?.id ?? ''}"]`).click();
    await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
    expect(
      await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior),
    ).toBe('auto');
  });
});

test.describe('@smoke source attribution', () => {
  test('a project with a source shows «Источник: …» on its card, others show none', async ({
    page,
  }) => {
    await page.goto('');
    for (const p of published) {
      const line = page.locator(`#work article[aria-labelledby="project-${p.id}"] [data-source]`);
      if (p.source) await expect(line).toHaveText(`Источник: ${p.source.label}`);
      else await expect(line).toHaveCount(0);
    }
  });
});

test.describe('@smoke more work (external folder)', () => {
  const moreWork = content.moreWork;

  test('a link right after the portfolio, before the reviews, opening in a new tab', async ({
    page,
  }) => {
    expect(moreWork, 'content.moreWork').toBeDefined();
    await page.goto('');
    const link = page.getByTestId('more-work-link');
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute('href', moreWork?.href ?? '');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(link).toContainText(moreWork?.label ?? '');
    await expect(link).toHaveAccessibleName(`${moreWork?.label ?? ''} (откроется в новой вкладке)`);
    await expect(link.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    // Inside the portfolio section, after the last project; reviews come later.
    await expect(page.locator('#work [data-more-work] a')).toHaveCount(1);
    const order = await page.evaluate(() => {
      const a = document.querySelector('[data-testid="more-work-link"]');
      const list = document.querySelector('[data-project-list]');
      const reviews = document.querySelector('#testimonials');
      const after = (x: Node | null, y: Node | null) =>
        Boolean(x && y && x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { afterList: after(list, a), beforeReviews: after(a, reviews) };
    });
    expect(order).toEqual({ afterList: true, beforeReviews: true });
    // No embed, script or extra request to the external host.
    await expect(page.locator('iframe, script[src*="yandex"]')).toHaveCount(0);
    // Every published project is still there.
    await expect(page.locator('#work [data-project-list] > li')).toHaveCount(published.length);
  });

  test('KADR button: blue frame, keyboard focus, fills blue on hover', async ({ page }) => {
    await page.goto('');
    const link = page.getByTestId('more-work-link');
    await link.scrollIntoViewIfNeeded();
    await expect(link).toHaveCSS('border-top-color', 'rgb(26, 43, 255)');
    await expect(link).toHaveCSS('color', 'rgb(26, 43, 255)');
    await link.focus();
    await expect(link).toBeFocused();
    await link.hover();
    await expect(link).toHaveCSS('background-color', 'rgb(26, 43, 255)');
  });
});

test.describe('@smoke metadata', () => {
  test('Russian title, description, Open Graph, favicon and structured data', async ({
    page,
    request,
  }) => {
    await page.goto('');
    await expect(page).toHaveTitle(siteConfig.homeTitle ?? siteConfig.name);
    expect(siteConfig.homeTitle).toMatch(/^.+ — видеограф: съёмка, монтаж и озвучка видео$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    const meta = (selector: string) => page.locator(selector).getAttribute('content');
    expect(await meta('meta[name="description"]')).toBe(siteConfig.description);
    expect(siteConfig.description).toMatch(new RegExp(`^Видеограф ${person.name}`));
    expect(await meta('meta[property="og:title"]')).toContain(person.name);
    expect(await meta('meta[property="og:description"]')).toBe(siteConfig.description);
    expect(await meta('meta[property="og:locale"]')).toBe('ru_RU');
    expect(await meta('meta[property="og:site_name"]')).toBe(siteConfig.name);
    expect(siteConfig.name).toBe(`${person.name} — видеограф`);
    expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
    if (!siteConfig.demo) await expect(page.locator('body')).not.toContainText(/Демо|Demo/);

    // Social preview: absolute URL, PNG, 1200×630.
    const og = (await meta('meta[property="og:image"]')) ?? '';
    expect(og).toMatch(/^https?:\/\/.+\/og\.png$/);
    const ogPath = new URL(og).pathname.split('/').pop() ?? '';
    const image = await request.get(ogPath);
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toContain('image/png');
    const png = await image.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);

    // Icons: SVG favicon, ICO fallback, Apple touch icon — all served.
    for (const selector of [
      'link[rel="icon"][type="image/svg+xml"]',
      'link[rel="icon"][sizes="32x32"]',
      'link[rel="apple-touch-icon"]',
    ]) {
      const href = await page.locator(selector).getAttribute('href');
      expect(href, selector).toBeTruthy();
      const res = await request.get(new URL(href ?? '', page.url()).href);
      expect(res.status(), selector).toBe(200);
    }

    // Structured data carries only facts from content.
    const ld = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}',
    ) as { '@type': string; name: string; jobTitle: string; knowsAbout: string[] };
    expect(ld['@type']).toBe('Person');
    expect(ld.name).toBe(person.name);
    expect(ld.jobTitle).toBe('Видеограф');
    expect(ld.knowsAbout).toContain('Монтаж');
  });
});

test.describe('@smoke home page on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('menu opens, jumps to a section and closes (link and Escape)', async ({ page }) => {
    await page.goto('');
    const toggle = page.locator('[data-menu-toggle]');
    await expect(toggle).toBeVisible();
    const panel = page.locator(`#${await toggle.getAttribute('aria-controls')}`);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).toBeVisible();
    await panel.getByRole('link', { name: 'Услуги', exact: true }).click();
    await expect(panel).toBeHidden();
    await expect(page.locator('#services')).toBeInViewport();

    await toggle.click();
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(toggle).toBeFocused();
  });
});

test.describe('@smoke desktop navigation', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  // Regression: an unlayered helper class once overrode `lg:hidden`, so the phone
  // menu button showed next to the desktop section links.
  test('section links are shown and the phone menu button is hidden', async ({ page }) => {
    await page.goto('');
    const nav = page.locator('[data-site-header] nav[aria-label="Разделы"]');
    await expect(nav).toBeVisible();
    await expect(page.locator('[data-menu-toggle]')).toBeHidden();
    await expect(nav.getByRole('link')).toHaveText([
      'Шоурил',
      'Работы',
      'Услуги',
      'Обо мне',
      'Отзывы',
      'Контакты',
    ]);
  });

  test('every header link lands its section heading below the header', async ({ page }) => {
    await page.goto('');
    await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
    const links = page.locator('[data-site-header] nav a');
    for (const link of await links.all()) {
      const id = ((await link.getAttribute('href')) ?? '').slice(1);
      await link.click();
      await expect
        .poll(() =>
          page.evaluate((target) => {
            const header = document.querySelector('[data-site-header]');
            const heading = document.querySelector(`#${target} h2`);
            if (!header || !heading) return -999;
            const atEnd =
              Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 1;
            if (atEnd) return 0;
            return heading.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
          }, id),
        )
        .toBeGreaterThanOrEqual(0);
    }
  });

  test('keyboard: skip link, then visible focus on every stop', async ({ page, browserName }) => {
    // WebKit (Safari default) moves Tab focus to form controls only, not links.
    test.skip(browserName !== 'chromium', 'Tab-to-links is a Chromium default');
    await page.goto('');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Перейти к содержимому' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    const stops: string[] = [];
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const style = getComputedStyle(el);
        return {
          name: (el.textContent ?? '').trim().slice(0, 30),
          outline: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
        };
      });
      if (!info) break;
      expect(info.outline, `focus ring on "${info.name}"`).toBe(true);
      stops.push(info.name);
    }
    expect(stops).toContain('Обсудить проект');
    expect(stops).toContain('Смотреть шоурил');
  });
});
