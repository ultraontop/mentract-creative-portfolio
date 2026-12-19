/* 06 — M-ORBIT showcase.
   Desktop (min-width 1024px, fine pointer, hardware WebGL): the ONE corner mascot (#mascot) is moved into #moDockSlot when the
   section comes into view and moved back when it leaves, with a FLIP transform between the two places — same element, same canvas,
   same WebGL context. The pills force a mood; the chips show the mascot's live state.

   AUTO-CYCLE (desktop, motion allowed): entering the section starts on Normal. The ring around M-ORBIT fills over RING_MS, then
   the next mood is picked: Normal → Happy → Shy → Angry → Normal. A pill click restarts the ring on that mood. It pauses while
   the tab is hidden, while a pill has keyboard focus and while the mascot is being grabbed; leaving the section resets it.

   DEMO CURSOR: on an automatic Happy, a labelled stand-in cursor circles M-ORBIT to show the tracking. The first real pointer
   movement removes it, and it does not come back until the section is entered again.

   Anywhere else: a still image, swapped by the pills (no cycling). Reduced motion: instant docking, no cycle, no demo.
   Talks to js/modules/mascot.js only through the element: data-docked / data-force / data-demo in, `morbit:*` events out. */
import { $, $$, watchVisible, webglAvailable, prefersReducedMotion } from './util.js';
import { createSound } from './sound.js';

const DESKTOP = '(min-width: 1024px) and (pointer: fine)';
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const RING_MS = 3500;                                   // how long each mood is held while cycling
const GRAB_REST_MS = 4000;                              // after the visitor lets go of the mascot, cycling resumes this much later
const ORDER = ['normal', 'happy', 'cute', 'angry'];     // 'cute' is the mascot's name for Shy
const STEPS = {
  normal: ['01', 'Mood · Normal', 'Calm', 'by default.', 'Slanted eyes, a blink now and then, one slow turn of the blades.'],
  happy:  ['02', 'Mood · Happy', 'Happy', 'when you move.', 'Move the mouse and it follows you with ^ ^ eyes and a small smile.'],
  cute:   ['03', 'Mood · Shy', 'Shy', 'up close.', 'Come close or tap it: round eyes, a soft blush, then it looks away.'],
  angry:  ['04', 'Mood · Angry', 'Angry', 'when bothered.', 'Fling it round: red eyes, a frown, a furious whirr of the blades.'],
};
const EYES = { normal: 'Slanted · blinking', happy: '^ ^ · tracking you', cute: 'Round · blushing', angry: 'Sharp · red' };
const STILL_RPM = { normal: 0, happy: 13, cute: 1, angry: 50 };
const CUE = { normal: 'normal', happy: 'happy', cute: 'shy', angry: 'angry' };   // mood → sound cue
const STILL = { normal: 'normal', happy: 'happy', cute: 'shy', angry: 'angry' };

