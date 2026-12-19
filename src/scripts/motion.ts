// Scroll animations, no library:
//  [data-reveal]        fades up once when it enters the screen (stagger with --i)
//  [data-stagger]       gives each child data-reveal and a stagger index
//  [data-wipe]          uncovers from the bottom while its image zooms 125% -> 100%, tied to scroll
//  [data-drift="1|-1"]  slides sideways as the page scrolls past it
// Everything is skipped when the visitor prefers reduced motion (see the inline script in Base.astro).

const root = document.documentElement;
if (root.classList.contains('motion')) {
  document.querySelectorAll<HTMLElement>('[data-stagger]').forEach((group) => {
    [...group.children].forEach((el, i) => {
      (el as HTMLElement).dataset.reveal = '';
      (el as HTMLElement).style.setProperty('--i', String(i % 6));
    });
  });

  const reveal = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); }
    }),
    { rootMargin: '0px 0px -24px 0px', threshold: 0.05 }
  );
  document.querySelectorAll('[data-reveal]').forEach((el) => reveal.observe(el));

  const wipes = [...document.querySelectorAll<HTMLElement>('[data-wipe]')];
  const drifts = [...document.querySelectorAll<HTMLElement>('[data-drift]')];
  const active = new Set<HTMLElement>();
  const watch = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      e.isIntersecting ? active.add(e.target as HTMLElement) : active.delete(e.target as HTMLElement);
      queue();
    }),
    { rootMargin: '200px 0px' }
  );
  [...wipes, ...drifts].forEach((el) => watch.observe(el));

  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  let queued = false;
  function update() {
    queued = false;
    const vh = innerHeight;
    const maxScroll = root.scrollHeight - vh;
    active.forEach((el) => {
      const r = el.getBoundingClientRect();
      if ('wipe' in el.dataset) {
        if (el.dataset.done) return;
        // Starts when the top edge enters at the bottom; done after ~60% of a screen of scrolling,
        // or by the end of the page for things near the bottom.
        const absTop = r.top + scrollY;
        const start = absTop - vh;
        const end = Math.min(absTop - vh * 0.4, maxScroll);
        const p = end <= start ? 1 : clamp((scrollY - start) / (end - start));
        el.style.setProperty('--p', p.toFixed(3));
        if (p >= 1) el.dataset.done = '1';
      } else {
        const p = clamp((vh - r.top) / (vh + r.height));
        const dir = Number(el.dataset.drift) || 1;
        el.style.transform = `translate3d(${(dir * (p - 0.5) * 24).toFixed(2)}%,0,0)`;
      }
    });
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(update); } }
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  addEventListener('load', queue);
  // Run once the observers have reported what's on screen.
  setTimeout(update, 60);

  // Turning motion off mid-visit shows everything at once.
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (m) => {
    if (m.matches) root.classList.remove('motion');
  });
}
