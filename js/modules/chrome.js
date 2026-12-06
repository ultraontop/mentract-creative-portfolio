/* Global chrome: smooth scroll, nav state, progress, reveal-on-scroll, custom cursor */
import { clamp, lerp, $, $$, prefersReducedMotion, isCoarse } from './util.js';

/* ---------------- Smooth scroll (wheel-eased; native scroll everywhere else) ---------------- */
export function initSmoothScroll() {
  const html = document.documentElement;
  const api = {
    scrollTo(y) { window.scrollTo({ top: y, behavior: 'smooth' }); },
  };
  if (prefersReducedMotion() || isCoarse()) { html.classList.add('no-smooth'); return api; }

  const max = () => Math.max(0, html.scrollHeight - innerHeight);
  let target = scrollY, current = scrollY, raf = 0, last = 0, animating = false;

  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    current = lerp(current, target, 1 - Math.exp(-dt * 8.5));
    if (Math.abs(target - current) < 0.4) { current = target; animating = false; }
    window.scrollTo(0, current);
    if (animating) raf = requestAnimationFrame(frame); else raf = 0;
  };
  const kick = () => { animating = true; if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.defaultPrevented || document.body.classList.contains('is-locked')) return;
    if (e.target.closest && e.target.closest('textarea, [data-native-scroll]')) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? innerHeight : 1;
    if (!animating) { target = scrollY; current = scrollY; }
    target = clamp(target + e.deltaY * unit, 0, max());
    kick();
  }, { passive: false });

  // keep in sync when the page is scrolled by keyboard, scrollbar, anchors or other code
  addEventListener('scroll', () => { if (!animating) { target = current = scrollY; } }, { passive: true });

  api.scrollTo = (y, { instant = false } = {}) => {
    target = clamp(y, 0, max());
    if (instant) { current = target; window.scrollTo(0, target); return; }
    kick();
  };
  return api;
}

/* ---------------- Anchor links ---------------- */
export function initAnchors(scroller) {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    scroller.scrollTo(id === 'hero' ? 0 : el.getBoundingClientRect().top + scrollY);
    // no #fragment in the URL: a refresh always starts again from the top
  });
}

/* ---------------- Logo = start over ----------------
   Clicking the Mentract logo reloads the site from the very top, so the entrance animation plays again. */
export function initBrandReset() {
  const brand = $('.nav__brand');
  if (!brand) return;
  brand.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;   // keep open-in-new-tab working
    e.preventDefault();
    window.scrollTo(0, 0);
    location.replace(location.pathname + location.search);
  });
}

/* ---------------- Nav index, progress bar, current link ----------------
   Section positions are measured once (and again only when the page's size changes), so scrolling does no layout reads:
   each frame just compares scrollY with cached numbers and writes one transform. */
export function initScrollState() {
  const sections = $$('.section');
  const idx = $('#navIdx');
  const bar = $('#progressBar');
  const links = $$('.nav__links a');
  let ticking = false, lastIdx = '', tops = [], max = 1, lastP = -1;

  const measure = () => {
    tops = sections.map((s) => s.getBoundingClientRect().top + scrollY);
    max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  };
  const update = () => {
    ticking = false;
    const p = clamp(scrollY / max, 0, 1);
    if (Math.abs(p - lastP) > 0.0005) { lastP = p; bar.style.transform = `scaleX(${p})`; }
    const line = scrollY + innerHeight * 0.45;
    let k = 0;
    for (let i = 0; i < tops.length; i++) if (tops[i] <= line) k = i;
    const current = sections[k], n = current.dataset.index;
    if (n !== lastIdx) {
      lastIdx = n; idx.textContent = n;
      links.forEach((a) => a.classList.toggle('is-current', a.getAttribute('href') === `#${current.id}`));
    }
  };
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', () => { measure(); req(); }, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(() => { measure(); req(); }).observe(document.body);
  measure(); update();
}
/* ---------------- Reveal on scroll ---------------- */
export function initReveal() {
  const els = $$('.reveal, .line-mask');
  if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  els.forEach((e) => io.observe(e));
}

/* ---------------- Custom cursor ----------------
   Eases toward the pointer with a frame-rate-independent spring and stops its animation loop once it has caught up,
   so an idle mouse costs nothing (and 120/144 Hz screens move it at the same speed as 60 Hz ones). */
export function initCursor() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const c = $('#cursor'), label = $('#cursorLabel');
  document.body.classList.add('has-cursor');
  let x = -100, y = -100, cx = x, cy = y, on = false, raf = 0, last = 0, lastTarget = null;
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    const k = 1 - Math.exp(-dt * 16);
    cx = lerp(cx, x, k); cy = lerp(cy, y, k);
    if (Math.abs(cx - x) < 0.15 && Math.abs(cy - y) < 0.15) { cx = x; cy = y; raf = 0; }
    c.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    if (raf) raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  addEventListener('pointermove', (e) => {
    x = e.clientX; y = e.clientY;
    if (!on) { on = true; c.classList.add('is-on'); cx = x; cy = y; }
    wake();
    if (e.target === lastTarget) return;              // the hover state only changes when the element under the pointer does
    lastTarget = e.target;
    const t = e.target.closest ? e.target.closest('[data-cursor]') : null;
    if (t) { label.textContent = t.dataset.cursor; c.classList.add('has-label'); c.classList.remove('on-link'); }
    else {
      c.classList.remove('has-label');
      c.classList.toggle('on-link', !!(e.target.closest && e.target.closest('a, button, .row, .poster, .card')));
    }
  }, { passive: true });
  document.addEventListener('pointerleave', () => { on = false; c.classList.remove('is-on'); });
}