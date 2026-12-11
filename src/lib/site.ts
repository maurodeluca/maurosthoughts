import { getCollection, type CollectionEntry } from 'astro:content';

export const SITE_NAME = 'maurosthoughts';
export const SITE_DESCRIPTION =
  'Thoughts on work, technology, creativity, and systems — essays and notes by maurodeluca.';
export const AUTHOR = 'maurodeluca';

/** Licence for the essays (see LICENSE.md). */
export const CONTENT_LICENSE = {
  name: 'CC BY-NC 4.0',
  url: 'https://creativecommons.org/licenses/by-nc/4.0/',
};

export type Writing = CollectionEntry<'writings'>;

/** All writings, newest first. */
export async function getWritings(): Promise<Writing[]> {
  const entries = await getCollection('writings');
  return entries.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export const writingPath = (slug: string) => `/content/writings/${slug}.html`;
export const cardImage = (slug: string) => `/images/writings/${slug}.webp`;
export const ogImage = (slug: string) => `/images/writings/${slug}-og.jpg`;

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** e.g. "Jun 9, 2026" */
export const cardDate = (d: Date) =>
  d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/**
 * Must produce the same HTML as markdownToHtml() in public/js/core/typing.js, so the
 * pre-rendered essay matches what the typing effect (or "skip") shows.
 */
export function markdownToHtml(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/_(.+?)_/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');
}

/** Serialise for embedding in a <script type="application/json"> tag. */
export const toScriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