export function initOrbit() {
  const section = $('#orbit'), slot = $('#moDockSlot'), box = $('#mascot');
  if (!section || !slot || !box) return;
  const pills = $$('.orbit__pill', section);
  const stepN = $('#moStepN'), stepT = $('#moStepT'), t1 = $('#moT1'), t2 = $('#moT2'), desc = $('#moDesc'), copy = $('#moCopy');
  const eyes = $('#moEyes'), rpm = $('#moRpm'), still = $('#moStill'), wave = $('#moWave');
  const stage = $('.orbit__stage', section), arc = $('.orbit__arc', section), demo = $('#moDemo');
  wave.innerHTML = Array.from({ length: 40 }, (_, i) =>
    `<i style="--i:${i};--h:${(0.25 + 0.75 * Math.abs(Math.sin(i * 0.62) * Math.cos(i * 0.23))).toFixed(2)}"></i>`).join('');

  const home = document.createComment('mascot home');   // where the corner mascot lives in the page
  box.before(home);
  const mq = matchMedia(DESKTOP);
  const sound = createSound();
  const soundBtn = $('#moSound');
  let docked = false, inSlot = false, selected = 'normal', lastRpm = 0;
  let calmSince = -1e9, lastMood = 'normal';

  const isLive = () => mq.matches && webglAvailable() && !box.hidden;
  const canCycle = () => docked && isLive() && !prefersReducedMotion();   // desktop-only dock guard + reduced motion

  /* ---------------- copy + telemetry ---------------- */
  function showStep(mood) {
    const [n, label, a, b, text] = STEPS[mood];
    if (stepN.textContent === n) return;
    stepN.textContent = n; stepT.textContent = label; t1.textContent = a; t2.textContent = b; desc.textContent = text;
    // a transform-only settle: no opacity change, so switching moods never flashes
    if (!prefersReducedMotion()) [t1, t2, desc].forEach((el, i) => el.animate(
      [{ transform: 'translateY(10px)' }, { transform: 'none' }], { duration: 450, delay: i * 40, easing: EASE, fill: 'backwards' }));
  }
  function showMood(mood, speed) {
    if (mood !== lastMood) { if (lastMood === 'angry') calmSince = performance.now(); lastMood = mood; }
    section.dataset.mood = mood;                         // drives the accent: blue for every mood, red for Angry only
    const text = mood === 'normal' && performance.now() - calmSince < 1500 ? 'Slanted · calm' : EYES[mood];
    if (eyes.textContent !== text) eyes.textContent = text;
    lastRpm = speed;
    const r = `${speed} rpm`;
    if (rpm.textContent !== r) rpm.textContent = r;
  }

  /* ---------------- sound (js/modules/sound.js): off until switched on here ---------------- */
  const syncSound = () => { soundBtn.textContent = sound.on ? 'Sound on' : 'Sound off'; soundBtn.setAttribute('aria-pressed', String(sound.on)); };
  soundBtn.addEventListener('click', () => { sound.setOn(!sound.on); syncSound(); if (sound.on) sound.play('normal'); });
  syncSound();

  /* ---------------- moods ---------------- */
  let loops = 0;                                         // full trips round the cycle since the section was entered
  function select(mood, { auto = false, cue = true } = {}) {
    // the cycle is heard on its first trip only, so it never chimes every few seconds forever; a click is always heard
    if (cue && (!auto || loops === 0)) sound.play(CUE[mood], { auto });
    selected = mood;
    pills.forEach((p) => p.setAttribute('aria-pressed', String(p.dataset.mood === mood)));
    copy.setAttribute('aria-live', auto ? 'off' : 'polite');   // screen readers hear picked moods, not the carousel
    showStep(mood);
    if (isLive()) {
      if (docked) box.dataset.force = mood; else delete box.dataset.force;
      showMood(mood, lastRpm);
    } else {
      delete box.dataset.force;
      still.src = `_derived/mascot/morbit-${STILL[mood]}.webp`;
      showMood(mood, STILL_RPM[mood]);
    }
  }

  /* ---------------- AUTO-CYCLE: the progress ring ---------------- */
  let ring = null, grabT = 0;
  const holds = new Set();                               // reasons the ring is paused: 'hidden', 'focus', 'grab'
  function stopRing() { if (ring) { ring.onfinish = null; ring.cancel(); ring = null; } }
  function startRing() {                                 // fill from empty, then move on
    stopRing();
    if (!canCycle()) return;                             // the ring then just shows full (CSS)
    ring = arc.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: RING_MS, easing: 'linear', fill: 'forwards' });
    ring.onfinish = advance;
    if (holds.size) ring.pause();
  }
  function advance() {
    const next = ORDER[(ORDER.indexOf(selected) + 1) % ORDER.length];
    stopDemo();
    select(next, { auto: true });
    if (next === ORDER[0]) loops += 1;                   // counted after the pick: the first return to Normal is still heard
    startRing();
    if (next === 'happy') startDemo();
  }
  const hold = (why) => { holds.add(why); if (ring) ring.pause(); if (why !== 'focus') stopDemo(); };
  const unhold = (why) => { holds.delete(why); if (!holds.size && ring && ring.playState === 'paused') ring.play(); };
  document.addEventListener('visibilitychange', () => (document.hidden ? hold('hidden') : unhold('hidden')));
  section.addEventListener('focusin', (e) => { if (e.target.matches('.orbit__pill:focus-visible')) hold('focus'); });
  section.addEventListener('focusout', () => unhold('focus'));

  /* ---------------- DEMO CURSOR and the hand-off to the real one ---------------- */
  let demoRaf = 0, handedOff = false, px = null, py = null;
  function stopDemo() {
    cancelAnimationFrame(demoRaf); demoRaf = 0;
    demo.hidden = true;
    delete box.dataset.demo;                             // the mascot goes straight back to the real pointer
  }
  function startDemo() {
    stopDemo();
    if (handedOff || !canCycle() || holds.size) return;
    let t = 0, last = performance.now();
    demo.hidden = false;
    const frame = (now) => {
      demoRaf = requestAnimationFrame(frame);
      t += Math.min(now - last, 50); last = now;
      const r = stage.getBoundingClientRect(), a = Math.PI * 0.85 + (t / RING_MS) * Math.PI * 1.9;
      const x = r.width * (0.5 + 0.4 * Math.cos(a)), y = r.height * (0.5 + 0.38 * Math.sin(a));   // round its rim, clear of the face
      demo.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      box.dataset.demo = `${Math.round(r.left + x)},${Math.round(r.top + y)}`;
    };
    demoRaf = requestAnimationFrame(frame);
  }
  // any real movement wins at once (compared by position, so a synthetic event at the same spot does not count)
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const moved = px === null || Math.abs(e.clientX - px) + Math.abs(e.clientY - py) > 2;
    px = e.clientX; py = e.clientY;
    if (moved && docked) { handedOff = true; stopDemo(); }
  }, { passive: true });

  /* ---------------- pills + grabbing the mascot ---------------- */
  pills.forEach((p) => p.addEventListener('click', () => {
    if (isLive() && !docked) { inSlot = true; dock(true); }      // a pill was pressed before the slot was 60 % in view
    clearTimeout(grabT); holds.delete('grab');
    stopDemo();
    select(p.dataset.mood);
    startRing();                                                  // the clicked mood gets a full ring, then the cycle carries on
  }));
  // grabbing the docked mascot hands control back to it (tap = shy, fling = angry); the cycle resumes after it is let go
  box.addEventListener('pointerdown', () => {
    if (!docked) return;
    clearTimeout(grabT); stopDemo(); hold('grab'); stopRing();
    delete box.dataset.force;
    addEventListener('pointerup', () => {
      grabT = setTimeout(() => { holds.delete('grab'); if (docked) { select(selected, { auto: true, cue: false }); startRing(); } }, GRAB_REST_MS);
    }, { once: true });
  });

  // the mascot's own reactions: while docked every change can be heard; in the corner only Angry and a tap
  let heard = 'normal';
  box.addEventListener('morbit:mood', (e) => {
    const { mood, forced } = e.detail, was = heard;
    heard = mood;
    if (forced) return;                                          // picked by a pill or the cycle: select() already played it
    if (mood === 'normal' && was !== 'angry') return;            // calming after a happy moment is silent
    if (docked || mood === 'angry') sound.play(CUE[mood], { auto: true });
  });
  box.addEventListener('morbit:feed', () => sound.play('feed'));
  box.addEventListener('morbit:state', (e) => { if (docked) showMood(e.detail.mood, e.detail.rpm); });

  /* ---------------- dock / undock (FLIP) ---------------- */
  function dock(to) {
    if (to === docked) return;
    const first = box.getBoundingClientRect();                 // includes a flight still in progress, so reversing is seamless
    box.getAnimations().forEach((a) => a.cancel());
    docked = to;
    if (to) slot.appendChild(box); else home.after(box);
    box.classList.toggle('is-docked', to);
    if (box.classList.contains('is-on')) sound.play(to ? 'dock' : 'undock', { auto: true });
    // entering: start on Normal. leaving: reset everything, the corner mascot reacts freely again
    clearTimeout(grabT); holds.delete('grab'); stopDemo(); stopRing();
    loops = 0; handedOff = false;
    if (to) box.dataset.docked = '1'; else delete box.dataset.docked;
    select('normal', { auto: true, cue: to });
    if (to) { startRing(); if (!box.classList.contains('is-on')) eyes.textContent = 'Powering on'; }
    if (prefersReducedMotion() || !box.classList.contains('is-on')) return;
    const last = box.getBoundingClientRect();
    if (!first.width || !last.width) return;
    if (first.bottom < -innerHeight || first.top > innerHeight * 2) return;   // left from far away (a long jump): just appear
    const dx = first.left + first.width / 2 - (last.left + last.width / 2);
    const dy = first.top + first.height / 2 - (last.top + last.height / 2);
    box.style.transformOrigin = '50% 50%';
    box.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${first.width / last.width})` }, { transform: 'translate(0px, 0px) scale(1)' }],
      { duration: 850, easing: EASE });
  }

  function refresh() {
    const live = isLive();
    section.classList.toggle('is-live', live);
    if (!live) dock(false);
    else if (inSlot) dock(true);
    // narrow desktop window (mascot in the corner, still image on the page): don't show both at once
    box.classList.toggle('is-away', !live && inSlot);
  }

  // dock once most of the slot is on screen, undock once most of it has left (the gap between the two stops flapping)
  new IntersectionObserver(([e]) => {
    if (e.intersectionRatio >= 0.6) inSlot = true;
    else if (e.intersectionRatio < 0.35) inSlot = false;
    else return;
    if (!inSlot) dock(false);
    refresh();
  }, { threshold: [0, 0.35, 0.6, 1] }).observe(slot);
  watchVisible(section, (v) => section.classList.toggle('is-inview', v), '0px');
  mq.addEventListener('change', () => { dock(false); refresh(); });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => { stopDemo(); startRing(); });
  new MutationObserver(refresh).observe(box, { attributes: true, attributeFilter: ['hidden'] });   // the mascot failed to start
  refresh();
}
