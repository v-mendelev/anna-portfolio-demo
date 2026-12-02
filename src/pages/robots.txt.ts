import type { APIRoute } from 'astro';
import { env } from '../config/features';
import { withBase } from '../lib/paths';
import { robotsTxt } from '../lib/seo';

/** robots.txt: disallows everything unless PUBLIC_SITE_INDEXABLE=true. */
export const GET: APIRoute = ({ site }) => {
  const sitemapUrl = new URL(withBase('/sitemap.xml'), site).toString();
  return new Response(robotsTxt({ indexable: env.indexable, sitemapUrl }), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
