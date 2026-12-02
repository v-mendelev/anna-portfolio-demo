/**
 * A fake secret put into the environment of the E2E build (playwright.config.ts)
 * under the names real build secrets use. tests/e2e/smoke.spec.ts then checks
 * that it appears nowhere in the built site: only PUBLIC_* variables may reach
 * public assets.
 */
export const BUILD_SECRET_CANARY = 'canary-secret-7f3c9a1e-must-not-appear-in-dist';

export const BUILD_SECRET_ENV = {
  TIMEWEB_CLOUD_TOKEN: BUILD_SECRET_CANARY,
  TIMEWEB_APP_ID: '7604',
} as const;
