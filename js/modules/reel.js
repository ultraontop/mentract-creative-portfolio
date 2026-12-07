/* 05 — Motion Graphics: player (js/modules/player.js) + one tab per piece (VIDEOS in config.js) + frame breakdown cards */
import { VIDEOS } from '../config.js';
import { $, fmtTime } from './util.js';
import { createPlayer } from './player.js';

export function initReel() {
  const tabs = $('#reelTabs'), cards = $('#reelCards');
  let cur = -1;

  const player = createPlayer($('#player'), {
    onTime(t) {
      const frames = VIDEOS[cur].frames; let a = -1;
      frames.forEach((f, i) => { if (t >= f.t - 0.05) a = i; });
      [...cards.children].forEach((c, i) => c.classList.toggle('is-active', i === a));
    },
  });

  tabs.innerHTML = VIDEOS.map((v, i) => `<button class="chip" role="tab" data-i="${i}" aria-selected="false"><span>${String(i + 1).padStart(2, '0')}</span> ${v.title} <small class="mono">${fmtTime(v.duration)}</small></button>`).join('');

  function select(i, opts = {}) {
    if (i === cur) { if (opts.play) player.seek(opts.at || 0); return; }
    cur = i;
    const v = VIDEOS[i];
    [...tabs.children].forEach((b, k) => { b.setAttribute('aria-pressed', k === i); b.setAttribute('aria-selected', k === i); b.classList.toggle('is-active', k === i); });
    player.load(v, { autoplay: !!opts.play, at: opts.at || 0 });
    cards.innerHTML = v.frames.map((f, k) => `
      <button class="card" data-t="${f.t}" aria-label="Jump to ${f.label} at ${fmtTime(f.t)}">
        <div class="card__img"><img src="${f.img}" alt="" loading="lazy" decoding="async" width="320" height="180"><span class="card__time mono">${fmtTime(f.t)}</span></div>
        <div class="card__top mono"><span class="n">${String(k + 1).padStart(2, '0')}</span></div>
        <h4>${f.label}</h4><p>${f.note}</p>
      </button>`).join('');
  }

  tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) select(+b.dataset.i); });
  cards.addEventListener('click', (e) => {
    const c = e.target.closest('.card'); if (!c) return;
    player.seek(+c.dataset.t);
    player.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  select(0);
  return {
    replay() { select(0, { play: true, at: 0 }); },
  };
}
