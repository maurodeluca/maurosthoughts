// Section paging for the homepage. Scrolling itself is native (CSS scroll-snap);
// this only tracks the current section and wires up the arrows, keys and nav links.
let currentSectionIndex = 0;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function initSectionNavigation() {
  const homePage = document.querySelector('.home-page');
  const sections = homePage ? Array.from(homePage.querySelectorAll('section')) : [];

  if (sections.length === 0) return { scrollToSection: () => {} };

  const upArrow = document.querySelector('.section-arrow.last-section');
  const downArrow = document.querySelector('.section-arrow:not(.last-section)');

  function updateArrowStates() {
    if (upArrow) upArrow.classList.toggle('dimmed', currentSectionIndex === 0);
    if (downArrow) downArrow.classList.toggle('dimmed', currentSectionIndex === sections.length - 1);
  }

  // The current section is the one whose top is closest to the viewport top.
  function syncCurrentSection() {
    let best = 0;
    let bestDist = Infinity;
    sections.forEach((section, i) => {
      const dist = Math.abs(section.getBoundingClientRect().top);
      if (dist < bestDist) { bestDist = dist; best = i; }
    });
    if (best !== currentSectionIndex) {
      currentSectionIndex = best;
      updateArrowStates();
    }
  }

  let ticking = false;
  homePage.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; syncCurrentSection(); });
  }, { passive: true });

  function scrollToSection(index) {
    if (index < 0 || index >= sections.length) return;
    sections[index].scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
    currentSectionIndex = index;
    updateArrowStates();
  }

  // Wheel assist: never blocks native scrolling (so trackpad momentum works), but if a
  // deliberate wheel gesture ends with snapping back to the same section, step one section.
  let gestureStart = null;
  let gestureDelta = 0;
  let settleTimer = null;

  function settle() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (gestureStart === null) return;
      syncCurrentSection();
      const atSectionTop = Math.abs(sections[currentSectionIndex].getBoundingClientRect().top) < 2;
      if (currentSectionIndex === gestureStart && atSectionTop && Math.abs(gestureDelta) >= 40) {
        scrollToSection(currentSectionIndex + Math.sign(gestureDelta));
      }
      gestureStart = null;
      gestureDelta = 0;
    }, 160);
  }

  homePage.addEventListener('wheel', e => {
    if (e.ctrlKey || e.target.closest('#terminal-overlay')) return;
    if (gestureStart === null) gestureStart = currentSectionIndex;
    gestureDelta += e.deltaY;
    settle();
  }, { passive: true });

  homePage.addEventListener('scroll', () => { if (gestureStart !== null) settle(); }, { passive: true });

  syncCurrentSection();
  updateArrowStates();

  document.addEventListener('click', e => {
    const arrow = e.target.closest('.section-arrow');
    if (!arrow) return;
    scrollToSection(currentSectionIndex + (arrow.classList.contains('last-section') ? -1 : 1));
  });

  window.addEventListener('keydown', (e) => {
    const el = document.activeElement;
    const tag = el?.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable) return;
    if (document.querySelector('.terminal-overlay.active, .terminal-overlay[aria-hidden="false"]')) return;

    if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault();
      scrollToSection(currentSectionIndex + 1);
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      scrollToSection(currentSectionIndex - 1);
    }
  });

  document.querySelectorAll('nav a').forEach(link => {
    link.addEventListener('click', e => {
      const href = link.getAttribute('href');
      if (!href || !href.startsWith('#')) return;

      const index = sections.indexOf(document.getElementById(href.slice(1)));
      if (index === -1) return;
      e.preventDefault();
      scrollToSection(index);
    });
  });

  return { scrollToSection };
}

export { initSectionNavigation };
