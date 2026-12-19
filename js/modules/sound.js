/* M-ORBIT sound cues.
   Each cue plays assets/audio/<name>.mp3 when that file exists, and otherwise a short Web Audio synth built below.
   - Muted until the visitor turns it on (remembered in localStorage).
   - Nothing is created or downloaded until sound is on AND there has been a click / key press (browser autoplay rules).
   - `auto` cues (mood changes, docking) are rate-limited hard and are silent with prefers-reduced-motion; cues for a direct
     action (a pill, a tap) only have a short anti-repeat.
   - Quiet while a portfolio video plays with sound, while the viewer is open and while the tab is hidden. */
import { prefersReducedMotion } from './util.js';

export const CUES = ['normal', 'happy', 'shy', 'angry', 'dock', 'undock', 'feed'];
const KEY = 'mentract:morbit-sound';
const AUTO_GAP = { normal: 6000, happy: 9000, shy: 6000, angry: 3000, dock: 1500, undock: 1500, feed: 350 };
const DIRECT_GAP = 300;      // the same cue again from a click
const ANY_GAP = 500;         // an auto cue never lands on top of another cue
const FILE_VOLUME = 0.55;
const SYNTH_VOLUME = 0.2;

/* ---------------- the synth voices: (context, output, start time) ---------------- */
function tone(ac, out, at, dur, from, to = from, { type = 'sine', gain = 1, attack = 0.008, hold = 0 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  if (hold) g.gain.setValueAtTime(gain, at + dur * hold);   // stay at full level for this share of the note
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + dur + 0.02);
  o.onended = () => { o.disconnect(); g.disconnect(); };
  return o;
}
/* a wobble on a parameter for the length of a note (vibrato, or a motor-like chop) */
function wobble(ac, param, at, dur, rate, depth, type = 'sine') {
  const l = ac.createOscillator(), g = ac.createGain();
  l.type = type; l.frequency.value = rate; g.gain.value = depth;
  l.connect(g).connect(param);
  l.start(at); l.stop(at + dur + 0.02);
  l.onended = () => { l.disconnect(); g.disconnect(); };
}
function noise(ac, out, at, dur, freq, gain) {
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out);
  src.start(at);
  src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); };
}

export const SYNTH = {
  normal(ac, out, t) { tone(ac, out, t, 0.11, 1760, 1760, { gain: 0.55 }); tone(ac, out, t + 0.1, 0.2, 2637, 2637, { gain: 0.35 }); },
  happy(ac, out, t) { [[880, 1320], [1175, 1760], [1568, 2350]].forEach(([a, b], i) => tone(ac, out, t + i * 0.075, 0.085, a, b, { type: 'triangle', gain: 0.75 })); },
  shy(ac, out, t) { const o = tone(ac, out, t, 0.42, 1046, 698, { gain: 0.5, attack: 0.05 }); wobble(ac, o.frequency, t, 0.42, 11, 38); },
  angry(ac, out, t) {                       // a low chopped motor growl with a hiss on top: nothing else sounds like it
    const low = ac.createBiquadFilter(), chop = ac.createGain();
    low.type = 'lowpass'; low.frequency.value = 900; chop.gain.value = 0.65;
    low.connect(chop).connect(out);
    wobble(ac, chop.gain, t, 0.62, 31, 0.35, 'square');
    tone(ac, low, t, 0.6, 150, 82, { type: 'sawtooth', gain: 0.85, attack: 0.02, hold: 0.7 });
    const hi = tone(ac, low, t, 0.6, 157, 87, { type: 'square', gain: 0.4, attack: 0.02, hold: 0.7 });
    hi.addEventListener('ended', () => { low.disconnect(); chop.disconnect(); });
    noise(ac, out, t + 0.02, 0.45, 3800, 0.22);
  },
  dock(ac, out, t) { tone(ac, out, t, 0.3, 320, 960, { gain: 0.55, attack: 0.05 }); tone(ac, out, t + 0.28, 0.07, 1480, 1480, { type: 'triangle', gain: 0.5 }); },
  undock(ac, out, t) { tone(ac, out, t, 0.24, 900, 300, { gain: 0.45, attack: 0.02 }); },
  feed(ac, out, t) {
    tone(ac, out, t, 0.06, 540, 380, { type: 'square', gain: 0.28 });
    tone(ac, out, t + 0.09, 0.06, 600, 420, { type: 'square', gain: 0.28 });
    tone(ac, out, t + 0.19, 0.14, 1568, 2093, { gain: 0.55 });
  },
};

