import { describe, expect, it } from 'vitest';
import { robotsTxt, sitemapXml } from './seo';

describe('robotsTxt', () => {
  it('disallows everything until indexing is enabled', () => {
    expect(robotsTxt({ indexable: false, sitemapUrl: 'https://x.ru/sitemap.xml' })).toBe(
      'User-agent: *\nDisallow: /\n',
    );
  });

  it('allows crawling and advertises the sitemap when indexable', () => {
    const txt = robotsTxt({ indexable: true, sitemapUrl: 'https://x.ru/sitemap.xml' });
    expect(txt).toContain('Allow: /');
    expect(txt).toContain('Sitemap: https://x.ru/sitemap.xml');
    expect(txt).not.toContain('Disallow');
  });
});

describe('sitemapXml', () => {
  it('lists absolute URLs, escaped', () => {
    const xml = sitemapXml(['https://x.ru/', 'https://x.ru/?a=1&b=2']);
    expect(xml).toContain('<loc>https://x.ru/</loc>');
    expect(xml).toContain('<loc>https://x.ru/?a=1&amp;b=2</loc>');
    expect(xml.startsWith('<?xml')).toBe(true);
  });
});
