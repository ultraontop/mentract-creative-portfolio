/* 12 — Contact & direct connect.
   The three contact rows (WhatsApp / Instagram / Facebook) are plain links in index.html so they work without JS.
   The brief form builds a short message; it can be copied, or sent by WhatsApp, Instagram or email (SITE.email). */
import { SITE } from '../config.js';
import { $ } from './util.js';

export function initContact(reel) {
  const dm = `https://ig.me/m/${SITE.instagram}`;
  $('#dmBtn').href = dm;
  $('#year').textContent = new Date().getFullYear();

  const form = $('#contactForm'), res = $('#formResult'), txt = $('#briefText'), err = $('#formErr');
  const mailBtn = $('#sendMail'), mailHelp = $('#mailHelp'), gmail = $('#mailGmail'), copyMail = $('#copyMail');
  let subject = 'Project brief';

  // mailto wants CRLF line breaks; every part is URI-encoded so names / symbols in the brief survive
  const mailto = (to, sub, body) => `mailto:${to}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`;
  const gmailCompose = (to, sub, body) => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    const name = (d.name || '').trim(), project = (d.project || '').trim(), email = (d.email || '').trim();
    err.hidden = true;
    if (!name || !project) { err.textContent = 'Add your name and a line about the project.'; err.hidden = false; return; }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'That email looks off — check it or leave it blank.'; err.hidden = false; return; }
    txt.value = `Hi Mentract Creatives — I'm ${name}.\nProject: ${project}.${email ? `\nReach me at ${email}.` : ''}\nLet's build something unforgettable.`;
    subject = `Project brief — ${name}`;
    res.hidden = false; mailHelp.hidden = true;
    $('#sendDm').href = dm;
    $('#sendWa').href = `${SITE.whatsappUrl}?text=${encodeURIComponent(txt.value)}`;
    mailBtn.href = mailto(SITE.email, subject, txt.value);
    gmail.href = gmailCompose(SITE.email, subject, txt.value);
  });

  $('#copyBrief').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(txt.value); e.target.textContent = 'Copied ✓'; }
    catch { txt.select(); e.target.textContent = 'Press Ctrl+C'; }
    setTimeout(() => (e.target.textContent = 'Copy brief'), 1800);
  });

  // SEND EMAIL: the mailto link opens the visitor's mail app. If nothing takes focus away from the page shortly after
  // (no mail app is set up), offer Gmail in the browser or a one-tap copy of the address instead.
  mailBtn.addEventListener('click', () => {
    let left = false;
    const away = () => { left = true; };
    addEventListener('blur', away, { once: true });
    document.addEventListener('visibilitychange', away, { once: true });
    setTimeout(() => {
      removeEventListener('blur', away);
      document.removeEventListener('visibilitychange', away);
      if (!left && document.hasFocus()) mailHelp.hidden = false;
    }, 1600);
  });
  copyMail.addEventListener('click', async () => {
    const label = copyMail.textContent;
    try { await navigator.clipboard.writeText(SITE.email); copyMail.textContent = 'address copied ✓'; }
    catch { copyMail.textContent = SITE.email; }
    setTimeout(() => (copyMail.textContent = label), 2200);
  });

  $('#replayMotion').addEventListener('click', () => {
    const el = $('#motion');   // 06 Motion Graphics
    window.__scroller?.scrollTo(el.getBoundingClientRect().top + scrollY);
    setTimeout(() => reel && reel.replay(), 900);
  });
}
