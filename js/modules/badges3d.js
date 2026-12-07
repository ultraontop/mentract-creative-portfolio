/* 02 — About me: Ps · Ai · Ae · Pr as 3D liquid-glass badges.
   Ported from adobe-3d-badges.js (ExtrudeGeometry rounded-rect body + chrome sides + physical glass face + CanvasTexture emblem),
   tuned to the Mentract palette: dark-blue glass faces, cream-white chrome, reflections lit in brand blue / cream / white; each
   app keeps its own letter colour and glow.

   Rendering: ONE transparent canvas spans the page width at the stage's height. Each frame it is cleared once and every badge is
   drawn into a small square viewport (scissor) centred on its HTML slot (.app__tile), with a straight-on camera, so there is no
   perspective skew and almost no fill cost. The slots are what slides in / out (CSS), so the badges simply follow them.

   Interaction (per slot): drag to spin (inertia, then it eases back to face front; touch works too), hover to boost the glow with
   a slight lift and tilt toward the pointer. A shine line sweeps one badge at a time, Ps → Ai → Ae → Pr, every 5 s.
   Nothing renders while the section is off-screen or the tab is hidden (visibleLoop). Physical "transmission" is off on purpose:
   on a transparent canvas it has nothing to refract and costs an extra render pass every frame. */
import * as THREE from 'three';
import { $, $$, clamp, damp, visibleLoop, observeSize, webglAvailable, prefersReducedMotion, pixelRatioFor } from './util.js';

const BADGES = [   // exact order: Photoshop, Illustrator, After Effects, Premiere Pro
  { id: 'ps', text: 'Ps', face: 0x0b1d44, stroke: 'rgba(88,196,255,.9)',  glow: '#31a8ff', bright: '#d4efff' },
  { id: 'ai', text: 'Ai', face: 0x101a3e, stroke: 'rgba(255,168,66,.9)',  glow: '#ff9a00', bright: '#ffe6c2' },
  { id: 'ae', text: 'Ae', face: 0x0e1848, stroke: 'rgba(176,148,255,.9)', glow: '#9999ff', bright: '#e2dcff' },
  { id: 'pr', text: 'Pr', face: 0x111b4c, stroke: 'rgba(214,132,255,.9)', glow: '#c77dff', bright: '#f0dcff' },
];
const SHINE_EVERY = 5;      // seconds between shines; each one goes to the next badge
const SHINE_DUR = 1.15;     // seconds a sweep takes
const SLOT_PAD = 1.75;      // the square a badge is drawn in, relative to its slot width (room for tilt + glow)
const FONT = '600 250px "SF UI Display", "SF Pro Display", Inter, -apple-system, sans-serif';

function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function emblemTexture(renderer, cfg, size = 512) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.strokeStyle = cfg.stroke; g.lineWidth = 10;
  const p = 46, r = 70;
  g.beginPath(); g.roundRect ? g.roundRect(p, p, size - 2 * p, size - 2 * p, r) : g.rect(p, p, size - 2 * p, size - 2 * p); g.stroke();
  g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = cfg.glow; g.shadowBlur = 40; g.fillStyle = cfg.glow; g.fillText(cfg.text, size / 2, size / 2 + 12);
  g.shadowBlur = 0; g.fillStyle = cfg.bright; g.fillText(cfg.text, size / 2, size / 2 + 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}

function haloTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* reflections: a small room lit in the brand colours, pre-filtered once (no extra files needed) */
function brandEnvironment(renderer) {
  const room = new THREE.Scene();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const wall = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0x0a183b, side: THREE.BackSide }));
  wall.scale.setScalar(12); room.add(wall);
  const panel = (hex, k, pos, scale) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }));
    m.position.set(...pos); m.scale.set(...scale); room.add(m);
  };
  panel(0xffffff, 6, [0, 5.5, 0], [6, .1, 6]);      // white key above
  panel(0xf4e0c1, 4, [5.5, 1, -1], [.1, 4, 5]);     // cream side
  panel(0x3e8bff, 5, [-5.5, 0, 1], [.1, 4, 5]);     // brand blue side
  panel(0xffffff, 2, [0, 1, -5.5], [8, 2.5, .1]);   // soft back strip
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(room, 0.035).texture;
  pm.dispose(); box.dispose();
  return env;
}

const SHINE_VS = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SHINE_FS = /* glsl */`
  uniform float uP; uniform float uA; varying vec2 vUv;
  float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float inside = 1.0 - smoothstep(-0.02, 0.02, sdRound(p, vec2(1.0), 0.46));
    float d = p.x * 0.55 + p.y;                       // diagonal line, top-left → bottom-right sweep
    float c = mix(-1.9, 1.9, uP);
    float band = exp(-pow((d - c) / 0.16, 2.0)) * 0.35 + exp(-pow((d - c) / 0.035, 2.0)) * 0.95;
    float a = band * inside * uA;
    gl_FragColor = vec4(vec3(1.0, 0.98, 0.94) * a, a);
  }`;

