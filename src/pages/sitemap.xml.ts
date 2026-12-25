import type { APIRoute } from 'astro';
import { legalPath } from '../lib/legal/site';
import { withBase } from '../lib/paths';
import { sitemapXml } from '../lib/seo';
import { legalSite } from '../site/legal';

/**
 * sitemap.xml: the indexable pages — the home page and the legal documents
 * that are final (drafts are noindex). Redirects and 404 are excluded.
 */
export const GET: APIRoute = ({ site }) =>
  new Response(
    sitemapXml([
      new URL(withBase('/'), site).toString(),
      ...legalSite.documents
        .filter((d) => d.status === 'final')
        .map((d) => new URL(withBase(legalPath(d.slug)), site).toString()),
    ]),
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
