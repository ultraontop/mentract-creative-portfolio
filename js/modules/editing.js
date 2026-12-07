/* 04 — Video Editing: a portrait-friendly player (js/modules/player.js) + the list of edits from EDITS in config.js.
   To add an edit, drop the file into "Video Editing/" and add one entry to EDITS — the list, count and player follow. */
import { EDITS } from '../config.js';
import { $, fmtTime } from './util.js';
import { createPlayer } from './player.js';

export function initEditing() {
  const list = $('#editList'), count = $('#editCount');
  if (!EDITS.length) { $('#editing').hidden = true; return null; }

  const player = createPlayer($('#editPlayer'));
  let cur = -1;

  count.textContent = String(EDITS.length).padStart(2, '0');
  list.innerHTML = EDITS.map((e, i) => `
    <li><button class="edit__item" type="button" data-i="${i}" aria-pressed="false" aria-label="Play ${e.title}">
      <span class="edit__thumb" style="--ar:${e.aspect || '16 / 9'}">${e.poster ? `<img src="${e.poster}" alt="" loading="lazy" decoding="async">` : ''}</span>
      <span class="edit__info">
        <span class="mono edit__n">${String(i + 1).padStart(2, '0')}</span>
        <b>${e.title}</b>
        <small class="mono">${e.meta || fmtTime(e.duration)}</small>
        ${e.note ? `<span class="edit__note">${e.note}</span>` : ''}
      </span>
      <span class="edit__go" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M8 5.6v12.8a1.1 1.1 0 0 0 1.68.93l10.05-6.4a1.1 1.1 0 0 0 0-1.86L9.68 4.67A1.1 1.1 0 0 0 8 5.6z"/></svg></span>
    </button></li>`).join('');

  function select(i, { play = false } = {}) {
    if (i === cur) { if (play) player.play(); return; }
    cur = i;
    [...list.querySelectorAll('.edit__item')].forEach((b, k) => { b.setAttribute('aria-pressed', k === i); b.classList.toggle('is-active', k === i); });
    player.load(EDITS[i], { autoplay: play });
  }

  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    select(+b.dataset.i, { play: true });
    if (matchMedia('(max-width: 900px)').matches) player.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  select(0);
  return player;
}
