# maurosthoughts.com

A minimalist, alternative personal blog that unfolds like a manifesto. Features:

- Terminal-style "thinking" line with blinking cursor
- Typed quotes that appear on scroll
- Scroll-lock micro-pauses to guide user attention
- Hidden navigation revealed at the end
- Editorial, red/black color palette with minimal design

## Future plans

- Convert content to Markdown for easier writing
- Upgrade to Astro for static site generation
- Publish long-form essays directly from markdown files

## Usage

1. Clone the repository
2. Serve the folder locally (root-relative paths need a server), e.g. `python3 -m http.server`
3. Or deploy to GitHub Pages / Netlify for live hosting

## Publishing a new essay

Besides the essay page itself, update:

- the carousel card in `index.html`
- `sitemap.xml` and `feed.xml` (RSS)
- `images/writings/<slug>.webp` (card, ~900px) and `<slug>-og.jpg` (1200×630 social preview)

## Firestore rules

The thought playground's security rules live in `firestore.rules`. Deploy them with:

```bash
npx firebase-tools deploy --only firestore:rules
```
