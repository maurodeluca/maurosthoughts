import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const writings = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/writings' }),
  schema: z.object({
    /** Plain-text title, used in <title>, RSS, and structured data. */
    title: z.string(),
    /** Page <h1> markup; accent words are wrapped in <span class="accent">. */
    heading: z.string(),
    /** Line typed out above the essay. */
    intro: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    /** Homepage carousel card. */
    card: z.object({
      title: z.string(),
      excerpt: z.string(),
    }),
    /** Optional per-essay extras. */
    features: z.array(z.enum(['life', 'incognito'])).default([]),
  }),
});

export const collections = { writings };
