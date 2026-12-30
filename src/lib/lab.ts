/**
 * The component lab: pages that show a component before the site uses it. They
 * exist only in the E2E build (COMPONENT_LAB=1), never in a published one.
 */
export interface LabRoute {
  pattern: string;
  entrypoint: string;
}

const ROUTES: readonly LabRoute[] = [
  { pattern: '/lab/data-consent', entrypoint: './tests/e2e/lab/data-consent.astro' },
];

export function labRoutes(env: {
  COMPONENT_LAB?: string | undefined;
  DEPLOY_TARGET?: string | undefined;
}): readonly LabRoute[] {
  if (env.COMPONENT_LAB !== '1') return [];
  if ((env.DEPLOY_TARGET ?? 'local') !== 'local')
    throw new Error('COMPONENT_LAB is for tests only and must not be set in a deploy build.');
  return ROUTES;
}
