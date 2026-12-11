import type { APIContext } from 'astro';
import { getWritings, writingPath, isoDate } from '../lib/site';

const STATIC_PAGES = [
  '/content/simulations/nebula.html',
  '/content/simulations/supernova.html',
  '/content/simulations/blackhole.html',
  '/content/games/dead-pixel.html',
];

export async function GET({ site }: APIContext) {
  const writings = await getWritings();
  const url = (path: string, priority: string, lastmod?: Date) =>
    `  <url>\n    <loc>${new URL(path, site)}</loc>\n` +
    (lastmod ? `    <lastmod>${isoDate(lastmod)}</lastmod>\n` : '') +
    `    <priority>${priority}</priority>\n  </url>\n`;

  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    url('/', '1.00', writings[0]?.data.date) +
    writings.map((w) => url(writingPath(w.id), '0.80', w.data.date)).join('') +
    STATIC_PAGES.map((p) => url(p, '0.50')).join('') +
    '</urlset>\n';

  return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
}
