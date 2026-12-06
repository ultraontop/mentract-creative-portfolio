/* 04 — Featured reel player + frame breakdown cards */
import { VIDEOS } from '../config.js';
import { $, clamp, fmtTime, watchVisible } from './util.js';

/* SF-Symbols-style glyphs for the control bar (currentColor, 24-unit grid) */
const S = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
const STROKE = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
const ICON = {
  play: S('<path fill="currentColor" d="M8 5.6v12.8a1.1 1.1 0 0 0 1.68.93l10.05-6.4a1.1 1.1 0 0 0 0-1.86L9.68 4.67A1.1 1.1 0 0 0 8 5.6z"/>'),
  pause: S('<rect fill="currentColor" x="6.2" y="5" width="4.2" height="14" rx="1.3"/><rect fill="currentColor" x="13.6" y="5" width="4.2" height="14" rx="1.3"/>'),
  soundOn: S(`<path fill="currentColor" d="M4.2 9.3h3.1l4.4-3.7a.8.8 0 0 1 1.3.62v11.56a.8.8 0 0 1-1.3.62L7.3 14.7H4.2a1 1 0 0 1-1-1V10.3a1 1 0 0 1 1-1z"/><path ${STROKE} d="M16 9.2a4 4 0 0 1 0 5.6M18.6 6.7a7.6 7.6 0 0 1 0 10.6"/>`),
  soundOff: S(`<path fill="currentColor" d="M4.2 9.3h3.1l4.4-3.7a.8.8 0 0 1 1.3.62v11.56a.8.8 0 0 1-1.3.62L7.3 14.7H4.2a1 1 0 0 1-1-1V10.3a1 1 0 0 1 1-1z"/><path ${STROKE} d="M16.2 9.6l4.8 4.8M21 9.6l-4.8 4.8"/>`),
  full: S(`<path ${STROKE} d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3"/>`),
  exitFull: S(`<path ${STROKE} d="M9 4v3a2 2 0 0 1-2 2H4M15 4v3a2 2 0 0 0 2 2h3M20 15h-3a2 2 0 0 0-2 2v3M4 15h3a2 2 0 0 1 2 2v3"/>`),
};
export function initReel() {
  const player = $('#player'), video = $('#reelVideo');
  const tabs = $('#reelTabs'), cards = $('#reelCards');
  const big = $('#playerBig'), pPlay = $('#pPlay'), pMute = $('#pMute'), pFull = $('#pFull');
  const scrub = $('#pScrub'), fill = $('#pFill'), knob = $('#pKnob'), buf = $('#pBuf'), marks = $('#pMarks');
  const dur = $('#playerDur'), state = $('#playerState');

  let cur = -1, userPaused = false, dragging = false;

  // sound is ON by default; the mute button stays a free toggle
  video.muted = false; video.volume = 1;
  const syncMute = () => {
    pMute.innerHTML = video.muted ? ICON.soundOff : ICON.soundOn;
    pMute.setAttribute('aria-label', video.muted ? 'Turn sound on' : 'Mute');
    pMute.setAttribute('aria-pressed', String(video.muted));
  };
  const syncPlay = () => {
    const playing = !video.paused && !video.ended;
    pPlay.innerHTML = playing ? ICON.pause : ICON.play;
    pPlay.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  };
  const syncFull = () => {
    const on = document.fullscreenElement === player;
    pFull.innerHTML = on ? ICON.exitFull : ICON.full;
    pFull.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
  };
  syncMute(); syncPlay(); syncFull();
  // play with sound; only if the browser blocks audible playback (no user gesture) fall back to muted, and show it
  const play = async () => {
    try { await video.play(); }
    catch (err) {
      if (err && err.name === 'NotAllowedError' && !video.muted) { video.muted = true; syncMute(); try { await video.play(); } catch { /* still blocked */ } }
    }
  };
  tabs.innerHTML = VIDEOS.map((v, i) => `<button class="chip" role="tab" data-i="${i}" aria-selected="false"><span>${String(i + 1).padStart(2, '0')}</span> ${v.title} <small class="mono">${fmtTime(v.duration)}</small></button>`).join('');

  function select(i, { play: autoplay = false, at = 0 } = {}) {
    if (i === cur) { if (autoplay) { video.currentTime = at; play(); } return; }
    cur = i;
    const v = VIDEOS[i];
    [...tabs.children].forEach((b, k) => { b.setAttribute('aria-pressed', k === i); b.setAttribute('aria-selected', k === i); b.classList.toggle('is-active', k === i); });
    player.classList.remove('is-started', 'is-playing');
    video.pause();
    video.poster = v.poster;
    video.src = v.src;
    video.preload = 'metadata';
    video.load();
    big.querySelector('small').textContent = v.title;
    dur.textContent = fmtTime(v.duration);
    fill.style.width = '0'; knob.style.left = '0';
    marks.innerHTML = v.frames.map((f) => `<i style="left:${(f.t / v.duration) * 100}%"></i>`).join('');
    cards.innerHTML = v.frames.map((f, k) => `
      <button class="card" data-t="${f.t}" aria-label="Jump to ${f.label} at ${fmtTime(f.t)}">
        <div class="card__img"><img src="${f.img}" alt="" loading="lazy" decoding="async" width="320" height="180"><span class="card__time mono">${fmtTime(f.t)}</span></div>
        <div class="card__top mono"><span class="n">${String(k + 1).padStart(2, '0')}</span></div>
        <h4>${f.label}</h4><p>${f.note}</p>
      </button>`).join('');
    if (autoplay) { video.addEventListener('loadedmetadata', () => { video.currentTime = at; play(); }, { once: true }); }
  }

  tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) select(+b.dataset.i, { play: false }); });
  cards.addEventListener('click', (e) => {
    const c = e.target.closest('.card'); if (!c) return;
    userPaused = false;
    video.currentTime = +c.dataset.t; play();
    player.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  const toggle = () => { if (video.paused) { userPaused = false; play(); } else { userPaused = true; video.pause(); } };
  big.addEventListener('click', toggle);
  pPlay.addEventListener('click', toggle);
  video.addEventListener('click', toggle);
  pMute.addEventListener('click', () => { video.muted = !video.muted; syncMute(); });
  video.addEventListener('volumechange', syncMute);
  pFull.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (player.requestFullscreen) player.requestFullscreen().catch(() => {});
    else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();   // iPhone Safari: only the video element can go full screen
  });
  document.addEventListener('fullscreenchange', syncFull);

  video.addEventListener('play', () => { player.classList.add('is-started', 'is-playing'); syncPlay(); state.textContent = 'Playing'; });
  video.addEventListener('pause', () => { player.classList.remove('is-playing'); syncPlay(); state.textContent = 'Paused'; });
  video.addEventListener('ended', () => { player.classList.remove('is-playing', 'is-started'); syncPlay(); state.textContent = 'Ended'; });
  video.addEventListener('progress', () => {
    if (video.buffered.length && video.duration) buf.style.width = `${(video.buffered.end(video.buffered.length - 1) / video.duration) * 100}%`;
  });

  const paint = () => {
    const d = video.duration || VIDEOS[cur].duration, t = video.currentTime;
    const pct = clamp(t / d, 0, 1) * 100;
    fill.style.width = `${pct}%`; knob.style.left = `${pct}%`;
    scrub.setAttribute('aria-valuenow', Math.round(pct));
    const frames = VIDEOS[cur].frames; let a = -1;
    frames.forEach((f, i) => { if (t >= f.t - 0.05) a = i; });
    [...cards.children].forEach((c, i) => c.classList.toggle('is-active', i === a));
  };
  let raf = 0;
  const tick = () => { paint(); raf = requestAnimationFrame(tick); };
  video.addEventListener('play', () => { cancelAnimationFrame(raf); tick(); });
  video.addEventListener('pause', () => { cancelAnimationFrame(raf); paint(); });
  video.addEventListener('seeked', paint);

  const seekTo = (e) => {
    const r = scrub.getBoundingClientRect();
    const d = video.duration || VIDEOS[cur].duration;
    video.currentTime = clamp((e.clientX - r.left) / r.width, 0, 1) * d; paint();
  };
  scrub.addEventListener('pointerdown', (e) => { dragging = true; scrub.setPointerCapture(e.pointerId); seekTo(e); });
  scrub.addEventListener('pointermove', (e) => { if (dragging) seekTo(e); });
  scrub.addEventListener('pointerup', () => { dragging = false; });
  scrub.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') video.currentTime += 5; else if (e.key === 'ArrowLeft') video.currentTime -= 5;
    else if (e.key === ' ') { e.preventDefault(); toggle(); } else return;
    e.preventDefault();
  });

  // pause when scrolled away or when the tab is hidden, so no video keeps decoding in the background
  watchVisible(player, (v) => { if (!v && !video.paused) { video.pause(); } }, '-10% 0px');
  document.addEventListener('visibilitychange', () => { if (document.hidden && !video.paused) video.pause(); });

  select(0);
  return {
    replay() { userPaused = false; select(0, { play: true, at: 0 }); },
  };
}


