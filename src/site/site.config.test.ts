import { describe, expect, it } from 'vitest';
import { resolveDeployConfig } from '../lib/deploy/resolve';
import { siteConfig } from './site.config';

describe('demo deploy target', () => {
  it('publishes GitHub Pages under /anna-portfolio-demo', () => {
    expect(resolveDeployConfig({ DEPLOY_TARGET: 'github-pages' }, siteConfig.deploy)).toEqual({
      target: 'github-pages',
      site: 'https://v-mendelev.github.io',
      base: '/anna-portfolio-demo',
    });
  });

  it('is marked as a demonstration on every page', () => {
    expect(siteConfig.demo?.notice).toMatch(/^Демонстрационная версия/);
  });
});