/* ---------------- the player ---------------- */
export function createSound({ base = 'assets/audio/' } = {}) {
  let ac = null, synthBus = null, fileBus = null, dead = false, quietUntil = 0, lastAny = 0;
  let on = false;
  try { on = localStorage.getItem(KEY) === 'on'; } catch { /* private mode: stays off */ }
  const files = new Map();        // name → AudioBuffer, or null when there is no usable file
  const loading = new Map();
  const last = {};
  const playing = new Set();
  const log = [];                 // ?debug only: what was played, and from where

  function load(name) {
    if (files.has(name) || loading.has(name) || !ac) return;
    const ctx = ac;
    loading.set(name, fetch(`${base}${name}.mp3`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((data) => ctx.decodeAudioData(data))
      .then((buf) => files.set(name, buf))
      .catch(() => files.set(name, null))            // missing or unreadable: the synth covers it
      .finally(() => loading.delete(name)));
  }

  /* must run inside a click / key press */
  function unlock() {
    if (dead || !on) return;
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      synthBus = ac.createGain(); synthBus.gain.value = SYNTH_VOLUME; synthBus.connect(ac.destination);
      fileBus = ac.createGain(); fileBus.gain.value = FILE_VOLUME; fileBus.connect(ac.destination);
      CUES.forEach(load);
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  }
  const gesture = () => unlock();
  addEventListener('pointerdown', gesture, { capture: true, passive: true });
  addEventListener('keydown', gesture, { capture: true });

  const busy = () => document.hidden || document.body.classList.contains('is-locked')
    || [...document.querySelectorAll('video')].some((v) => !v.paused && !v.muted && v.volume > 0);

  function play(name, { auto = false } = {}) {
    if (dead || !on || !ac || ac.state === 'closed' || !SYNTH[name]) return false;
    if (auto && prefersReducedMotion()) return false;
    const now = performance.now();
    if (now - (last[name] ?? -1e9) < (auto ? AUTO_GAP[name] : DIRECT_GAP)) return false;
    if (auto && (now < quietUntil || now - lastAny < ANY_GAP)) return false;
    if (busy()) return false;
    last[name] = lastAny = now;
    if (name === 'feed') quietUntil = now + 900;      // the tap's own "shy" reaction does not talk over it
    const buf = files.get(name);
    if (buf) {
      const src = ac.createBufferSource();
      src.buffer = buf; src.connect(fileBus);
      playing.add(src);
      src.onended = () => { src.disconnect(); playing.delete(src); };
      src.start();
    } else SYNTH[name](ac, synthBus, ac.currentTime + 0.01);
    log.push({ name, auto, from: buf ? 'file' : 'synth' });
    if (log.length > 60) log.shift();
    return true;
  }

  function setOn(value) {
    on = !!value;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* not remembered */ }
    if (on) unlock();
    else if (ac && ac.state === 'running') ac.suspend().catch(() => {});
  }

  function destroy() {
    dead = true;
    removeEventListener('pointerdown', gesture, { capture: true });
    removeEventListener('keydown', gesture, { capture: true });
    playing.forEach((s) => { try { s.stop(); } catch { /* already over */ } s.disconnect(); });
    playing.clear(); files.clear();
    if (synthBus) synthBus.disconnect();
    if (fileBus) fileBus.disconnect();
    if (ac && ac.state !== 'closed') ac.close().catch(() => {});
    ac = synthBus = fileBus = null;
  }

  const api = { play, setOn, destroy, get on() { return on; } };
  if (/[?&]debug\b/.test(location.search)) window.__morbitSound = Object.assign(api, { log, state: () => (ac ? ac.state : 'none') });
  return api;
}
