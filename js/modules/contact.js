/* 12 — Contact & direct connect.
   The three contact rows (WhatsApp / Instagram / Facebook) are plain links in index.html so they work without JS. */
import { SITE } from '../config.js';
import { $ } from './util.js';

export function initContact(reel) {
  const dm = `https://ig.me/m/${SITE.instagram}`;
  $('#dmBtn').href = dm;
  $('#year').textContent = new Date().getFullYear();

  const form = $('#contactForm'), res = $('#formResult'), txt = $('#briefText'), err = $('#formErr');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    const name = (d.name || '').trim(), project = (d.project || '').trim(), email = (d.email || '').trim();
    err.hidden = true;
    if (!name || !project) { err.textContent = 'Add your name and a line about the project.'; err.hidden = false; return; }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'That email looks off — check it or leave it blank.'; err.hidden = false; return; }
    txt.value = `Hi Mentract Creatives — I'm ${name}.\nProject: ${project}.${email ? `\nReach me at ${email}.` : ''}\nLet's build something unforgettable.`;
    res.hidden = false;
    $('#sendDm').href = dm;
    $('#sendWa').href = `${SITE.whatsappUrl}?text=${encodeURIComponent(txt.value)}`;
  });
  $('#copyBrief').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(txt.value); e.target.textContent = 'Copied ✓'; }
    catch { txt.select(); e.target.textContent = 'Press Ctrl+C'; }
    setTimeout(() => (e.target.textContent = 'Copy brief'), 1800);
  });

  $('#replayReel').addEventListener('click', () => {
    const el = $('#reel');
    window.__scroller?.scrollTo(el.getBoundingClientRect().top + scrollY);
    setTimeout(() => reel && reel.replay(), 900);
  });
}
