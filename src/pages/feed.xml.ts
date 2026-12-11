import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE_NAME, CONTENT_LICENSE, getWritings, writingPath } from '../lib/site';

export async function GET(context: APIContext) {
  const writings = await getWritings();
  return rss({
    title: SITE_NAME,
    description: 'Thoughts on work, technology, creativity, and systems.',
    site: context.site!,
    items: writings.map((w) => ({
      title: w.data.title,
      description: w.data.description,
      pubDate: w.data.date,
      link: writingPath(w.id),
    })),
    customData: `<language>en</language><copyright>${CONTENT_LICENSE.name}: ${CONTENT_LICENSE.url}</copyright>`,
  });
}
