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
      let cur = null;
      links.forEach((a) => { const on = a.getAttribute('href') === `#${current.id}`; a.classList.toggle('is-current', on); if (on) cur = a; });
      dispatchEvent(new CustomEvent('nav:current', { detail: cur }));   // the glass pill follows (initNavPill)
    }
  };
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', () => { measure(); req(); }, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(() => { measure(); req(); }).observe(document.body);
  measure(); update();
}
/* ---------------- Nav: one liquid-glass pill that glides between links ----------------
   It sits on the hovered / focused link, and otherwise on the link of the section in view (none on the hero).
   Only its transform and width change (one small element), so moving it is cheap. */
export function initNavPill() {
  const wrap = $('.nav__links'), pill = $('.nav__pill');
  if (!wrap || !pill) return;
  const links = $$('a', wrap);
  let current = null, shown = null;
  const place = (a, instant = false) => {
    if (shown) shown.classList.remove('is-pill');
    shown = a;
    if (!a) { pill.classList.remove('is-on'); return; }
    a.classList.add('is-pill');
    if (instant || !pill.classList.contains('is-on')) {   // appearing: jump into place, then fade in (no slide from 0)
      pill.classList.add('no-anim');
      pill.style.setProperty('--x', `${a.offsetLeft}px`); pill.style.setProperty('--w', `${a.offsetWidth}px`);
      void pill.offsetWidth; pill.classList.remove('no-anim');
    } else {
      pill.style.setProperty('--x', `${a.offsetLeft}px`); pill.style.setProperty('--w', `${a.offsetWidth}px`);
    }
    pill.classList.add('is-on');
  };
  links.forEach((a) => {
    a.addEventListener('pointerenter', () => place(a));
    a.addEventListener('focus', () => place(a));
    a.addEventListener('blur', () => place(current));
  });
  wrap.addEventListener('pointerleave', () => place(current));
  addEventListener('nav:current', (e) => { current = e.detail; if (!wrap.matches(':hover')) place(current); });
  const refit = () => { if (shown) place(shown, true); };
  addEventListener('resize', refit, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
}

/* ---------------- Nav: the favicon turns with the scroll ----------------
   One full 360° turn per screen-height of scroll, eased so small scroll steps scrub it gently. When scrolling stops it
   finishes the turn it is in (forward when going down, back when going up) and comes to rest exactly upright. A big jump
   (e.g. straight to the bottom) never makes it spin for long: it catches up at most one turn. transform: rotate() only, and
   the animation loop stops as soon as it has settled, so an idle page costs nothing. */
export function initBrandSpin() {
  const mark = $('.nav__mark');
  if (!mark || prefersReducedMotion()) return;
  let cur = 0, target = 0, raf = 0, last = 0, idle = 0, lastY = scrollY, dir = 1;
  if (/[?&]debug\b/.test(location.search)) window.__spin = () => ({ cur: +cur.toFixed(2), target: +target.toFixed(2), running: !!raf });
  const turn = () => Math.max(400, innerHeight);
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (target - cur > 360) cur = target - 360; else if (cur - target > 360) cur = target + 360;
    cur += (target - cur) * (1 - Math.exp(-dt * 9));
    if (Math.abs(target - cur) < 0.05) { cur = target; raf = 0; } else raf = requestAnimationFrame(frame);
    mark.style.transform = cur % 360 === 0 ? '' : `rotate(${cur.toFixed(2)}deg)`;
  };
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  // rotation follows each scroll step (not the absolute position), so after it settles upright the next scroll carries on
  // from there instead of spinning back
  const settle = () => { target = (dir > 0 ? Math.ceil(target / 360 - 1e-6) : Math.floor(target / 360 + 1e-6)) * 360; wake(); };
  addEventListener('scroll', () => {
    const y = scrollY, dy = y - lastY; lastY = y;
    if (!dy) return;
    dir = dy > 0 ? 1 : -1;
    target += (dy / turn()) * 360; wake();
    clearTimeout(idle); idle = setTimeout(settle, 170);
  }, { passive: true });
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