import type { APIRoute } from 'astro';
import { withBase } from '../lib/paths';
import { sitemapXml } from '../lib/seo';

/** sitemap.xml: the indexable pages (the home page; redirects and 404 are excluded). */
export const GET: APIRoute = ({ site }) =>
  new Response(sitemapXml([new URL(withBase('/'), site).toString()]), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
