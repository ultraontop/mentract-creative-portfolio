/* 06 — M-ORBIT showcase.
   Desktop (min-width 1024px, fine pointer, hardware WebGL): the ONE corner mascot (#mascot) is moved into #moDockSlot when the
   section comes into view and moved back when it leaves, with a FLIP transform between the two places — same element, same canvas,
   same WebGL context. The pills force a mood; the chips show the mascot's live state.
   Anywhere else: a still image, swapped by the pills. Reduced motion: docking is instant and nothing loops.
   Talks to js/modules/mascot.js only through the element: data-docked / data-force in, `morbit:state` events out. */
import { $, $$, watchVisible, webglAvailable, prefersReducedMotion } from './util.js';
import { createSound } from './sound.js';

const DESKTOP = '(min-width: 1024px) and (pointer: fine)';
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const STEPS = {
  meet:   ['00', 'Meet M-ORBIT', 'Meet', 'M-ORBIT.', 'The little pet that lives on the Mentract portfolio and reacts to your cursor.'],
  normal: ['01', 'Mood · Normal', 'Calm', 'by default.', 'Slanted eyes, a blink now and then, one slow turn of the blades.'],
  happy:  ['02', 'Mood · Happy', 'Happy', 'when you move.', 'Move the mouse and it follows you with ^ ^ eyes and a small smile.'],
  cute:   ['03', 'Mood · Shy', 'Shy', 'up close.', 'Come close or tap it: round eyes, a soft blush, then it looks away.'],
  angry:  ['04', 'Mood · Angry', 'Angry', 'when bothered.', 'Fling it round: red eyes, a frown, a furious whirr of the blades.'],
};
const EYES = { normal: 'Slanted · blinking', happy: '^ ^ · tracking you', cute: 'Round · blushing', angry: 'Sharp · red' };
const STILL_RPM = { normal: 0, happy: 13, cute: 1, angry: 50 };
const CUE = { normal: 'normal', happy: 'happy', cute: 'shy', angry: 'angry' };   // mood → sound cue
const STILL = { normal: 'normal', happy: 'happy', cute: 'shy', angry: 'angry' };
const ANGRY_MS = 5000;   // a forced Angry calms back down to Normal after this long

export function initOrbit() {
  const section = $('#orbit'), slot = $('#moDockSlot'), box = $('#mascot');
  if (!section || !slot || !box) return;
  const pills = $$('.orbit__pill', section);
  const stepN = $('#moStepN'), stepT = $('#moStepT'), t1 = $('#moT1'), t2 = $('#moT2'), desc = $('#moDesc');
  const eyes = $('#moEyes'), rpm = $('#moRpm'), still = $('#moStill'), wave = $('#moWave');
  wave.innerHTML = Array.from({ length: 40 }, (_, i) =>
    `<i style="--i:${i};--h:${(0.25 + 0.75 * Math.abs(Math.sin(i * 0.62) * Math.cos(i * 0.23))).toFixed(2)}"></i>`).join('');

  const home = document.createComment('mascot home');   // where the corner mascot lives in the page
  box.before(home);
  const mq = matchMedia(DESKTOP);
  const sound = createSound();
  const soundBtn = $('#moSound');
  let docked = false, inSlot = false, selected = null, shownStep = 'meet', calmT = 0, calmSince = -1e9, lastMood = 'normal';

  const isLive = () => mq.matches && webglAvailable() && !box.hidden;

  /* ---------------- copy ---------------- */
  function showStep(key) {
    if (key === shownStep) return;
    shownStep = key;
    const [n, label, a, b, text] = STEPS[key];
    stepN.textContent = n; stepT.textContent = label; t1.textContent = a; t2.textContent = b; desc.textContent = text;
    if (!prefersReducedMotion()) [t1, t2, desc].forEach((el, i) => el.animate(
      [{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, delay: i * 50, easing: EASE, fill: 'backwards' }));
  }
  function showMood(mood, speed) {
    if (mood !== lastMood) { if (lastMood === 'angry') calmSince = performance.now(); lastMood = mood; }
    section.dataset.mood = mood;
    const text = mood === 'normal' && performance.now() - calmSince < 4000 ? 'Slanted · calm' : EYES[mood];
    if (eyes.textContent !== text) eyes.textContent = text;
    const r = `${speed} rpm`;
    if (rpm.textContent !== r) rpm.textContent = r;
  }

  /* ---------------- sound (js/modules/sound.js): off until switched on here ---------------- */
  const syncSound = () => { soundBtn.textContent = sound.on ? 'Sound on' : 'Sound off'; soundBtn.setAttribute('aria-pressed', String(sound.on)); };
  soundBtn.addEventListener('click', () => { sound.setOn(!sound.on); syncSound(); if (sound.on) sound.play('normal'); });
  syncSound();

  /* ---------------- moods ---------------- */
  function select(mood, { auto = false } = {}) {   // mood: 'normal' | 'happy' | 'cute' | 'angry' | null (= free / "Meet")
    clearTimeout(calmT);
    if (mood) sound.play(CUE[mood], { auto });
    selected = mood;
    pills.forEach((p) => p.setAttribute('aria-pressed', String(p.dataset.mood === mood)));
    showStep(mood || 'meet');
    if (isLive()) {
      if (mood) box.dataset.force = mood; else delete box.dataset.force;
      if (mood === 'angry') calmT = setTimeout(() => select('normal', { auto: true }), ANGRY_MS);
    } else {
      delete box.dataset.force;
      const m = mood || 'normal';
      still.src = `_derived/mascot/morbit-${STILL[m]}.webp`;
      showMood(m, STILL_RPM[m]);
    }
  }
  pills.forEach((p) => p.addEventListener('click', () => {
    if (isLive() && !docked) { inSlot = true; dock(true); }      // a pill was pressed before the slot was 60 % in view
    select(p.dataset.mood === selected ? null : p.dataset.mood);
  }));
  // grabbing the docked mascot hands control back to it, so it can be tapped (shy) or flung (angry) for real
  box.addEventListener('pointerdown', () => { if (docked && selected) select(null); });
  // the mascot's own reactions: while docked every change can be heard; in the corner only Angry and a tap
  let heard = 'normal';
  box.addEventListener('morbit:mood', (e) => {
    const { mood, forced } = e.detail, was = heard;
    heard = mood;
    if (forced) return;                                          // picked with a pill: select() already played it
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
    if (to) { box.dataset.docked = '1'; eyes.textContent = box.classList.contains('is-on') ? eyes.textContent : 'Powering on'; }
    else { delete box.dataset.docked; select(null); }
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
  mq.addEventListener('change', () => { select(null); refresh(); });
  new MutationObserver(refresh).observe(box, { attributes: true, attributeFilter: ['hidden'] });   // the mascot failed to start
  refresh();
}
