import { test as base, expect } from '@playwright/test';
import { isOwnCancellation } from './issues';

interface Fixtures {
  /**
   * Issues matching this pattern are expected and ignored (e.g. on the 404
   * page). A single RegExp on purpose: Playwright reads a two-element array
   * in test.use() as a [value, options] tuple.
   */
  allowedIssue: RegExp | null;
  /** Path of the page under test that redirects at once (see issues.ts). */
  leaving: string | null;
  pageIssues: string[];
}

/**
 * Extends the base test with automatic collection of console errors,
 * uncaught page errors and failed same-origin requests (broken CSS/JS/
 * image paths). Every test fails if any unexpected issue occurs.
 */
export const test = base.extend<Fixtures>({
  allowedIssue: [null, { option: true }],
  leaving: [null, { option: true }],
  pageIssues: [
    async ({ page, baseURL, allowedIssue, leaving }, use) => {
      const issues: string[] = [];
      const origin = baseURL ? new URL(baseURL).origin : '';
      page.on('console', (msg) => {
        if (msg.type() === 'error') issues.push(`console.error: ${msg.text()}`);
      });
      page.on('pageerror', (err) => issues.push(`pageerror: ${err.message}`));
      page.on('requestfailed', (req) => {
        const failed = {
          url: req.url(),
          reason: req.failure()?.errorText ?? '',
          mainDocument: req.isNavigationRequest() && req.frame() === page.mainFrame(),
        };
        const from = leaving === null ? null : new URL(leaving, baseURL).href;
        if (failed.url.startsWith(origin) && !isOwnCancellation(failed, from))
          issues.push(`request failed: ${failed.url}`);
      });
      page.on('response', (res) => {
        const url = res.url();
        if (
          url.startsWith(origin) &&
          res.status() >= 400 &&
          res.request().resourceType() !== 'document'
        ) {
          issues.push(`HTTP ${res.status()}: ${url}`);
        }
      });
      await use(issues);
      const unexpected = issues.filter((issue) => !allowedIssue?.test(issue));
      expect(unexpected, 'page produced errors or broken requests').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
