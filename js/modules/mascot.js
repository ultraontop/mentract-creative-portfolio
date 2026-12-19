/* M-ORBIT — the Mentract mascot: a small pet-like companion in the page corner (js/modules/morbit-model.js builds it).
   No buttons, no mood pills: it reacts to you.

   Moods (all blends are smooth — eye shape + colour, mouth, blush, glow and body motion ease between them):
     normal  the default on load, and where it always returns after a calm spell (nothing hovering, moving or bothering it):
             light-blue slanted eyes, no mouth, a blink now and then. The Blades turn one full turn every ~5–6 s and stop cleanly between.
     happy   whenever the mouse moves around the page: light-blue ^ ^ smiling eyes and a small smile; it turns toward the cursor and its
             eyes follow it. The Blades give a light, subtle spin.
     cute    the cursor drifting gently up close, or a single click / tap: big round light-blue eyes with a glossy highlight, a tiny "ω"
             mouth. The Blades rock with a gentle, playful back-and-forth turn.
     angry   a secret: only when it is bothered — dragged / flung / spun round fast, or (a brief flare, once per hover) the mouse
             parked still over a video right after its two nods — but never while a video is playing or the viewer (lightbox) is open:
             starting a video / opening the viewer cancels a pending or running flare. Clicks, double-clicks and plain hovering never do it. It swings
             round to face you, sharp slanted red eyes, a frown, the whole body vibrating, the Blades whirring with a micro-vibration;
             then it calms to normal (as soon as the mouse is idle, after the first ~2.4 s).
   Only one mood is active at a time, resolved every frame: angry › cute › happy › normal (see "mood" below). A mouse that has
   stopped moving always ends in normal. Clicking page items does nothing to the mascot.
   The eight Blades always turn on their own while the face stays readable.
   Watch targets (a video or its list item, a Motion piece, a poster, a contact or social link): not a mood but a light overlay
   — two friendly "yes, yes" nods, a slight forward lean, a smiling engaged face and a keen Blade turn while the mouse is on it.

   Controls: drag to orbit a full 360° (inertia; it eases back to face you after a few idle seconds), Ctrl + scroll or a two-finger
   pinch to zoom, two fingers to orbit on touch. A plain mouse wheel / one-finger vertical swipe still scrolls the page.
   Light on purpose: a ~190 px canvas capped at 1.5× pixel ratio, no post-processing, and it draws nothing while the tab is hidden
   or the lightbox is open. */
import * as THREE from 'three';
import { buildMOrbit, shapeEye, shapeMouth } from './morbit-model.js';
import { clamp, damp, lerp, observeSize, visibleLoop, webglAvailable, prefersReducedMotion, pixelRatioFor } from './util.js';

const TAU = Math.PI * 2;
const DIST = { def: 4.35, min: 3.3, max: 7 };

/* what each mood looks like (the live values chase these). tilt = outer lid higher than inner (sharp), round = lid roundness
   (0.5 round … 1 pointed), squint = lower lid pushing up (smiling), glow = eye intensity, look = how far it turns toward the
   cursor, bob / sway / shake = body motion (shake is a fast vibration), puff = body scale, mw / mc / mo / ma = mouth width /
   curve / "ω" blend / opacity, bl = cheek blush. (The Blades' motion per mood is in the loop below.) */
