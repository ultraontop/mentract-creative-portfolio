/* Small shared helpers */

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isCoarse = () => matchMedia('(pointer: coarse)').matches;

/* Software renderers (SwiftShader, llvmpipe, Microsoft Basic Render Driver …) draw WebGL on the CPU: one frame of the 24k-dot hero
   mark takes 300 ms – 1 s there and freezes the page (measured: 20 long tasks, ~29 s total blocking time in a PSI mobile run).
   Treat them like "no WebGL" so those visitors get the 2D fallbacks instead. `?forcewebgl` skips the check (testing only). */
const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;
let glOk;
export function webglAvailable() {
  if (/[?&]nowebgl\b/.test(location.search)) return false; // test hook for the 2D fallbacks
  if (glOk !== undefined) return glOk;                      // probed once (three modules ask)
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    glOk = !!(window.WebGLRenderingContext && gl);
    if (glOk && !/[?&]forcewebgl\b/.test(location.search)) {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
      if (SOFTWARE_GL.test(name)) glOk = false;
    }
    const lose = gl && gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();                           // free the probe context
  } catch { glOk = false; }
  return glOk;
}

/**
 * Pixel ratio for a WebGL canvas of w × h CSS px: capped (1.5 on touch screens, 2 elsewhere) and lowered further so the
 * canvas never renders more than `budget` device pixels — keeps 4K / high-DPR displays and phones smooth. Never below 1.
 */
export function pixelRatioFor(w, h, { max = isCoarse() ? 1.5 : 2, budget = 2.4e6 } = {}) {
  const dpr = Math.min(window.devicePixelRatio || 1, max);
  return Math.max(1, Math.min(dpr, Math.sqrt(budget / Math.max(1, w * h))));
}

/** Call fn(isVisible) whenever the element enters/leaves the viewport (with margin). */
export function watchVisible(el, fn, margin = '120px') {
  const io = new IntersectionObserver(([e]) => fn(e.isIntersecting), { rootMargin: margin });
  io.observe(el);
  return io;
}

/**
 * A render loop that only runs while `el` is on-screen and the tab is visible.
 * tick(dt, t) receives seconds.
 */
export function visibleLoop(el, tick, { margin = '80px' } = {}) {
  let raf = 0, last = 0, visible = false, t = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now; t += dt;
    tick(dt, t);
  };
  const start = () => { if (!raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  watchVisible(el, (v) => { visible = v; v ? start() : stop(); }, margin);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  return { start, stop, get running() { return !!raf; } };
}

/** Normalised pointer position (-1..1) within an element, plus drag deltas. */
export function trackPointer(el, { onMove, onDown, onUp, onDrag } = {}) {
  const s = { x: 0, y: 0, nx: 0, ny: 0, inside: false, down: false, dx: 0, dy: 0, vx: 0, vy: 0, id: null };
  let px = 0, py = 0, lt = 0;
  const upd = (e) => {
    const r = el.getBoundingClientRect();
    s.x = e.clientX - r.left; s.y = e.clientY - r.top;
    s.nx = (s.x / r.width) * 2 - 1; s.ny = -((s.y / r.height) * 2 - 1);
  };
  el.addEventListener('pointerenter', () => { s.inside = true; });
  el.addEventListener('pointerleave', () => { s.inside = false; });
  el.addEventListener('pointermove', (e) => {
    upd(e);
    s.inside = true;
    if (s.down) {
      s.dx = e.clientX - px; s.dy = e.clientY - py;
      const now = performance.now(); const dt = Math.max(1, now - lt);
      s.vx = s.dx / dt * 16; s.vy = s.dy / dt * 16; lt = now;
      px = e.clientX; py = e.clientY;
      onDrag && onDrag(s, e);
    }
    onMove && onMove(s, e);
  });
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    upd(e); s.down = true; s.id = e.pointerId; px = e.clientX; py = e.clientY; lt = performance.now(); s.vx = s.vy = 0;
    onDown && onDown(s, e);
  });
  const up = (e) => { if (!s.down) return; s.down = false; onUp && onUp(s, e); };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  return s;
}

/** Resize a canvas/renderer to its CSS box; returns {w,h}. */
export function observeSize(el, cb) {
  const ro = new ResizeObserver(() => {
    const r = el.getBoundingClientRect();
    cb(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height)));
  });
  ro.observe(el);
  return ro;
}

/** Run cb when the entrance (js/modules/intro.js) starts revealing the site — at once if there is no entrance or it already did.
 *  A fallback timer means nothing on the page can stay hidden if the entrance is interrupted. */
export function onIntroReveal(cb, fallback = 4500) {
  const html = document.documentElement;
  if (!html.classList.contains('has-intro') || html.dataset.introRevealed) { cb(); return; }
  let done = false;
  const go = () => { if (!done) { done = true; cb(); } };
  addEventListener('intro:reveal', go, { once: true });
  setTimeout(go, fallback);
}

export function fmtTime(s) {
  s = Math.max(0, s || 0);
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