export async function initBadges(visual) {
  const canvas = $('.about__3d', visual), list = $('.about__apps', visual);
  if (!canvas || !list || !webglAvailable()) return null;
  const slots = $$('.app', list).map((li) => ({ li, tile: $('.app__tile', li) }));
  if (slots.length !== BADGES.length) return null;

  // the emblem letters use the site font: wait for it so the textures are drawn in SF UI Display / Inter, not a fallback
  try { await Promise.race([document.fonts.load(FONT), new Promise((r) => setTimeout(r, 1500))]); } catch { /* draw with what is there */ }

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: (window.devicePixelRatio || 1) < 1.5, powerPreference: 'high-performance' }); }
  catch (e) { console.warn('[badges3d] WebGL unavailable', e); return null; }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  scene.environment = brandEnvironment(renderer);
  scene.add(new THREE.AmbientLight(0xffffff, 0.9));
  const l1 = new THREE.PointLight(0x3e8bff, 50, 0, 2); l1.position.set(-6, 3, 5); scene.add(l1);
  const l2 = new THREE.PointLight(0xf4e0c1, 45, 0, 2); l2.position.set(6, -2, 5); scene.add(l2);
  const l3 = new THREE.PointLight(0xffffff, 35, 0, 2); l3.position.set(0, 4, -3); scene.add(l3);

  // straight-on camera; the badge (≈2.16 units wide) fills 1 / SLOT_PAD of the square it is drawn in
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, (2.16 * SLOT_PAD) / (2 * Math.tan(THREE.MathUtils.degToRad(15))));

  const depth = 0.36, bevelT = 0.09, bevelS = 0.08;
  const body = new THREE.ExtrudeGeometry(roundedRect(2, 2, 0.46), { depth, bevelEnabled: true, bevelThickness: bevelT, bevelSize: bevelS, bevelSegments: 8, curveSegments: 28 });
  body.center();
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xf1e6d4, metalness: 1, roughness: 0.16, clearcoat: 1, envMapIntensity: 1.25 });
  const plane = new THREE.PlaneGeometry(1.9, 1.9), shinePlane = new THREE.PlaneGeometry(2, 2), haloPlane = new THREE.PlaneGeometry(3.5, 3.5);   // fades out inside the badge's square
  const halo = haloTexture();
  const front = depth / 2 + bevelT + 0.002;

  const badges = BADGES.map((cfg, i) => {
    const g = new THREE.Group();
    const faceMat = new THREE.MeshPhysicalMaterial({
      color: cfg.face, metalness: 0.25, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04,
      iridescence: 0.35, envMapIntensity: 1.6, emissive: new THREE.Color(cfg.glow), emissiveIntensity: 0,
    });
    g.add(new THREE.Mesh(body, [faceMat, chrome]));
    const emblemMat = new THREE.MeshBasicMaterial({ map: emblemTexture(renderer, cfg), transparent: true, toneMapped: false, depthWrite: false });
    const f = new THREE.Mesh(plane, emblemMat); f.position.z = front;
    const b = f.clone(); b.position.z = -front; b.rotation.y = Math.PI;
    const shineMat = new THREE.ShaderMaterial({ uniforms: { uP: { value: 0 }, uA: { value: 0 } }, vertexShader: SHINE_VS, fragmentShader: SHINE_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const shine = new THREE.Mesh(shinePlane, shineMat); shine.position.z = front + 0.003;
    const haloMat = new THREE.MeshBasicMaterial({ map: halo, color: new THREE.Color(cfg.glow), transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const glow = new THREE.Mesh(haloPlane, haloMat); glow.position.z = -0.45;
    g.add(glow, f, b, shine);
    g.visible = false;
    scene.add(g);
    return { cfg, g, faceMat, emblemMat, shineMat, haloMat, slot: slots[i], i,
      hover: 0, hoverT: 0, tx: 0, ty: 0, txT: 0, tyT: 0, rotY: 0, rotX: 0, vY: 0, vX: 0, dragging: false, rect: null };
  });

  /* ---------- pointer: hover glow + tilt, drag to spin (each slot is the handle for its badge) ---------- */
  badges.forEach((bd) => {
    const el = bd.slot.tile;
    let lx = 0, ly = 0, lt = 0;
    const local = (e) => { const r = el.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1]; };
    el.addEventListener('pointerenter', () => { bd.hoverT = 1; });
    el.addEventListener('pointerleave', () => { if (!bd.dragging) { bd.hoverT = 0; bd.txT = bd.tyT = 0; } });
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      bd.dragging = true; bd.hoverT = 1;
      try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      lx = e.clientX; ly = e.clientY; lt = performance.now(); bd.vY = bd.vX = 0;
    });
    el.addEventListener('pointermove', (e) => {
      if (bd.dragging) {
        const now = performance.now(), dt = Math.max(8, now - lt) / 1000;
        const dx = (e.clientX - lx) * 0.014, dy = (e.clientY - ly) * 0.01;
        bd.rotY += dx; bd.rotX = clamp(bd.rotX + dy, -0.9, 0.9);
        bd.vY = clamp(dx / dt, -12, 12); bd.vX = clamp(dy / dt, -6, 6);   // a hard flick spins, but never wildly
        lx = e.clientX; ly = e.clientY; lt = now;
      } else {
        const [nx, ny] = local(e); bd.txT = nx; bd.tyT = ny;
      }
    });
    const up = (e) => {
      if (!bd.dragging) return;
      bd.dragging = false;
      if (performance.now() - lt > 90) { bd.vY = bd.vX = 0; }          // the pointer had stopped: no fling
      if (e.type === 'pointercancel' || !el.matches(':hover')) { bd.hoverT = 0; bd.txT = bd.tyT = 0; }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  });

  /* ---------- sizing: the canvas spans the page width, so badges can slide in from the screen edges ---------- */
  let cw = 1, ch = 1;
  const resize = () => {
    const vr = visual.getBoundingClientRect(), docW = document.documentElement.clientWidth;
    canvas.style.left = `${-vr.left}px`; canvas.style.width = `${docW}px`;
    cw = docW; ch = Math.max(1, Math.round(canvas.getBoundingClientRect().height));
    renderer.setPixelRatio(pixelRatioFor(cw, ch, { budget: 1.6e6 }));
    renderer.setSize(cw, ch, false);
  };
  observeSize(visual, resize);
  addEventListener('resize', resize, { passive: true });
  resize();

  const calm = prefersReducedMotion();
  const halfPi = Math.PI;

  const loop = visibleLoop(visual, (dt, t) => {
    const cr = canvas.getBoundingClientRect();
    // which badge shines now: one at a time, Ps → Ai → Ae → Pr, a new one every SHINE_EVERY seconds
    const k = Math.floor(t / SHINE_EVERY), phase = t - k * SHINE_EVERY, shiner = k % badges.length;

    renderer.setScissorTest(false); renderer.clear();
    renderer.setScissorTest(true);

    badges.forEach((bd) => {
      const r = bd.slot.tile.getBoundingClientRect();
      const size = r.width * SLOT_PAD, cx = r.left - cr.left + r.width / 2, cy = r.top - cr.top + r.height / 2;
      const x = cx - size / 2, y = ch - (cy + size / 2);
      if (r.width < 4 || x > cw || x + size < 0 || y > ch || y + size < 0) return;   // off the canvas (slid out): skip

      // ease hover / tilt, spin with inertia, then settle back to face front (front or back emblem, whichever is nearer)
      bd.hover = damp(bd.hover, bd.hoverT, 9, dt);
      bd.tx = damp(bd.tx, bd.txT, 8, dt); bd.ty = damp(bd.ty, bd.tyT, 8, dt);
      if (!bd.dragging) {
        bd.rotY += bd.vY * dt; bd.rotX += bd.vX * dt;
        bd.vY *= Math.exp(-dt * 2.6); bd.vX *= Math.exp(-dt * 3.2);
        if (Math.abs(bd.vY) < 0.6) bd.rotY = damp(bd.rotY, Math.round(bd.rotY / halfPi) * halfPi, 2.6, dt);
        if (Math.abs(bd.vX) < 0.6) bd.rotX = damp(bd.rotX, 0, 3, dt);
        bd.rotX = clamp(bd.rotX, -0.9, 0.9);
      }
      const sway = calm ? 0 : Math.sin(t * 0.8 + bd.i) * 0.28, bob = calm ? 0 : Math.sin(t * 1.4 + bd.i * 1.2) * 0.07;
      bd.g.rotation.set(bd.rotX + bd.ty * 0.32, sway + bd.rotY + bd.tx * 0.38, 0);
      bd.g.position.y = bob;
      bd.g.scale.setScalar(1 + bd.hover * 0.08);
      bd.faceMat.emissiveIntensity = bd.hover * 0.38;
      bd.emblemMat.color.setScalar(1 + bd.hover * 0.55);
      bd.haloMat.opacity = 0.28 + bd.hover * 0.6;

      const sp = !calm && bd.i === shiner && phase < SHINE_DUR ? phase / SHINE_DUR : -1;
      bd.shineMat.uniforms.uP.value = sp < 0 ? 0 : sp;
      bd.shineMat.uniforms.uA.value = sp < 0 ? 0 : Math.sin(Math.PI * sp);

      badges.forEach((o) => { o.g.visible = o === bd; });
      renderer.setViewport(x, y, size, size);
      renderer.setScissor(x, y, size, size);
      renderer.render(scene, camera);
    });
  });

  list.classList.add('has-3d');
  if (/[?&]debug\b/.test(location.search)) {
    window.__badges = { stats: () => ({ calls: renderer.info.render.calls, pixelRatio: renderer.getPixelRatio(), size: [cw, ch], running: loop.running }),
      state: () => badges.map((b) => ({ id: b.cfg.id, hover: +b.hover.toFixed(2), rotY: +b.rotY.toFixed(2), vY: +b.vY.toFixed(2), shine: +b.shineMat.uniforms.uA.value.toFixed(2) })) };
  }
  return { loop };
}
