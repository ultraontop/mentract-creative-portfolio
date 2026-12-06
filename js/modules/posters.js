/* 05 — Poster wall (Design Graphics 1–9) with density zoom, hover tilt and lightbox */
import { POSTERS } from '../config.js';
import { $, prefersReducedMotion } from './util.js';
import { openLightbox } from './lightbox.js';

export function initPosterWall() {
  const grid = $('#posterGrid'), zoom = $('#posterZoom');
  grid.innerHTML = POSTERS.map((p, i) => `
    <button class="poster reveal" style="--d:${i % 5}" data-i="${i}" aria-label="Open ${p.title}">
      <span class="poster__n mono">${String(p.n).padStart(2, '0')}</span>
      <img src="${p.thumb}" alt="${p.title} — campaign poster" loading="lazy" decoding="async" width="640" height="800">
      <span class="poster__cap"><b>${p.title}</b><span class="mono">${p.tag}</span></span>
    </button>`).join('');

  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.poster'); if (!b) return;
    openLightbox(POSTERS.map((p) => ({ ...p, kind: 'image' })), +b.dataset.i);
  });

  zoom.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cols]'); if (!b) return;
    grid.style.setProperty('--cols', b.dataset.cols);
    grid.classList.toggle('is-index', b.dataset.cols === '9');
    [...zoom.children].forEach((c) => c.setAttribute('aria-pressed', c === b));
  });

  // subtle 3D tilt on hover (fine pointers only)
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !prefersReducedMotion()) {
    let el = null, r = null, px = 0, py = 0, raf = 0;
    const paint = () => {
      raf = 0; if (!el) return;
      const x = (px - r.left) / r.width - 0.5, y = (py - r.top) / r.height - 0.5;
      el.style.transform = `perspective(900px) rotateY(${x * 9}deg) rotateX(${-y * 9}deg) translateZ(18px)`;
    };
    grid.addEventListener('pointermove', (e) => {
      const p = e.target.closest('.poster'); if (!p) return;
      if (p !== el) { el = p; r = p.getBoundingClientRect(); }
      px = e.clientX; py = e.clientY;
      if (!raf) raf = requestAnimationFrame(paint);
    });
    grid.addEventListener('pointerout', (e) => {
      const p = e.target.closest('.poster');
      if (p && !p.contains(e.relatedTarget)) { p.style.transform = ''; if (p === el) el = null; }
    });
    addEventListener('scroll', () => { el = null; }, { passive: true });   // positions changed: re-measure on the next move
  }
}
