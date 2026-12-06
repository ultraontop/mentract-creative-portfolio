/* Shared lightbox for images, logos and video */
import { $ } from './util.js';

let list = [], idx = 0, lastFocus = null;
const box = $('#lightbox'), fig = $('#lbFig'), cap = $('#lbCap');

function render() {
  const it = list[idx];
  if (!it) return;
  fig.innerHTML = '';
  let el;
  if (it.kind === 'video') {
    el = document.createElement('video');
    el.src = it.src; el.poster = it.thumb; el.controls = true; el.autoplay = true; el.playsInline = true;
  } else {
    el = document.createElement('img');
    el.src = it.src; el.alt = it.title;
    if (it.kind === 'logo') el.classList.add(it.sheet ? 'is-sheet' : 'is-logo');
    if (it.light) el.style.background = '#F4E0C1';
    if (it.sheet) el.style.background = '#EBE6DB';
  }
  fig.appendChild(el);
  cap.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')} — ${it.title}`;
}

export function openLightbox(items, i = 0) {
  list = items; idx = i; lastFocus = document.activeElement;
  render();
  box.hidden = false;
  document.body.classList.add('is-locked');
  requestAnimationFrame(() => box.classList.add('is-open'));
  $('#lbClose').focus();
}
export function closeLightbox() {
  box.classList.remove('is-open');
  document.body.classList.remove('is-locked');
  setTimeout(() => { box.hidden = true; fig.innerHTML = ''; }, 300);
  lastFocus && lastFocus.focus && lastFocus.focus();
}
const step = (d) => { idx = (idx + d + list.length) % list.length; render(); };

export function initLightbox() {
  $('#lbClose').addEventListener('click', closeLightbox);
  $('#lbPrev').addEventListener('click', () => step(-1));
  $('#lbNext').addEventListener('click', () => step(1));
  box.addEventListener('click', (e) => { if (e.target === box || e.target === fig) closeLightbox(); });
  addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
  });
}