const EXPR = {
  // happy: ^ ^ smiling-arc eyes and a small smile
  happy:  { w: 1.05, h: 1.5,  tilt: 0,      round: 0.55, squint: 0.8, glow: 3.4, spark: 0,   look: 1.25, bob: 0.05,  sway: 0.10, shake: 0,     puff: 1.02, mw: 0.17, mc: 0.04,   mo: 0, ma: 1, bl: 0 },
  // cute: big round eyes with a glossy highlight and a tiny "ω" mouth
  cute:   { w: 0.92, h: 1.6,  tilt: -0.014, round: 0.5,  squint: 0,   glow: 3.0, spark: 2.2, look: 1,    bob: 0.06,  sway: 0.17, shake: 0,     puff: 1.03, mw: 0.11, mc: 0,      mo: 1, ma: 1, bl: 1 },
  // angry: sharp slanted red eyes, a frown, and a vibrating body
  angry:  { w: 1.14, h: 0.78, tilt: 0.08,   round: 1.0,  squint: 0,   glow: 7.0, spark: 0,   look: 0.6,  bob: 0.012, sway: 0,    shake: 0.034, puff: 1.06, mw: 0.15, mc: -0.032, mo: 0, ma: 1, bl: 0 },
  // normal: calm slanted eyes, no mouth
  normal: { w: 1.0,  h: 1.0,  tilt: 0.034,  round: 0.8,  squint: 0,   glow: 3.0, spark: 1.0, look: 0.55, bob: 0.035, sway: 0.04, shake: 0,     puff: 1,    mw: 0.12, mc: 0,      mo: 0, ma: 0, bl: 0 },
};
const KEYS = Object.keys(EXPR.normal);
// happy, cute and normal share the same light-blue glow; only angry turns red
const BLUE = '#a9c9ff';                    // a light tint of the site's highlight blue (no cyan)
const EYE_COLOR = { happy: new THREE.Color(BLUE), cute: new THREE.Color(BLUE), angry: new THREE.Color('#ff2b22'), normal: new THREE.Color(BLUE) };
const NORMAL_SPIN_MS = 1200;   // normal: one full turn of the Blades takes this long, then they rest ~4–5 s

/* The colours are vivid electric blue on every background, with no shadow or glow behind the model. Over a light section
   (data-tone="paper": the hero and Graphic Design) the blue eases a shade deeper and more opaque, and the silver a little darker,
   so the pale glass never washes out into the cream; over the dark sections it is the brighter, glowing blue. */
const GLASS = { dark: new THREE.Color(0x1a86ff), light: new THREE.Color(0x0a5cff) };
const SILVER = { dark: new THREE.Color(0xe9eef7), light: new THREE.Color(0xb4c2d9) };
const mp = { w: 0.12, c: 0, o: 0 };   // the mouth shape handed to shapeMouth() each frame

/* reflections: a small bright studio room, pre-filtered once (glass + silver need something to reflect) */
function studioEnvironment(renderer) {
  const room = new THREE.Scene();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const wall = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0x1c2c52, side: THREE.BackSide }));
  wall.scale.setScalar(14); room.add(wall);
  const panel = (hex, k, pos, scale) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }));
    m.position.set(...pos); m.scale.set(...scale); room.add(m);
  };
  panel(0xffffff, 6, [0, 6, 2], [8, 0.15, 8]);        // soft white key overhead
  panel(0xdbe8ff, 4, [6, 1, 3], [0.15, 5, 6]);        // cool side
  panel(0x7fb0ff, 3.5, [-6, 0, 2], [0.15, 5, 6]);     // brand-blue side
  panel(0xffffff, 2.5, [0, 1, -6], [9, 3, 0.15]);     // back strip
  panel(0xffffff, 2, [0, -5, 0], [8, 0.15, 8]);       // faint bounce from below
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(room, 0.03).texture;
  pm.dispose(); box.dispose();
  return env;
}

