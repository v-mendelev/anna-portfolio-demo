/**
 * Legal document pages: permanent footer links, version and date, numbered
 * sections with working anchors, cross-document links, draft marking and
 * print styles. Content-driven (src/site/legal), so it runs on the demo too.
 */
import { anchorId, findPlaceholders } from '../../src/lib/legal/document';
import { legalPath } from '../../src/lib/legal/site';
import { legalSite } from '../../src/site/legal';
import { expect, test } from './fixtures';

const rel = (slug: string) => legalPath(slug).replace(/^\//, '');

test.describe('@smoke legal documents', () => {
  test('every page links to every document in the footer', async ({ page }) => {
    for (const path of ['', ...legalSite.documents.map((d) => rel(d.slug))]) {
      await page.goto(path);
      const nav = page.getByRole('navigation', { name: 'Документы' });
      for (const doc of legalSite.documents) {
        await expect(
          nav.getByRole('link', { name: doc.shortTitle }),
          `${path} → ${doc.slug}`,
        ).toHaveAttribute('href', new RegExp(`/${doc.slug}/$`));
      }
    }
  });

  test('the retired general consent page is not published or linked, and nothing asks to accept a document', async ({
    page,
    request,
  }) => {
    expect((await request.get(rel('personal-data-consent'))).status()).toBe(404);
    for (const path of ['', ...legalSite.documents.map((d) => rel(d.slug))]) {
      await page.goto(path);
      await expect(page.locator('a[href*="personal-data-consent"]'), path).toHaveCount(0);
      // Documents are read freely: no checkbox or "accept" control anywhere.
      await expect(page.locator('input[type="checkbox"]'), path).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: /принимаю|ознакомлен|согласен/i }),
        path,
      ).toHaveCount(0);
    }
  });

  for (const doc of legalSite.documents) {
    test(`${doc.slug}: title, version, date, numbering and links`, async ({ page, request }) => {
      const response = await page.goto(rel(doc.slug));
      expect(response?.status()).toBe(200);
      await expect(page.locator('h1')).toHaveText(doc.title);
      await expect(page.locator('[data-legal-version]')).toHaveText(doc.version);
      await expect(page.locator('[data-legal-effective]')).toHaveText(
        doc.effectiveDate ? doc.effectiveDate.split('-').reverse().join('.') : 'дата не определена',
      );

      // Every section and clause is on the page under its own number.
      for (const s of doc.sections) {
        await expect(page.locator(`#${anchorId('section', s.n)} h2`)).toContainText(`${s.n}.`);
        for (const c of s.clauses) {
          await expect(page.locator(`#${anchorId('clause', c.n)} > .legal-num`)).toHaveText(
            `${c.n}.`,
          );
        }
      }
      // Contents links lead to existing anchors.
      for (const href of await page
        .locator('.legal-toc a')
        .evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
        expect(await page.locator(href ?? '#missing').count(), href ?? '').toBe(1);
      }
      // Cross-document links point at published documents.
      for (const href of await page
        .locator('[data-doc-link]')
        .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href))) {
        const res = await request.get(href);
        expect(res.status(), href).toBe(200);
      }

      // Drafts are marked, not indexed, and show what is missing.
      const draft = page.locator('[data-legal-draft]');
      const robots = page.locator('meta[name="robots"]');
      if (doc.status === 'draft') {
        await expect(draft).toBeVisible();
        await expect(robots).toHaveAttribute('content', /noindex/);
        if (findPlaceholders(doc).some((f) => f.problem.startsWith('placeholder'))) {
          await expect(page.locator('[data-placeholder]').first()).toBeVisible();
        }
      } else {
        await expect(draft).toHaveCount(0);
        await expect(page.locator('[data-placeholder]')).toHaveCount(0);
      }
    });
  }

  test('tables scroll inside the page on a phone and print without site chrome', async ({
    page,
  }) => {
    const withTable = legalSite.documents.find((d) =>
      d.sections.some((s) => s.clauses.some((c) => c.blocks.some((b) => 'table' in b))),
    );
    test.skip(!withTable, 'no document has a table');
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(rel(withTable?.slug ?? ''));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await expect(page.locator('.legal-table').first()).toHaveAttribute('tabindex', '0');

    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('footer')).toBeHidden();
    await expect(page.locator('[data-site-header]')).toBeHidden();
    await expect(page.locator('.legal-print-only')).toBeVisible();
    await expect(page.locator('h1')).toBeVisible();
  });
});
