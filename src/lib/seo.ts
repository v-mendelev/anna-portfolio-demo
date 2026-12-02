/**
 * robots.txt and sitemap.xml for a static site.
 *
 * Indexing is opt-in (PUBLIC_SITE_INDEXABLE=true, production only, after the
 * domain migration is verified). Until then robots.txt disallows everything,
 * matching the `noindex` meta tag on every page; the sitemap is still built
 * but not advertised.
 */

export function robotsTxt(options: { indexable: boolean; sitemapUrl: string }): string {
  if (!options.indexable) return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nAllow: /\n\nSitemap: ${options.sitemapUrl}\n`;
}

/** Minimal sitemap: absolute page URLs, in the given order. */
export function sitemapXml(urls: readonly string[]): string {
  const escape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const entries = urls.map((u) => `  <url><loc>${escape(u)}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}
