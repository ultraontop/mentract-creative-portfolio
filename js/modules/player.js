/* Shared video player — used by 04 Video Editing (editing.js) and 05 Motion Graphics (reel.js).
   Tap / click anywhere on the picture = play / pause. While playing, the control bar slides out of view after ~1.8s
   (`is-idle`) and returns on pause, mouse movement, keyboard focus or scrubbing — see the "Auto-hiding control bar" block.
   Markup: a `.player` element whose parts carry data-p="video|big|label|play|mute|full|scrub|buf|fill|knob|marks|dur|state".
   `big` (the centre play overlay) and `label` are optional: the Video Editing player has neither, so its frame stays clean.
   Sound is ON by default (falls back to muted only if the browser blocks audible playback); controls are SVG icon buttons;
   a player pauses when scrolled away / tab hidden, and starting one player pauses every other one on the page. */
import { clamp, fmtTime, watchVisible } from './util.js';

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

const videos = new Set();   // every player's <video>: one plays at a time

/** "9 / 16" → 0.5625 (width ÷ height), for sizing portrait players by height */
const ratio = (ar) => { const [w, h] = String(ar).split('/').map(Number); return w && h ? w / h : 16 / 9; };

export function createPlayer(root, { onTime } = {}) {
  const q = (k) => root.querySelector(`[data-p="${k}"]`);
  const video = q('video'), big = q('big'), label = q('label');
  const pPlay = q('play'), pMute = q('mute'), pFull = q('full');
  const scrub = q('scrub'), fill = q('fill'), knob = q('knob'), buf = q('buf'), marks = q('marks');
  const dur = q('dur'), state = q('state');
  videos.add(video);

  let item = null, dragging = false, warmed = false, near = false;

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
    const on = document.fullscreenElement === root;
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
  const toggle = () => { if (video.paused) play(); else video.pause(); };

  /* Auto-hiding control bar: while playing it slides down out of the frame after a short idle (so it never covers the
     bottom of the picture, notably on phones); it comes straight back when the video pauses / ends, on a tap that pauses,
     on mouse movement, keyboard focus or while the scrubber is being dragged. `is-idle` is the only state (CSS does the slide). */
  const bar = root.querySelector('.player__bar');
  const IDLE_MS = 1800;
  let idleT = 0;
  const showBar = () => { clearTimeout(idleT); root.classList.remove('is-idle'); };
  const armIdle = () => {
    clearTimeout(idleT);
    if (video.paused || video.ended || dragging) return;
    idleT = setTimeout(() => {
      const busy = bar && (bar.matches(':hover') || bar.querySelector(':focus-visible'));
      if (video.paused || dragging || busy) return armIdle();
      root.classList.add('is-idle');
    }, IDLE_MS);
  };
  const wake = () => { showBar(); armIdle(); };

  function load(it, { autoplay = false, at = 0 } = {}) {
    item = it;
    showBar();
    root.classList.remove('is-started', 'is-playing');
    video.pause();
    if (it.poster) video.poster = it.poster; else video.removeAttribute('poster');
    video.src = it.poster ? it.src : `${it.src}#t=0.1`;     // no poster: show an early frame instead of black
    // nothing is fetched until the player is near the viewport (warm) or played: in a PSI mobile run the whole 3.2 MB reel MP4 was
    // downloaded on first load although the section is far below the fold. Autoplay needs the metadata at once.
    video.preload = autoplay || near || !it.poster ? 'metadata' : 'none';
    warmed = video.preload !== 'none';
    // setting `src` already starts the load algorithm and honours preload="none"; an explicit load() would ignore it (Chrome) and fetch anyway
    if (warmed) video.load();
    syncPlay(); if (state) state.textContent = 'Paused';      // a new source starts paused (loading one fires no 'pause' event)
    const ar = it.aspect || '16 / 9';
    root.style.setProperty('--ar', ar);
    root.style.setProperty('--arw', ratio(ar).toFixed(4));
    root.classList.toggle('is-portrait', ratio(ar) < 1);
    if (label) label.textContent = it.title;
    dur.textContent = fmtTime(it.duration);
    buf.style.width = '0'; fill.style.width = '0'; knob.style.left = '0';
    const frames = it.frames || [];
    marks.innerHTML = frames.map((f) => `<i style="left:${(f.t / it.duration) * 100}%"></i>`).join('');
    if (autoplay) video.addEventListener('loadedmetadata', () => { video.currentTime = at; play(); }, { once: true });
  }

  if (big) big.addEventListener('click', toggle);
  pPlay.addEventListener('click', toggle);
  video.addEventListener('click', toggle);
  pMute.addEventListener('click', () => { video.muted = !video.muted; syncMute(); });
  video.addEventListener('volumechange', syncMute);
  pFull.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
    else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();   // iPhone Safari: only the video element can go full screen
  });
  document.addEventListener('fullscreenchange', syncFull);

  video.addEventListener('play', () => {
    videos.forEach((v) => { if (v !== video && !v.paused) v.pause(); });
    root.classList.add('is-started', 'is-playing'); syncPlay(); if (state) state.textContent = 'Playing';
    armIdle();
  });
  video.addEventListener('pause', () => { root.classList.remove('is-playing'); syncPlay(); if (state) state.textContent = 'Paused'; showBar(); });
  video.addEventListener('emptied', () => { root.classList.remove('is-playing'); syncPlay(); cancelAnimationFrame(raf); showBar(); });
  video.addEventListener('ended', () => { root.classList.remove('is-playing', 'is-started'); syncPlay(); if (state) state.textContent = 'Ended'; showBar(); });

  // keep the bar up while the viewer is using it: mouse movement, keyboard focus, any press on a control
  root.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') wake(); });
  root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') armIdle(); });
  root.addEventListener('keydown', wake);
  bar.addEventListener('focusin', wake);
  bar.addEventListener('click', armIdle);
  video.addEventListener('progress', () => {
    if (video.buffered.length && video.duration) buf.style.width = `${(video.buffered.end(video.buffered.length - 1) / video.duration) * 100}%`;
  });

  const paint = () => {
    const d = video.duration || (item && item.duration) || 1, t = video.currentTime;
    const pct = clamp(t / d, 0, 1) * 100;
    fill.style.width = `${pct}%`; knob.style.left = `${pct}%`;
    scrub.setAttribute('aria-valuenow', Math.round(pct));
    onTime && onTime(t);
  };
  let raf = 0;
  const tick = () => { paint(); raf = requestAnimationFrame(tick); };
  video.addEventListener('play', () => { cancelAnimationFrame(raf); tick(); });
  video.addEventListener('pause', () => { cancelAnimationFrame(raf); paint(); });
  video.addEventListener('seeked', paint);

  const seekTo = (e) => {
    const r = scrub.getBoundingClientRect();
    const d = video.duration || (item && item.duration) || 0;
    video.currentTime = clamp((e.clientX - r.left) / r.width, 0, 1) * d; paint();
  };
  scrub.addEventListener('pointerdown', (e) => { dragging = true; scrub.setPointerCapture(e.pointerId); seekTo(e); });
  scrub.addEventListener('pointermove', (e) => { if (dragging) seekTo(e); });
  scrub.addEventListener('pointerup', () => { dragging = false; armIdle(); });
  scrub.addEventListener('pointercancel', () => { dragging = false; armIdle(); });
  scrub.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') video.currentTime += 5; else if (e.key === 'ArrowLeft') video.currentTime -= 5;
    else if (e.key === ' ') { e.preventDefault(); toggle(); } else return;
    e.preventDefault();
  });

  // fetch the first bytes (metadata only, ~35 KB: the MP4s are +faststart) once the player is about a screen away or is touched
  const warm = () => {
    if (warmed || !item) return;
    warmed = true;
    if (!video.paused || video.readyState > 0) return;     // already playing / loading (e.g. a frame card was clicked): never restart it
    video.preload = 'metadata'; video.load();
  };
  watchVisible(root, (v) => { near = v; if (v) warm(); }, '900px 0px');
  root.addEventListener('pointerenter', warm, { once: true });
  root.addEventListener('focusin', warm, { once: true });

  // pause when scrolled away or when the tab is hidden, so no video keeps decoding in the background
  watchVisible(root, (v) => { if (!v && !video.paused) video.pause(); }, '-10% 0px');
  document.addEventListener('visibilitychange', () => { if (document.hidden && !video.paused) video.pause(); });

  return {
    load, play, toggle, video, el: root,
    seek(t) { video.currentTime = t; play(); },
  };
}