export function initMascot(box) {
  const canvas = box && box.querySelector('canvas');
  if (!canvas || !webglAvailable()) { if (box) box.hidden = true; return null; }
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { console.warn('[mascot] WebGL unavailable', e); box.hidden = true; return null; }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;     // keeps the blues saturated (ACES pulls bright blue toward white / cyan)
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.environment = studioEnvironment(renderer);
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 4, 5);
  const rim = new THREE.DirectionalLight(0x3b8cff, 4.2); rim.position.set(-4, 2, -4);      // vivid blue edge light
  const kick = new THREE.DirectionalLight(0x3e8bff, 1.6); kick.position.set(4, -3, 3);     // a brand-blue kick from the lower right (was cyan: it swept across the blades)
  scene.add(key, rim, kick, new THREE.HemisphereLight(0x9cc4ff, 0x1a3dd0, 0.7));
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);

  // body (bob / sway / pulse) → look-at (turns toward the cursor) → orbit (the user's drag) → the model
  const rig = buildMOrbit();
  const body = new THREE.Group(), look = new THREE.Group(), orbit = new THREE.Group();
  orbit.rotation.order = 'XYZ';
  orbit.add(rig.root); look.add(orbit); body.add(look); scene.add(body);
  renderer.compile(scene, camera);

  const reduce = prefersReducedMotion();
  let R = { left: 0, top: 0, width: 1, height: 1 };
  observeSize(canvas, () => {
    // layout size, not getBoundingClientRect: the dock flight (js/modules/orbit.js) scales the box with a transform
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(pixelRatioFor(w, h, { max: 1.5, budget: 0.7e6 }));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    R = canvas.getBoundingClientRect();
    renderer.render(scene, camera);                       // resizing clears the canvas: redraw at once so docking never blinks
  });
  addEventListener('resize', () => { R = canvas.getBoundingClientRect(); }, { passive: true });

  /* ---------------- mood ---------------- */
  /* One active mood at a time, chosen fresh every frame from this priority (highest first) — there are no per-mood timers to
     clash, only three timestamps that simply run out:
       1. angry   a timed reaction (reactMood / reactUntil): fast drag / fling, or parked over a video (see below). Nothing can
                  replace it for its first ~2.4 s (angryLock); after that it calms as soon as the mouse is idle or the time is up.
       2. cute    a timed reaction too: a click / tap on the mascot, a gentle drag, the cursor drifting up close. Never cuts angry short.
       3. happy   while the mouse has moved within the last ~1 s (happyUntil).
       4. normal  everything else — so a still mouse always ends up here.
     A hover on a watch item is not a mood: it's the nod overlay (engK) on top of whichever mood is active (never over angry). */
  const IDLE_MS = 1000;                        // the mouse counts as "stopped" after this long without moving
  let mood = 'normal';                         // the resolved mood this frame (starts calm)
  let reactMood = null, reactUntil = 0, angryLock = 0, happyUntil = 0;
  const react = (m, ms) => {                   // m: 'angry' | 'cute'
    const now = performance.now();
    if (m === 'cute' && reactMood === 'angry') return;
    if (m === 'angry' && reactMood !== 'angry') { angryLock = now + 2400; bumpV += 5; reactUntil = 0; }   // a jolt as it flares up
    reactMood = m; reactUntil = Math.max(reactUntil, now + ms);
  };
  const clearMoods = () => { reactMood = null; reactUntil = 0; angryLock = 0; happyUntil = 0; };   // debug / reset: straight back to normal

  /* ---------------- the cursor (anywhere on the page) ---------------- */
  const ptr = { x: 0, y: 0, t: 0, moved: 0, speed: 0, has: false, touch: false };   // moved: when it last really travelled (> 2 px), so jitter isn't "movement"
  addEventListener('pointermove', (e) => {
    const now = performance.now(), dt = Math.max(8, now - ptr.t), d = Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y);
    ptr.speed = ptr.has ? lerp(ptr.speed, (d / dt) * 1000, 0.35) : 0;
    if (!ptr.has || d > 2) ptr.moved = now;
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = now; ptr.has = true; ptr.touch = e.pointerType === 'touch';
  }, { passive: true });
  document.addEventListener('pointerleave', () => { ptr.has = false; });

  /* ---------------- "check this out": hovering something to watch or press ----------------
     Not a mood: an overlay on whichever mood is active (never over angry). While the mouse is on a video, a Motion Graphics piece,
     a poster, or a contact / social link, M-ORBIT gives two friendly "yes, yes" nods, then holds a slight forward lean with a
     smiling, engaged look and a light Blade turn; it eases back when the mouse moves away. (Touch has no hover: skipped.)
     Clicking these items does nothing to the mascot. One extra rule, for VIDEO items only: nods → the mouse stays parked → a brief
     Angry flare (once per hover) → Normal. */
  const WATCH = '.edit__item, .player, .reel__tabs .chip, .card, .poster, .contact__details a, .btn--dm, .form__actions a';
  const VIDEO = '.edit__item, .player, .reel__tabs .chip';
  const NOD_MS = 1150, PARK_MS = 700;      // the two nods take this long; then the mouse must stay still this long to flare
  let engEl = null, engVideo = false, engK = 0, nodStart = 0, flared = false;
  const setEngaged = (el, byMouse = true) => {
    if (el !== engEl) { engEl = el; nodStart = performance.now(); flared = false; }      // a new target: nod again, and it may flare once more
    engVideo = !!el && byMouse && el.matches(VIDEO);
  };
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    setEngaged((e.target.closest && e.target.closest(WATCH)) || null);
  }, { passive: true });
  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) setEngaged(null); }, { passive: true });   // the pointer left the window
  document.addEventListener('focusin', (e) => {
    const el = e.target.matches && e.target.matches(':focus-visible') && e.target.closest(WATCH);
    if (el) setEngaged(el, false);
  });
  document.addEventListener('focusout', () => setEngaged(null));

  /* Watching is not bothering: while a video is playing, or a graphic / photo / video is open in the viewer, the parked-mouse flare
     never fires (and one that is already counting down or running is cancelled the moment the video starts / the viewer opens). */
  const playing = new Set();                                   // every <video> that is playing right now (the viewer's included)
  let parkAngry = false;                                       // the current anger came from the parked-mouse flare (not a fast drag)
  const stopPark = () => { if (engEl) flared = true; if (parkAngry && reactMood === 'angry') { reactMood = null; reactUntil = 0; angryLock = 0; } parkAngry = false; };
  const mediaOn = (e) => { if (e.target instanceof HTMLVideoElement) { playing.add(e.target); stopPark(); } };
  const mediaOff = (e) => { if (e.target instanceof HTMLVideoElement) playing.delete(e.target); };
  for (const t of ['play', 'playing']) document.addEventListener(t, mediaOn, true);              // media events don't bubble: listen in the capture phase
  for (const t of ['pause', 'ended', 'emptied', 'abort']) document.addEventListener(t, mediaOff, true);

  /* ---------------- orbit: drag, inertia, pinch ---------------- */
  const st = { yaw: 0, pitch: 0, vel: 0, dist: DIST.def, distT: DIST.def, lookX: 0, lookY: 0 };
  const pts = new Map();
  let lastTouch = performance.now(), dragging = false, moved = 0, downAt = 0, lastMoveAt = 0, dragSpeed = 0, fast = 0;
  let pinch0 = 0, pinchDist0 = DIST.def, bump = 0, bumpV = 0;
  const poke = () => { lastTouch = performance.now(); };

  const click = () => {                                              // a click / tap on the mascot itself (never on page items)
    bumpV += 4.5;
    box.dispatchEvent(new Event('morbit:feed'));
    react(reactMood === 'angry' ? 'angry' : 'cute', reactMood === 'angry' ? 1500 : 2800);   // pleased; an angry one just stays angry a moment longer
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    poke();
    if (pts.size === 1) { dragging = true; moved = 0; downAt = performance.now(); lastMoveAt = downAt; st.vel = 0; dragSpeed = 0; fast = 0; }
    else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y) || 1; pinchDist0 = st.distT; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    poke();
    if (pts.size === 1) {
      const now = performance.now(), dt = Math.max(6, now - lastMoveAt) / 1000; lastMoveAt = now;
      moved += Math.hypot(dx, dy);
      st.yaw += dx * 0.0125; st.pitch = clamp(st.pitch + dy * 0.009, -1.4, 1.4);
      st.vel = clamp(lerp(st.vel, (dx * 0.0125) / dt, 0.5), -14, 14);
      dragSpeed = lerp(dragSpeed, Math.hypot(dx, dy) / dt, 0.4);
      if (dragSpeed > 1500) { if (++fast > 3) react('angry', 3600); }   // vigorous dragging: bothered
      else { fast = Math.max(0, fast - 1); if (moved > 8) react('cute', 2200); }   // held gently: it likes it (react() ignores this while angry)
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      st.distT = clamp(pinchDist0 * (pinch0 / (Math.hypot(a.x - b.x, a.y - b.y) || 1)), DIST.min, DIST.max);   // pinch to zoom
      st.yaw += (dx * 0.5) * 0.0125; st.pitch = clamp(st.pitch + (dy * 0.5) * 0.009, -1.4, 1.4);               // two-finger drag orbits
    }
  });
  const release = (e) => {
    if (!pts.delete(e.pointerId)) return;
    poke();
    if (pts.size === 0) {
      dragging = false;
      const now = performance.now();
      if (e.type === 'pointerup' && moved < 6 && now - downAt < 380) click();
      else if (now - lastMoveAt > 90) st.vel = 0;       // the pointer had stopped: no fling
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  // a plain wheel scrolls the page; Ctrl / ⌘ + wheel (and trackpad pinch) zooms the mascot
  canvas.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault(); poke();
    st.distT = clamp(st.distT * Math.exp(e.deltaY * 0.0025), DIST.min, DIST.max);
  }, { passive: false });

  /* ---------------- live face values ---------------- */
  const cur = { ...EXPR.normal };
  const eyeCol = EYE_COLOR.normal.clone();
  const white = new THREE.Color(1, 1, 1);
  const ep = { w: 1, h: 1, tilt: 0, round: 0.8, squint: 0, open: 1 };   // the eye shape handed to shapeEye() each frame
  let blinkT = -1, nextBlink = performance.now() + 1800, again = false, nearSince = 0;
  let lightK = 0, lightT = 0, nextProbe = 0;   // lightK: 0 = over a dark section, 1 = over a light one (eased)
  let bladeV = 0, spinStart = -1, nextSpin = performance.now() + 2500, lastMood = 'normal', coolUntil = 0;   // Blades: smoothed speed (rad/s) + the normal-mood spin schedule

  /* The 06 showcase (js/modules/orbit.js) drives it through the element: data-docked (it sits in the page, so its position moves
     with scrolling), data-force (a mood picked with the pills, which overrides the reactions) and `morbit:state` going back out. */
  let forced = null, forcedAt = 0, nextReport = 0, reported = 'normal';

  const tick = (dt, t) => {
    if (document.body.classList.contains('is-locked')) { stopPark(); return; }   // the viewer is open: nothing to draw, and no parked-mouse anger can be pending
    const now = performance.now();
    const docked = box.dataset.docked === '1';
    if (docked) R = canvas.getBoundingClientRect();
    const force = box.dataset.force && EXPR[box.dataset.force] ? box.dataset.force : null;
    if (force !== forced) {
      if (forced === 'angry' || force) clearMoods();
      if (force === 'angry') bumpV += 5;
      forced = force; forcedAt = now;
    }

    /* — mood: collect the triggers, then resolve ONE mood by priority (angry › cute › happy › normal) — */
    const cx = R.left + R.width / 2, cy = R.top + R.height / 2;
    const live = ptr.has && now - ptr.t < (ptr.touch ? 2500 : 6000);       // the cursor position is fresh enough to look at
    const speed = now - ptr.t > 120 ? 0 : ptr.speed;
    const stillFor = now - ptr.moved;                                      // how long the mouse has been genuinely still
    // cute: the cursor drifting gently up close (only while it is still being moved a little — a parked cursor lets it settle)
    const near = ptr.has && !ptr.touch && stillFor < 2500 && Math.hypot(ptr.x - cx, ptr.y - cy) < R.width * (docked ? 0.3 : 0.85) && speed < 700;   // (docked it is big: "close" means over its face)
    if (near && reactMood !== 'angry') { if (!nearSince) nearSince = now; if (now - nearSince > 220) react('cute', 1100); } else nearSince = 0;
    // angry (secret): flung round hard …
    if (Math.abs(st.vel) > 9 && !dragging) react('angry', 3000);
    // … or the mouse parked over a VIDEO item once its two nods are done: one brief flare per hover, then back to normal
    if (playing.size) stopPark();                                   // a video is playing: watching, not bothering
    else if (engEl && engVideo && !flared && !dragging && reactMood !== 'angry' && now - nodStart > NOD_MS && now - Math.max(ptr.moved, nodStart + NOD_MS) > PARK_MS) { flared = true; parkAngry = true; react('angry', 2400); }
    // happy: while the mouse is moving about
    if (ptr.has && now - ptr.moved < 160 && ptr.speed > 30) happyUntil = now + IDLE_MS;
    // calming: a reaction ends when its time is up — and an angry one also as soon as the mouse is idle (after its protected first 2.4 s)
    if (reactMood === 'angry' && now > angryLock && !dragging && Math.abs(st.vel) < 1 && stillFor > IDLE_MS) reactUntil = 0;
    if (reactMood && now > reactUntil) { if (reactMood === 'angry') coolUntil = now + 1600; reactMood = null; }
    if (!reactMood || reactMood !== 'angry') parkAngry = false;       // (a fast-drag anger started later is never mistaken for a parked one)   // (the Blades wind down gently after anger)
    mood = forced || reactMood || (now < happyUntil ? 'happy' : 'normal');
    if (mood !== reported) { reported = mood; box.dispatchEvent(new CustomEvent('morbit:mood', { detail: { mood, forced: !!forced } })); }   // (sound cues)

    /* — look at the cursor — */
    let tx = 0, ty = 0;
    const demo = box.dataset.demo ? box.dataset.demo.split(',') : null;   // the showcase's stand-in cursor, until the real one moves
    if (demo) { tx = clamp((demo[0] - cx) / (R.width * 0.55), -1, 1); ty = clamp((demo[1] - cy) / (R.width * 0.55), -1, 1); }
    else if (live) { tx = clamp((ptr.x - cx) / (innerWidth * 0.45), -1, 1); ty = clamp((ptr.y - cy) / (innerHeight * 0.45), -1, 1); }
    else if (!reduce) { tx = Math.sin(t * 0.5) * 0.25; ty = Math.sin(t * 0.37) * 0.12; }   // nothing to watch: a lazy glance about
    if (forced === 'cute' && (now - forcedAt) % 4200 > 1800) { tx = -0.9; ty = 0.35; }   // shy (picked in the showcase): it looks away
    st.lookX = damp(st.lookX, tx, 5, dt); st.lookY = damp(st.lookY, ty, 5, dt);

    /* — orbit: inertia, then ease back to face you — */
    const idle = now - lastTouch;
    if (!dragging) {
      st.yaw += st.vel * dt; st.vel *= Math.exp(-dt * (mood === 'angry' ? 5.5 : 1.8));
      if (mood === 'angry') {
        // furious: swing round to face the viewer, however far or whichever way it was spun or flung (never its back to you)
        st.yaw = damp(st.yaw, Math.round(st.yaw / TAU) * TAU, 4.2, dt);
        st.pitch = damp(st.pitch, 0, 4.2, dt);
        st.distT = damp(st.distT, DIST.def, 1.5, dt);
      } else {
        if (Math.abs(st.vel) < 0.8 && idle > 3200) st.yaw = damp(st.yaw, Math.round(st.yaw / TAU) * TAU, 1.5, dt);
        st.pitch = damp(st.pitch, 0, idle > 3200 ? 1.6 : 0.35, dt);
        if (idle > 5000) st.distT = damp(st.distT, DIST.def, 0.8, dt);
      }
    }
    st.dist = damp(st.dist, st.distT, 8, dt);
    camera.position.set(0, 0.05, st.dist); camera.lookAt(0, 0, 0);

    /* — light-background look: which section is behind the mascot? (checked a few times a second) — */
    if (now > nextProbe) {
      nextProbe = now + 200;
      const sec = document.elementsFromPoint(cx, cy).find((e) => e.classList && e.classList.contains('section'));
      lightT = sec && sec.dataset.tone === 'paper' ? 1 : 0;
    }
    lightK = damp(lightK, lightT, 5, dt);
    rig.mat.glass.opacity = 0.9 + lightK * 0.07;
    rig.mat.glass.color.lerpColors(GLASS.dark, GLASS.light, lightK);
    rig.mat.silver.color.lerpColors(SILVER.dark, SILVER.light, lightK);

    /* — blend toward the current mood (and, while hovering something to watch, partway toward the happy face) — */
    const engT = engEl && mood !== 'angry' && !(engVideo && playing.size) ? 1 : 0;   // over a video that is playing it stays calm and neutral: no smile, no lean
    engK = damp(engK, engT, engT ? 7 : 4, dt);
    const E = EXPR[mood], H = EXPR.happy, k = 1 - Math.exp(-dt * 8), eMix = mood === 'cute' ? 0 : engK * 0.8;   // a cute face stays cute while hovering
    for (const key of KEYS) cur[key] += (E[key] + (H[key] - E[key]) * eMix - cur[key]) * k;
    eyeCol.lerp(EYE_COLOR[mood], k);

    /* — blink (rare when angry, a touch more when cute) — */
    if (blinkT < 0 && now > nextBlink) { blinkT = 0; again = !again && Math.random() < 0.18; }
    if (blinkT >= 0) {
      blinkT += dt / 0.16;
      if (blinkT >= 1) { blinkT = -1; nextBlink = now + (again ? 120 : mood === 'angry' ? 5000 + Math.random() * 3000 : mood === 'cute' ? 1800 + Math.random() * 2200 : 2600 + Math.random() * 2800); }
    }
    const open = blinkT < 0 ? 1 : Math.max(0.04, 1 - Math.sin(Math.PI * blinkT));

    /* — face — */
    const lx = st.lookX, ly = st.lookY;
    ep.w = cur.w; ep.h = cur.h; ep.tilt = cur.tilt; ep.round = cur.round; ep.squint = cur.squint; ep.open = open;
    rig.eyes.forEach((eye) => {
      eye.group.position.set(eye.base.x + lx * 0.012 * cur.look, eye.base.y - ly * 0.008 * cur.look, eye.base.z);   // the eyes follow the cursor
      rig.mat.eye.color.copy(eyeCol).lerp(white, clamp((cur.glow - 3) * 0.02, 0, 0.1));   // a hotter core, but the colour stays saturated
      eye.halo.material.color.copy(eyeCol);
      eye.halo.material.opacity = clamp(cur.glow * 0.075, 0.12, 0.7);
      eye.halo.scale.setScalar(0.8 + cur.glow * 0.07);
      eye.spark.scale.set(cur.spark, cur.spark, cur.spark * 0.4);
      shapeEye(eye, ep);
    });
    // mouth (follows the eye colour; invisible on the Normal face) and cheek blush (cute only)
    mp.w = cur.mw; mp.c = cur.mc; mp.o = cur.mo;
    shapeMouth(rig.mouth, mp);
    rig.mouth.mesh.visible = rig.mouth.halo.visible = cur.ma > 0.02;
    rig.mat.mouth.color.copy(eyeCol); rig.mat.mouth.opacity = cur.ma;
    rig.mouth.halo.material.color.copy(eyeCol); rig.mouth.halo.material.opacity = cur.ma * 0.35;
    rig.mouth.group.position.x = lx * 0.01;
    rig.blush.forEach((b) => { b.visible = cur.bl > 0.02; b.material.opacity = cur.bl * 0.35; });
    // "yes, yes": two soft nods when the hover starts (head pitched forward and back up), then a slight forward lean that stays
    const nodU = (now - nodStart) / 1000, nodWave = nodU < 1.15 ? 0.5 - 0.5 * Math.cos(nodU * TAU * 1.75) : 0;
    const nod = engK * (0.07 + 0.17 * nodWave + (nodU >= 1.15 ? Math.sin(now * 0.004) * 0.018 : 0)) * (reduce ? 0.3 : 1);
    rig.head.rotation.set(ly * 0.12 * cur.look + nod, lx * 0.2 * cur.look, Math.sin(now * 0.31) * cur.shake * 1.6 * (reduce ? 0 : 1));   // the face shakes with rage

    /* — the Blades turn on their own, differently per mood —
       normal: one full turn every ~5–6 s that eases in, eases out and stops cleanly (the speed follows a bell curve that integrates
       to exactly 360°); happy: a light, subtle spin that quickens a touch as the mouse moves; cute: a gentle, playful rock
       forward and back; angry: whirring, with a micro-vibration on top. */
    if (mood !== lastMood) { if (mood === 'normal') { spinStart = -1; nextSpin = now + 2500; } lastMood = mood; }
    let bladeTarget = 0;
    if (mood === 'normal') {
      if (spinStart < 0 && now > nextSpin) spinStart = now;
      if (spinStart >= 0) {
        const u = (now - spinStart) / NORMAL_SPIN_MS;
        if (u >= 1) { spinStart = -1; nextSpin = now + 3800 + Math.random() * 1000; }
        else bladeTarget = (TAU / (NORMAL_SPIN_MS / 1000)) * 6 * u * (1 - u);
      }
    } else if (mood === 'happy') bladeTarget = 0.7 + 0.8 * clamp(speed / 1500, 0, 1);
    else if (mood === 'cute') bladeTarget = 0.35 + 0.55 * Math.sin(t * 2.6);
    else bladeTarget = 5.2;
    bladeTarget += engK * 1.1;                                                // hovering something to watch: the Blades give a light, keen turn
    bladeV = damp(bladeV, bladeTarget, now < coolUntil ? 3 : mood === 'normal' ? 12 : 6, dt);
    if (mood !== 'angry' && cur.shake < 0.0005) cur.shake = 0;               // the vibration is fully gone once calm: no leftover offsets
    const vib = clamp(cur.shake / 0.034, 0, 1) * (reduce ? 0 : 1);          // 0 → 1 as the angry vibration comes in
    rig.blades.rotation.z -= dt * bladeV * (reduce ? 0.25 : 1);
    rig.blades.rotation.z += (Math.sin(now * 0.13) + 0.6 * Math.sin(now * 0.37)) * 0.02 * vib;   // micro-vibration

    /* — body: bob, sway, squash-and-pop on click, a fast annoyed vibration when angry — */
    bumpV += (-90 * bump - 9 * bumpV) * dt; bump += bumpV * dt;
    const m = reduce ? 0 : 1;
    body.position.set((Math.sin(now * 0.19) + 0.5 * Math.sin(now * 0.31)) * cur.shake * m, Math.sin(t * 1.25) * cur.bob * m + Math.sin(now * 0.27) * cur.shake * 0.7 * m - nod * 0.07 * m, 0);   // dips a touch with each nod
    body.rotation.z = Math.sin(t * 0.9) * cur.sway * m + (Math.sin(now * 0.23) + 0.5 * Math.sin(now * 0.41)) * cur.shake * 2.2 * m;
    body.scale.setScalar(cur.puff + bump * 0.12 + Math.sin(now * 0.21) * cur.shake * 0.8 * m);
    look.rotation.set(st.lookY * 0.3 * cur.look, st.lookX * 0.5 * cur.look, 0);
    orbit.rotation.set(st.pitch, st.yaw, 0);

    renderer.render(scene, camera);

    if (docked && now > nextReport) {                          // the showcase's EYES / BLADES chips
      nextReport = now + 200;
      const rpm = Math.round(Math.abs(bladeV) * (reduce ? 0.25 : 1) * 60 / TAU);
      box.dispatchEvent(new CustomEvent('morbit:state', { detail: { mood, rpm } }));
    }
  };
  const loop = visibleLoop(box, tick, { margin: '0px' });

  // appear once everything is built (the hero's entrance has finished by now)
  requestAnimationFrame(() => box.classList.add('is-on'));

  let debugT = 100;
  if (/[?&]debug\b/.test(location.search)) {
    window.__mascot = {
      mood: () => mood,
      set: (m, hold = 0) => { clearMoods(); const ms = hold || 60000; if (m === 'angry' || m === 'cute') react(m, ms); else if (m === 'happy') happyUntil = performance.now() + ms; },
      click: () => click(),
      engage: (sel) => setEngaged(sel ? document.querySelector(sel) : null),
      step: (n = 1, dt = 0.016) => { for (let i = 0; i < n; i++) tick(dt, (debugT += dt)); },   // advance the animation by hand (a hidden tab pauses requestAnimationFrame)
      still: () => { st.vel = 0; st.yaw = Math.round(st.yaw / TAU) * TAU; st.pitch = 0; poke(); },
      state: () => ({ mood, yaw: +st.yaw.toFixed(2), pitch: +st.pitch.toFixed(2), dist: +st.dist.toFixed(2), running: loop.running, blades: +bladeV.toFixed(2), light: +lightK.toFixed(2), eng: +engK.toFixed(2), headX: +rig.head.rotation.x.toFixed(3) }),
      drag: (dx, dy) => { st.yaw += dx; st.pitch = clamp(st.pitch + dy, -1.4, 1.4); poke(); },
      zoom: (d) => { st.distT = clamp(d, DIST.min, DIST.max); poke(); },
    };
  }
  return { react };
}
