/* Global chrome: scrolling, nav state, progress, reveal-on-scroll, custom cursor */
import { clamp, lerp, damp, $, $$, prefersReducedMotion } from './util.js';

/* ---------------- Scrolling ----------------
   The browser's own scrolling is used everywhere: it runs off the main thread, so it stays smooth even while the 3D hero and
   badges are drawing (a JS wheel-scroller competes with them for every frame). Only in-page jumps (nav links) are animated,
   with the browser's built-in smooth scroll. */
export function initSmoothScroll() {
  const smooth = !prefersReducedMotion();
  return {
    scrollTo(y, { instant = false } = {}) {
      window.scrollTo({ top: Math.max(0, y), behavior: instant || !smooth ? 'auto' : 'smooth' });
    },
  };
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

/* ---------------- Custom cursor: a liquid-glass arrow ----------------
   The arrow's tip is the pointer: its position is written straight from the pointer event (no easing, so it never lags).
   Only the tilt is animated — it leans in 3D with the pointer's speed and settles flat again — and the rim's colours swing round
   with it, so the glass seems to catch the light. The loop runs only while it is moving. */
const LINKS = 'a, button, [role="button"], .row, .poster, .card, .chip, .edit__item, .acc__btn, .player__btn, .player__scrub, .lightbox__nav';
export function initCursor() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const c = $('#cursor'), arrow = $('#cursorArrow'), rim = $('#cgRim');
  if (!c || !arrow) return;
  document.body.classList.add('has-cursor');
  const calm = prefersReducedMotion();
  let px = -100, py = -100, vx = 0, vy = 0, rx = 0, ry = 0, rimA = 0, lastT = 0, on = false, raf = 0, last = 0, lastTarget = null;

  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    vx *= Math.exp(-dt * 9); vy *= Math.exp(-dt * 9);              // the speed fades once the pointer stops
    ry = damp(ry, clamp(vx * 0.025, -34, 34), 11, dt);              // lean toward the way it is going
    rx = damp(rx, clamp(-vy * 0.025, -34, 34), 11, dt);
    arrow.style.transform = `perspective(170px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    const a = ry * 2.4 + rx * 1.6;                                   // the rim's colours turn with the tilt
    if (rim && Math.abs(a - rimA) > 1) { rimA = a; rim.setAttribute('gradientTransform', `rotate(${a.toFixed(1)} 16 17)`); }
    if (Math.abs(vx) + Math.abs(vy) > 1 || Math.abs(rx) > 0.05 || Math.abs(ry) > 0.05) raf = requestAnimationFrame(frame);
    else { raf = 0; arrow.style.transform = ''; }
  };
  const wake = () => { if (!raf && !calm) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  addEventListener('pointermove', (e) => {
    const dt = Math.max(6, e.timeStamp - lastT) / 1000; lastT = e.timeStamp;
    if (!on) { on = true; c.classList.add('is-on'); px = e.clientX; py = e.clientY; vx = vy = 0; }
    vx = lerp(vx, (e.clientX - px) / dt, 0.4); vy = lerp(vy, (e.clientY - py) / dt, 0.4);
    px = e.clientX; py = e.clientY;
    c.style.transform = `translate3d(${px}px, ${py}px, 0)`;
    wake();
    if (e.target === lastTarget) return;              // the hover state only changes when the element under the pointer does
    lastTarget = e.target;
    const el = e.target.closest ? e.target : null;
    c.classList.toggle('is-text', !!(el && el.closest('input, textarea, select, [contenteditable="true"]')));
    c.classList.toggle('on-link', !!(el && el.closest(LINKS)));
  }, { passive: true });
  document.addEventListener('pointerleave', () => { on = false; c.classList.remove('is-on'); });
  document.addEventListener('pointerdown', () => c.classList.add('is-down'));
  addEventListener('pointerup', () => c.classList.remove('is-down'));
  addEventListener('pointercancel', () => c.classList.remove('is-down'));
}