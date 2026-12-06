/* 02 — Manifesto: word-by-word scroll scrub + timecode */
import { clamp, $ } from './util.js';

export function initManifesto() {
  const title = $('[data-scrub]');
  const tc = $('#manifestoTc');
  const frame = $('#manifestoFrame');
  const text = title.textContent.trim();
  title.setAttribute('aria-label', text);
  title.innerHTML = text.split(/\s+/).map((w) => {
    const hot = /^(attention|rhythm)\.?$/i.test(w) ? ' hot' : '';
    return `<span class="w${hot}" aria-hidden="true">${w}</span>`;
  }).join(' ');
  const words = [...title.querySelectorAll('.w')];

  let ticking = false;
  const update = () => {
    ticking = false;
    const r = frame.getBoundingClientRect();
    const vh = innerHeight;
    const p = clamp((vh * 0.82 - r.top) / (r.height * 0.9 + vh * 0.1), 0, 1);
    const lit = p * (words.length + 1);
    words.forEach((w, i) => w.classList.toggle('lit', i < lit));
    const frames = Math.round(p * 24 * 12);
    const s = Math.floor(frames / 24), f = frames % 24;
    tc.textContent = `TC 00:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
  };
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', req);
  update();
}
