/* 02 — Manifesto: word-by-word scroll scrub */
import { clamp, $ } from './util.js';

export function initManifesto() {
  const title = $('[data-scrub]');
  const frame = $('#manifestoFrame');
  const text = title.textContent.trim();
  title.setAttribute('aria-label', text);
  title.innerHTML = text.split(/\s+/).map((w) => {
    const hot = /^(attention|rhythm)\.?$/i.test(w) ? ' hot' : '';
    return `<span class="w${hot}" aria-hidden="true">${w}</span>`;
  }).join(' ');
  const words = [...title.querySelectorAll('.w')];

  // one layout read per animation frame at most, and the DOM is only touched when the number of lit words changes
  let ticking = false, lastLit = -1;
  const update = () => {
    ticking = false;
    const r = frame.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) return;   // off-screen: nothing to do
    const p = clamp((innerHeight * 0.82 - r.top) / (r.height * 0.9 + innerHeight * 0.1), 0, 1);
    const lit = Math.min(words.length, Math.ceil(p * (words.length + 1)));
    if (lit === lastLit) return;
    lastLit = lit;
    words.forEach((w, i) => w.classList.toggle('lit', i < lit));
  };
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', req, { passive: true });
  update();
}