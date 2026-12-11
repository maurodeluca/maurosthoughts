import { typeText } from '../core/typing.js';

// Essay pages: the text is pre-rendered into #writing at build time and embedded as
// markdown in #writing-source; this replays it with the typing effect.
function initWritingPage() {
  const writingEl = document.getElementById('writing');
  const introEl = document.getElementById('intro');
  const sourceEl = document.getElementById('writing-source');
  if (!writingEl || !introEl || !sourceEl) return;

  const contentText = JSON.parse(sourceEl.textContent);
  writingEl.dataset.typing = '1'; // tells the no-JS fallback in the page head to stand down

  typeText(introEl.dataset.text || '', introEl, 45, () => {
    setTimeout(() => {
      typeText(contentText, writingEl, 20);
    }, 400);
  });
}

initWritingPage();
