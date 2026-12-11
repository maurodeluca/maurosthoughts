function initRevealOnScroll() {
  const revealObserver = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        // Reveal once 30% of the element, or 30% of the viewport, is covered. The second test
        // matters for elements taller than the screen, whose ratio can never reach 0.3.
        const enough = entry.intersectionRatio >= 0.3
          || entry.intersectionRect.height >= window.innerHeight * 0.3;
        if (entry.isIntersecting && enough) {
          entry.target.classList.add('visible');
        }
      });
    },
    { threshold: [0, 0.05, 0.1, 0.2, 0.3] }
  );

  document.querySelectorAll('.content').forEach(el => {
    revealObserver.observe(el);
  });
}

export { initRevealOnScroll };
