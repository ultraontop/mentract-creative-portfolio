/* 08 — Six real 3D iPhones (GLB), one per App UI artboard, on a repeating choreography:
     ENTER     the six phones glide in from both sides and gather into a fanned stack in the middle
     FAN OUT   they slide apart into a row (desktop) or a 3 × 2 grid (narrow screens) to show every artboard
     SHOWCASE  each phone in turn lifts forward while its name shows in the readout
     CONVERGE  they slide back together into the stack …
     ROTATE    … which makes one clean turn
     DISPERSE  then they spread outward past both sides of the stage — and the loop re-enters from there, seamlessly
   Every pose is computed directly from the timeline (no accumulated state), so there are no frame jumps; nothing ever
   travels downward or out of the bottom of the stage. Screens show the original Artboard 1–6 PNGs, windowed so the
   artboards' lilac frame never shows on the glass. Click a phone to bring it forward (the loop pauses for a few seconds). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { ARTBOARDS, PHONE_MODEL } from '../config.js';
import { clamp, damp, lerp, trackPointer, observeSize, visibleLoop, webglAvailable, isCoarse, prefersReducedMotion, pixelRatioFor } from './util.js';

/* ---------- timeline (seconds) ---------- */
const TL = {
  enter: [0, 1.75], gather: [1.75, 2.2], fan: [2.2, 3.5], show: [3.5, 6.5], step: 0.5,
  converge: [6.5, 7.7], rotate: [7.7, 8.7], disperse: [8.7, 10.1], loop: 10.35,
};
const PHASES = [
  ['Enter', TL.enter[0]], ['Gather', TL.gather[0]], ['Fan out', TL.fan[0]], ['Showcase', TL.show[0]],
  ['Converge', TL.converge[0]], ['Rotate', TL.rotate[0]], ['Disperse', TL.disperse[0]],
];
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const E = {
  io: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - ((-2 * t + 2) ** 3) / 2),
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t ** 3,
  sine: (t) => 0.5 - Math.cos(Math.PI * t) / 2,
};
const TAU = Math.PI * 2;

/* order of the phones front → back in the stack. Inner phones sit in front both in the stack and in the row,
   so no two phones ever pass through each other while they fan out or gather back in. */
const STACK_RANK = [4, 2, 0, 1, 3, 5];
const SIDE = [-1, -1, -1, 1, 1, 1];             // artboards 1–3 go left, 4–6 go right
const OUT_RANK = [2, 1, 0, 0, 1, 2];            // 0 = innermost on its side

/* Bake every visible part of the phone model into one mesh per material (transforms applied), keeping the screen apart so
   each phone can show its own artboard. Cuts ~55 draw calls per phone to roughly the number of materials. Returns null
   (and the caller keeps the original model) if anything doesn't merge cleanly. */
