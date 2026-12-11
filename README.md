# maurosthoughts.com

A minimalist, alternative personal blog that unfolds like a manifesto. Features:

- Terminal-style "thinking" line with blinking cursor
- Typed quotes that appear on scroll
- Scroll-lock micro-pauses to guide user attention
- Hidden navigation revealed at the end
- Editorial, red/black color palette with minimal design

## Stack

Built with [Astro](https://astro.build) as a static site and deployed to GitHub Pages by
`.github/workflows/deploy.yml` on every push to `main`. Pull requests run
`.github/workflows/ci.yml`: type-check, build, and a Lighthouse report (`lighthouserc.json`).

```text
src/content/writings/   essays (Markdown + frontmatter): the single source for each essay
src/pages/              homepage, essay route, feed.xml, sitemap.xml
src/components/         shared markup (head, radio, help terminal, colour palette)
src/layouts/            simulation page layout
src/scripts/            client JS, bundled by Astro/Vite (three.js comes from npm)
public/                 served as-is: css, images, models, games, narration .txt
tools/copy-draco.mjs    copies the Draco decoder from three into public/vendor/ (runs before dev/build)
```

The essay text is pre-rendered into the HTML (readable by search engines, link previews and
no-JS readers), then replayed by the typing effect in `src/scripts/pages/writing.js`.

## Development

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # outputs dist/
npm run check    # type-check .astro files
```

## Publishing a new essay

1. Add `src/content/writings/<slug>.md`. Copy the frontmatter from an existing essay
   (`title`, `heading`, `intro`, `description`, `date`, `card`, optional `features`).
2. Add `images/writings/<slug>.webp` (card, ~900px wide) and `<slug>-og.jpg` (1200×630) under `public/`.
3. Add the narration script `public/content/writings/<slug>.txt` (read aloud by the speaker button).

The homepage carousel, RSS feed, sitemap and social tags are generated from the frontmatter.

## Firebase rules

The thought playground's security rules live in `firestore.rules`. Deploy them with:

```bash
npx firebase-tools deploy --only firestore:rules
```

DEAD_PIXEL.EXE's leaderboards (all-time and daily) use a separate Realtime Database project. Its
rules live in `firebase/dead-pixel/database.rules.json`:

```bash
cd firebase/dead-pixel && npx firebase-tools deploy --only database --project dead-pixel-line
```

The game itself is `src/pages/content/games/dead-pixel.astro` (markup), `public/js/games/dead-pixel.js`
and `public/css/dead-pixel.css`. Add `?debug` to the URL for the level-jump (L) and god-mode (G) keys;
runs that use them are not ranked.

## Licence

Essays are licensed [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/); everything else
is all rights reserved. See [LICENSE.md](LICENSE.md).
