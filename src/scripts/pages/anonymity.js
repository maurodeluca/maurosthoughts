import { detectIncognito } from 'detectincognitojs';
import { typeText, markdownToHtml } from '../core/typing.js';

async function showLocked(writingEl, contentText) {
  const wrapper = document.querySelector('.writing-wrapper');
  if (!wrapper) return;

  // Change terminal text to identity detected
  const cursorLine = document.querySelector('.cursor-line');
  if (cursorLine) {
    cursorLine.innerHTML = 'identity detected.<span class="cursor"></span>';
  }

  // Hide narration button
  const readBtn = document.getElementById('read-text');
  if (readBtn) readBtn.style.display = 'none';

  // Fill the text box with blurred content
  writingEl.innerHTML = markdownToHtml(contentText);
  writingEl.removeAttribute('data-prerendered');

  wrapper.classList.add('locked');

  // Fade in the icon
  const svg = document.querySelector('.incognito-overlay svg');
  if (svg) {
    requestAnimationFrame(() => svg.classList.add('visible'));
  }
}

async function initAnonymityPage() {
  const writingEl = document.getElementById('writing');
  if (!writingEl) return;
  writingEl.dataset.typing = '1'; // tells the no-JS fallback in the page head to stand down

  const introTarget = document.getElementById('intro');
  const sourceEl = document.getElementById('writing-source');
  if (!introTarget || !sourceEl) return;

  const isIncognito = await detectIncognito();
  const isPrivate = isIncognito.isPrivate;

  const introText = introTarget.dataset.text || '';
  const contentText = JSON.parse(sourceEl.textContent);

  if (!isPrivate) {
    showLocked(writingEl, contentText);
    return;
  }

  typeText(introText, introTarget, 45, () => {
    setTimeout(() => {
      typeText(contentText, writingEl, 20);
    }, 400);
  });
}

initAnonymityPage();