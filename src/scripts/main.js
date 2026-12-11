import { initRevealOnScroll } from './core/reveal.js';
import { initSectionNavigation } from './core/scroll.js';
import { setTypingSkipped } from './core/typing.js';
import { initHomePage } from './pages/home.js';

// Nav dropdown
const navDropdown = document.querySelector('.nav-dropdown');
const navToggle   = document.querySelector('.nav-toggle');
if (navDropdown && navToggle) {
  navToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = navDropdown.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', open);
  });
  // Close when clicking a menu link
  navDropdown.querySelectorAll('.nav-menu a').forEach(link => {
    link.addEventListener('click', () => {
      navDropdown.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
    });
  });
  // Close on outside click
  document.addEventListener('click', (e) => {
    if (!navDropdown.contains(e.target)) {
      navDropdown.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
    }
  });
}

// Initialize core functionality
initRevealOnScroll();
initSectionNavigation();

// Initialize pages
initHomePage();

// three.js is only needed on the homepage; load the shape (and three) as a separate chunk once its
// section is within a screen of the viewport, so essay pages and first paint skip it.
const shapeContainer = document.getElementById('shape-container');
if (shapeContainer) {
  const shapeObserver = new IntersectionObserver((entries) => {
    if (!entries[0].isIntersecting) return;
    shapeObserver.disconnect();
    import('./shape.js').then(({ initShape }) => initShape());
  }, { rootMargin: '100% 0px' });
  shapeObserver.observe(shapeContainer.closest('section') || shapeContainer);
}

// Skip typing button handler
const skipBtn = document.getElementById('skipTyping');
if (skipBtn) {
  skipBtn.addEventListener('click', () => {
    setTypingSkipped(true);
  });
}