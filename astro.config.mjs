// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://maurosthoughts.com',
  // Emit /content/writings/<slug>.html (not /<slug>/index.html) so existing URLs keep working.
  build: { format: 'file' },
  // The essay titles rely on whitespace inside <span class="space"> elements.
  compressHTML: false,
});