function bakeByMaterial(root, model, screenMesh) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const groups = new Map();
  let screen = null, ok = true;
  model.traverse((o) => {
    if (!o.isMesh || !o.visible || !ok) return;
    let g = o.geometry.clone();
    m.multiplyMatrices(inv, o.matrixWorld);
    g.applyMatrix4(m);
    if (m.determinant() < 0) {                       // mirrored part: flip the triangle winding back
      if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
      else for (const attr of Object.values(g.attributes)) {   // non-indexed: swap the 2nd and 3rd vertex of every triangle
        const a = attr.array, s = attr.itemSize;
        for (let v = 0; v < attr.count; v += 3) for (let c = 0; c < s; c++) { const t = a[(v + 1) * s + c]; a[(v + 1) * s + c] = a[(v + 2) * s + c]; a[(v + 2) * s + c] = t; }
      }
    }
    for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
    if (o === screenMesh) { screen = new THREE.Mesh(g, o.material); screen.userData.screen = true; return; }
    if (Array.isArray(o.material)) { ok = false; return; }
    const key = `${o.material.uuid}|${g.index ? 'i' : 'n'}|${Object.keys(g.attributes).sort().join(',')}`;
    if (!groups.has(key)) groups.set(key, { mat: o.material, list: [] });
    groups.get(key).list.push(g);
  });
  if (!ok || !screen) return null;
  const out = new THREE.Group();
  for (const { mat, list } of groups.values()) {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list);
    if (!merged) return null;
    out.add(new THREE.Mesh(merged, mat));
  }
  out.add(screen);
  return out;
}

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export async function initPhones(stage, canvas, nameEl, fallbackEl, hud) {
  const n = ARTBOARDS.length;
  const reduce = prefersReducedMotion();
  let shownName = -1;
  const setName = (i) => {
    if (i === shownName) return;
    shownName = i;
    nameEl.textContent = `${String(ARTBOARDS[i].n).padStart(2, '0')} — ${ARTBOARDS[i].title}`;
  };
  setName(0);

  /* ---------- fallback (no WebGL / model failure) ---------- */
  const useFallback = () => {
    canvas.hidden = true; fallbackEl.hidden = false; hud.phase.textContent = '';
    fallbackEl.innerHTML = ARTBOARDS.slice(0, 3).map((a) => `<img src="${a.thumb}" alt="${a.title} screen">`).join('');
    return { kind: 'fallback' };
  };
  if (!webglAvailable()) return useFallback();

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: (window.devicePixelRatio || 1) < 1.5, alpha: true, powerPreference: 'high-performance' }); }
  catch { return useFallback(); }
  renderer.setPixelRatio(pixelRatioFor(innerWidth, innerHeight * 0.8, { budget: 2.2e6 }));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(-3, 4, 5); scene.add(key);
  const rimB = new THREE.PointLight(0x3e8bff, 18, 16, 2); rimB.position.set(4.5, 1, -2); scene.add(rimB);
  const rimC = new THREE.PointLight(0xf4e0c1, 11, 16, 2); rimC.position.set(-4.5, -1.5, 1); scene.add(rimC);
  scene.add(new THREE.AmbientLight(0xffffff, 0.15));

  const FOV = 30;
  const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
  camera.position.set(0, 0, 7);
  const rig = new THREE.Group(); scene.add(rig);

  /* ---------- screen textures: the ORIGINAL artboards, untouched ----------
     Small thumbnails show instantly; the full-resolution PNGs stream in one by one and replace them. */
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const loader = new THREE.TextureLoader();
  const tex = await Promise.all(ARTBOARDS.map((a) => new Promise((res) => loader.load(a.thumb, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = maxAniso; res(t);
  }, undefined, () => res(null)))));
  if (tex.some((t) => !t)) return useFallback();

  /* ---------- the phone (GLB), prepared once and then cloned six times ---------- */
  let gltf;
  try { gltf = await new GLTFLoader().loadAsync(PHONE_MODEL); }
  catch (e) { console.error('[phone glb]', e); return useFallback(); }

  const model = gltf.scene;
  model.rotation.y = Math.PI;                       // the file's front faces −Z
  const template = new THREE.Group(); template.add(model);
  template.updateMatrixWorld(true);

  // the glass/screen mesh is the one with the emissive-texture material
  let screenMesh = null;
  model.traverse((o) => { if (o.isMesh && o.material && o.material.emissiveMap && o.material.name === 'LfWiOZjiVQKBzDS') screenMesh = o; });
  if (!screenMesh) { console.error('screen mesh not found'); return useFallback(); }
  const sSize = new THREE.Box3().setFromObject(screenMesh).getSize(new THREE.Vector3());
  // drop stray geometry far larger than the phone itself (helper / shadow meshes in the file)
  model.traverse((o) => {
    if (!o.isMesh) return;
    const b = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    if (b.x > sSize.x * 1.6 || b.z > sSize.x * 1.2 || b.y > sSize.y * 1.4) o.visible = false;
  });
  const box = new THREE.Box3();
  model.traverse((o) => { if (o.isMesh && o.visible) box.expandByObject(o); });
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const PH = 2.1;                                   // phone height in world units
  const s = PH / size.y;
  model.position.sub(center);
  template.scale.setScalar(s);
  const PW = size.x * s;                            // phone width in world units
  const templateScreenMat = screenMesh.material;
  const baked = bakeByMaterial(template, model, screenMesh);
  if (baked) { template.remove(model); template.add(baked); }

  // The model's wallpaper UV covers only the centre strip u∈[0.2695, 0.7305] of a square texture, and is mirrored.
  // Each artboard is the dark app panel on a lilac frame; the glass shows a crop window of the untouched PNG (same pixels,
  // uniform scale) that sits inside that frame, so no lilac strip shows at the edges.
  const GLASS = 0.4594, AW = 1000, AH = 2048;
  const WIN_Y = [[196, 2026], ...Array(5).fill([40, 2008])];   // artboard 1 has a tall lilac header; 2–6 a thin frame
  const windowed = (t, i) => {
    const [y0, y1] = WIN_Y[i], h = y1 - y0, w = h * GLASS;
    const sx0 = (AW - w) / 2 / AW, dx = w / AW, sy0 = y0 / AH, dy = h / AH;
    const c = t.clone(); c.wrapS = THREE.ClampToEdgeWrapping;
    c.repeat.set(-dx / 0.4609, dy); c.offset.set(sx0 + (dx * 0.7305) / 0.4609, sy0); c.needsUpdate = true; return c;
  };
  const phoneTex = tex.map(windowed);
  phoneTex.forEach((c) => renderer.initTexture(c));

  /* ---------- six phones ----------
     With the model baked, every body material is drawn ONCE for all six phones (an InstancedMesh per material, one instance
     per phone), and only the screens — each showing its own artboard — are separate meshes: ~40 draw calls instead of ~330. */
  const bodyMatrix = new THREE.Matrix4().makeScale(s, s, s);       // template scale, applied to every instance
  const instanced = baked ? baked.children.filter((c) => !c.userData.screen).map((c) => {
    const im = new THREE.InstancedMesh(c.geometry, c.material, n);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;                                        // instances move far apart; the bounds would be stale
    rig.add(im);
    return im;
  }) : [];
  const screenGeo = baked ? baked.children.find((c) => c.userData.screen).geometry : null;
  const phones = ARTBOARDS.map((a, i) => {
    const mat = templateScreenMat.clone();
    mat.emissive = new THREE.Color(0xffffff); mat.emissiveIntensity = 1; mat.toneMapped = false;
    mat.color = new THREE.Color(0x000000); mat.emissiveMap = phoneTex[i];
    let body;
    if (baked) { body = new THREE.Mesh(screenGeo, mat); body.scale.setScalar(s); }
    else {                                                           // fallback: full clone per phone
      body = template.clone(true);
      body.traverse((o) => { if (o.isMesh && (o.material === templateScreenMat || o.userData.screen)) o.material = mat; });
    }
    const g = new THREE.Group(); g.add(body); g.userData.idx = i;
    rig.add(g);
    return { g, mat, i, glow: 1, lift: 0, q: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 } };
  });

  /* Full-resolution originals stream in one at a time. A GPU texture can't change size in place, so each original becomes
     a NEW texture that replaces the thumbnail on its phone; the thumbnail is then freed. Uploaded right away, never mid-move. */
  (async () => {
    for (let i = 0; i < n; i++) {
      try {
        const full = await loader.loadAsync(ARTBOARDS[i].src);
        full.colorSpace = THREE.SRGBColorSpace; full.flipY = false; full.anisotropy = maxAniso;
        const oldTex = tex[i], oldPhone = phoneTex[i];
        tex[i] = full; phoneTex[i] = windowed(full, i);
        phones[i].mat.emissiveMap = phoneTex[i];
        renderer.initTexture(phoneTex[i]);
        oldTex.dispose(); oldPhone.dispose();
      } catch (e) { console.warn('artboard load', i, e); }
      await new Promise((r) => setTimeout(r, 120));
    }
  })();

  const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.9), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0 }));
  blob.rotation.x = -Math.PI / 2; scene.add(blob);

  /* ---------- layout: a row of six on wide stages, a 3 × 2 grid on narrow ones ---------- */
  const L = { grid: false, sc: 1, d: 1.2, dy: 2.4, halfW: 4, camZ: 7 };
  const layout = (w, h) => {
    renderer.setPixelRatio(pixelRatioFor(w, h, { budget: 2.2e6 }));
    renderer.setSize(w, h, false);
    L.top = stage.getBoundingClientRect().top + scrollY; L.h = h;
    const aspect = w / h; camera.aspect = aspect;
    L.grid = aspect < 1.05;
    let visH;
    if (L.grid) {
      L.d = PW * 1.12; L.dy = PH * 1.1;
      const gw = 2 * L.d + PW, gh = L.dy + PH;
      visH = Math.max(gh / 0.78, gw / 0.9 / aspect);   // leaves room for the phase / name readouts
    } else {
      L.d = PW * 1.14;
      const rw = 5 * L.d + PW;
      visH = Math.max(PH / 0.6, rw / 0.9 / aspect);
    }
    L.camZ = visH / 2 / TAN;                         // framing for the spread-out row / grid
    L.camZNear = Math.min(L.camZ, Math.max(PH / 0.6, (PW * 1.6) / 0.9 / aspect) / 2 / TAN);   // closer framing for the gathered stack
    camera.position.z = L.camZ;
    camera.updateProjectionMatrix();
    L.aspect = aspect;
  };
  observeSize(stage, layout);
  // x at which a phone at depth z is fully outside the stage, with a margin
  const offX = (z) => (L.camZ - z) * TAN * L.aspect + PW * 0.9;

  /* ---------- the three key poses each phone moves between ---------- */
  const pose = () => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 });
  const P = { stack: [], row: [], out: [] };
  const buildPoses = () => {
    for (let i = 0; i < n; i++) {
      const k = STACK_RANK[i], o = i - 2.5;
      // fanned stack: a hand of cards, slightly offset so every phone's edge peeks out
      P.stack[i] = { ...pose(), x: o * 0.055, y: 0, z: -k * 0.14, rz: -o * 0.035, ry: o * 0.02 };
      if (L.grid) {
        const col = i % 3, rowI = Math.floor(i / 3), c = col - 1;
        P.row[i] = { ...pose(), x: c * L.d, y: (0.5 - rowI) * L.dy + 0.1, z: -Math.abs(c) * 0.18, ry: -c * 0.22 };
      } else {
        P.row[i] = { ...pose(), x: o * L.d, y: 0, z: -(o * o) * 0.055, ry: -o * 0.11 };
      }
      // dispersed: past both sides of the stage, a little deeper, turned to face outward; never below the stage
      const r = OUT_RANK[i], zOut = -1.1 - r * 0.35;
      P.out[i] = { ...pose(), x: SIDE[i] * (offX(zOut) + r * 0.6), y: (r - 1) * 0.28, z: zOut, ry: SIDE[i] * 0.85, rz: -SIDE[i] * 0.08 };
    }
  };
  // blends two poses into a reusable scratch object (no allocations inside the render loop)
  const mixInto = (o, a, b, t) => {
    o.x = lerp(a.x, b.x, t); o.y = lerp(a.y, b.y, t); o.z = lerp(a.z, b.z, t);
    o.rx = lerp(a.rx, b.rx, t); o.ry = lerp(a.ry, b.ry, t); o.rz = lerp(a.rz, b.rz, t); o.s = lerp(a.s, b.s, t);
    return o;
  };

  /* ---------- state + interaction ---------- */
  let ct = 0, frozenUntil = 0, focus = -1;
  const select = (i) => {
    focus = (i + n) % n;
    ct = TL.show[0] + focus * TL.step + TL.step / 2;  // park in the showcase with this phone lifted
    frozenUntil = performance.now() + 7000;
  };

  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const drag = { yaw: 0, pitch: 0, vYaw: 0, moved: 0, down: false, last: 0 };
  const ptr = trackPointer(stage, {
    onDown: () => { drag.down = true; drag.moved = 0; drag.last = performance.now(); },
    onDrag: (p) => { drag.moved += Math.abs(p.dx) + Math.abs(p.dy); drag.yaw += p.dx * 0.006; drag.pitch = clamp(drag.pitch + p.dy * 0.004, -0.45, 0.45); drag.vYaw = p.vx * 0.006 * 60; drag.last = performance.now(); },
    onUp: (_, e) => {
      drag.down = false;
      if (drag.moved > 6) return;
      const r = stage.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects([...phones.map((p) => p.g), ...instanced], true)[0];
      if (!hit) return;
      if (hit.object.isInstancedMesh && hit.instanceId !== undefined) { select(hit.instanceId); return; }
      let o = hit.object; while (o && o.userData.idx === undefined) o = o.parent;
      if (o) select(o.userData.idx);
    },
  });
  // scroll tilt: computed from the cached stage position (re-measured now and then, since content above can change height)
  let scrollP = 0.5, remeasure = 0;
  const readScroll = () => { scrollP = clamp((innerHeight - (L.top - scrollY)) / (innerHeight + (L.h || 1)), 0, 1); };

  /* ---------- the loop ---------- */
  let phaseName = '', lastLayout = '', camDolly = 1;
  const instM = new THREE.Matrix4();                               // reused every frame
  const driver = visibleLoop(stage, (dt, t) => {
    const now = performance.now();
    const frozen = now < frozenUntil;
    if (!frozen) focus = -1;
    if (!frozen && !(ptr.inside && ptr.down)) ct += dt * (reduce ? 0.5 : 1);
    if (ct >= TL.loop) ct -= TL.loop;

    if (++remeasure % 90 === 0) L.top = stage.getBoundingClientRect().top + scrollY;
    readScroll();
    const lk = `${L.grid}|${L.d.toFixed(3)}|${L.camZ.toFixed(3)}|${(L.aspect || 0).toFixed(3)}`;
    if (lk !== lastLayout) { lastLayout = lk; buildPoses(); }

    // which phone is lifted in the showcase
    const showing = ct >= TL.show[0] && ct < TL.show[1];
    const active = showing ? (focus >= 0 ? focus : Math.min(n - 1, Math.floor((ct - TL.show[0]) / TL.step))) : -1;
    if (active >= 0) setName(active);

    // one clean turn of the gathered stack
    const turn = E.io(seg(ct, TL.rotate[0], TL.rotate[1])) * TAU * (ct < TL.disperse[0] ? 1 : 0);

    let rowness = 0, gathered = 0;
    phones.forEach((p) => {
      const i = p.i, k = STACK_RANK[i], r = OUT_RANK[i];
      let q;
      if (ct < TL.enter[1]) {                                     // enter: outer phones lead, inner ones follow
        const st = TL.enter[0] + r * 0.12 + (SIDE[i] > 0 ? 0.05 : 0);
        q = mixInto(p.q, P.out[i], P.stack[i], E.out(seg(ct, st, st + 1.3)));
      } else if (ct < TL.fan[0]) {
        q = P.stack[i];
      } else if (ct < TL.show[0]) {                               // fan out: front (inner) phones lead
        const st = TL.fan[0] + k * 0.035;
        q = mixInto(p.q, P.stack[i], P.row[i], E.io(seg(ct, st, st + 1.1)));
      } else if (ct < TL.converge[0]) {
        q = P.row[i];
      } else if (ct < TL.rotate[0]) {                            // converge: outer phones lead back in
        const st = TL.converge[0] + (2 - r) * 0.06;
        q = mixInto(p.q, P.row[i], P.stack[i], E.io(seg(ct, st, st + 1.05)));
      } else if (ct < TL.disperse[0]) {
        q = P.stack[i];
      } else {                                                    // disperse: front phones leave last
        const st = TL.disperse[0] + (2 - r) * 0.1;
        q = mixInto(p.q, P.stack[i], P.out[i], E.in(seg(ct, st, st + 1.15)));
      }
      // showcase lift (smoothed so it eases between phones)
      p.lift = damp(p.lift, i === active ? 1 : 0, 9, dt);
      p.glow = damp(p.glow, active < 0 || i === active ? 1 : 0.72, 7, dt);
      p.mat.emissiveIntensity = p.glow;

      const bob = Math.sin(t * 0.9 + i * 0.7) * 0.025;
      p.g.position.set(q.x, q.y + bob + p.lift * 0.14, q.z + p.lift * 0.35);
      p.g.rotation.set(q.rx, q.ry * (1 - p.lift) + turn, q.rz);
      p.g.scale.setScalar(q.s * (1 + p.lift * 0.05));
      if (instanced.length) {                                    // move this phone's body instance with it
        p.g.updateMatrix();
        instM.multiplyMatrices(p.g.matrix, bodyMatrix);
        for (let j = 0; j < instanced.length; j++) instanced[j].setMatrixAt(i, instM);
      }
      // how far this phone has travelled from the stack towards its row / grid slot (0 = stacked, 1 = spread or beyond)
      const dr = Math.hypot(P.row[i].x - P.stack[i].x, P.row[i].y - P.stack[i].y) || 1;
      rowness += Math.min(1, Math.hypot(q.x - P.stack[i].x, q.y - P.stack[i].y) / dr) / n;
      gathered += (1 - clamp(Math.abs(q.x) / (offX(0) * 0.6), 0, 1)) / n;
    });
    camDolly = damp(camDolly, E.sine(clamp(rowness * 1.15, 0, 1)), 6, dt);
    camera.position.z = lerp(L.camZNear || L.camZ, L.camZ, camDolly);
    for (let j = 0; j < instanced.length; j++) instanced[j].instanceMatrix.needsUpdate = true;
    const bottom = L.grid ? -(L.dy / 2 + PH / 2) : -PH / 2;
    blob.position.set(0, bottom - 0.12, -0.4);
    blob.scale.set(1 + rowness * (L.grid ? 0.6 : 2.4), 1, 1);
    blob.material.opacity = 0.55 * gathered;

    /* rig orientation: pointer tilt + scroll tilt + drag orbit that springs home */
    if (!drag.down) {
      drag.yaw += drag.vYaw * dt; drag.vYaw = damp(drag.vYaw, 0, 3, dt);
      if (now - drag.last > 1200) { drag.yaw = damp(drag.yaw, 0, 1.4, dt); drag.pitch = damp(drag.pitch, 0, 1.4, dt); }
    }
    const tx = ptr.inside ? ptr.nx : Math.sin(t * 0.45) * 0.16, ty = ptr.inside ? ptr.ny : 0;
    rig.rotation.y = damp(rig.rotation.y, tx * 0.22 + drag.yaw + (scrollP - 0.5) * 0.35, 5, dt);
    rig.rotation.x = damp(rig.rotation.x, -ty * 0.12 + drag.pitch + (scrollP - 0.5) * -0.22, 5, dt);

    /* HUD */
    let name = 'Explore';
    if (!frozen) PHASES.forEach(([p, at], i) => { if (ct >= at) name = `${String(i + 1).padStart(2, '0')} · ${p}`; });
    if (name !== phaseName) { phaseName = name; hud.phase.textContent = name; }

    renderer.render(scene, camera);
  });

  // test hook: ?debug lets you scrub the choreography from the console — window.__phone.seek(4.2)
  if (/[?&]debug\b/.test(location.search)) window.__phone = { seek: (v) => { ct = v; frozenUntil = performance.now() + 60000; }, play: () => { frozenUntil = 0; }, stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, pixelRatio: renderer.getPixelRatio() }) };

  return { kind: 'webgl', select, driver };
}
