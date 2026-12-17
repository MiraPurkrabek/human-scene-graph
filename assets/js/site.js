/* Shared page behaviour: copy buttons, current nav item, lazy iframes. */
(function () {
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('.copy');
    if (!b) return;
    const src = document.getElementById(b.dataset.target);
    const txt = src ? src.innerText : '';
    try { await navigator.clipboard.writeText(txt); }
    catch (_) {
      const r = document.createRange(); r.selectNodeContents(src);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); s.removeAllRanges();
    }
    const old = b.textContent; b.textContent = 'Copied ✓';
    setTimeout(() => { b.textContent = old; }, 1600);
  });

  // mark current page in nav
  const here = location.pathname.replace(/index\.html$/, '').replace(/\/$/, '');
  document.querySelectorAll('.site-nav a').forEach(a => {
    const p = new URL(a.href, location.href).pathname.replace(/index\.html$/, '').replace(/\/$/, '');
    if (p === here && !a.hash) a.setAttribute('aria-current', 'page');
  });

  // lazy-load iframes marked data-src once near the viewport
  const lazy = document.querySelectorAll('iframe[data-src]');
  if (lazy.length) {
    const io = new IntersectionObserver((ents) => ents.forEach(en => {
      if (en.isIntersecting) { en.target.src = en.target.dataset.src; io.unobserve(en.target); }
    }), { rootMargin: '400px' });
    lazy.forEach(f => io.observe(f));
  }
})();
