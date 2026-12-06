/* 08 — Real 3D iPhone (GLB) + repeating choreography:
   RISE → FAN OUT (3 left / 3 right) → HOLD → MERGE → ROTATE (~2 s per turn) → EXIT → repeat.
   The screen shows the original Artboard 1–6 PNGs, windowed so the artboards' lilac frame doesn't show on the glass. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { ARTBOARDS, PHONE_MODEL } from '../config.js';
import { clamp, damp, lerp, trackPointer, observeSize, visibleLoop, webglAvailable, isCoarse, prefersReducedMotion } from './util.js';

/* ---------- timeline (seconds) ---------- */
const TL = {
  rise: [0, 1.4], fan: [1.2, 3.0], hold: [3.0, 4.4], merge: [4.4, 5.4],
  rotate: [5.4, 9.4], turn: 2.0, exit: [9.4, 10.4], loop: 10.7,
};
const PHASES = [
  ['Rise', 0], ['Fan out', 1.2], ['Hold', 3.0], ['Merge', 4.4], ['Rotate', 5.4], ['Exit', 9.4],
];
const seg = (t, [a, b]) => clamp((t - a) / (b - a), 0, 1);
const E = {
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t ** 3,
  io: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - ((-2 * t + 2) ** 3) / 2),
  expo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
};

/* ---------- continuous turn profile ----------
   Velocity ramps up, cruises, ramps down — one smooth curve for both turns, so the phone never stops between them. */
const TAU = Math.PI * 2;
const ROT = { T: TL.rotate[1] - TL.rotate[0], turns: 2, ramp: 0.9 };
function rotAngle(local) {
  const { T, turns, ramp: r } = ROT, total = turns * TAU, w = total / (T - r);
  if (local <= 0) return 0;
  if (local >= T) return total;
  if (local < r) return (w * local * local) / (2 * r);
  if (local > T - r) return total - (w * (T - local) * (T - local)) / (2 * r);
  return w * (r / 2 + (local - r));
}

/* ---------- geometry helpers ---------- */
const SCREEN_W = 0.95, SCREEN_H = SCREEN_W / 0.4594;   // matches the model's glass aspect
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
function cardGeo(w, h, r, uv = true) {
  const g = new THREE.ShapeGeometry(roundedRect(w, h, r), 14);
  if (uv) {
    const p = g.attributes.position, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) / w + 0.5, 1 - (p.getY(i) / h + 0.5));
    t.needsUpdate = true;
  }
  return g;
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
  let lead = 0;                // screen currently chosen
  let shown = 0;               // screen currently on the phone (swaps at the half-turn)

  /* ---------- readout (works with or without WebGL) ---------- */
  const syncUi = () => {
    nameEl.textContent = `${String(ARTBOARDS[lead].n).padStart(2, '0')} — ${ARTBOARDS[lead].title}`;
  };
  syncUi();

  let select = () => {};

  /* ---------- fallback (no WebGL / model failure) ---------- */
  const useFallback = () => {
    canvas.hidden = true; fallbackEl.hidden = false; hud.phase.textContent = '';
    const paint = () => { fallbackEl.innerHTML = [lead - 1, lead, lead + 1].map((i) => ARTBOARDS[(i + n) % n]).map((a) => `<img src="${a.thumb}" alt="${a.title} screen">`).join(''); };
    select = (i) => { lead = i; syncUi(); paint(); }; paint();
    return { kind: 'fallback' };
  };
  if (!webglAvailable()) return useFallback();

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch { return useFallback(); }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isCoarse() ? 1.75 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(-3, 4, 5); scene.add(key);
  const rimB = new THREE.PointLight(0x3e8bff, 16, 14, 2); rimB.position.set(4, 1, -2); scene.add(rimB);
  const rimC = new THREE.PointLight(0xf4e0c1, 10, 14, 2); rimC.position.set(-4, -1.5, 1); scene.add(rimC);
  scene.add(new THREE.AmbientLight(0xffffff, 0.15));

  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 40);
  camera.position.set(0, 0, 6.4);
  const rig = new THREE.Group(); scene.add(rig);

  /* ---------- screen textures: the ORIGINAL artboards, untouched ----------
     Small thumbnails show instantly; the full-resolution PNGs stream in one by one and replace them. */
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const loader = new THREE.TextureLoader();
  const tex = await Promise.all(ARTBOARDS.map((a) => new Promise((res) => loader.load(a.thumb, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = maxAniso; res(t);
  }, undefined, () => res(null)))));

  /* ---------- the phone (GLB) ---------- */
  let gltf;
  try { gltf = await new GLTFLoader().loadAsync(PHONE_MODEL); }
  catch (e) { console.error('[phone glb]', e); return useFallback(); }

  const model = gltf.scene;
  model.rotation.y = Math.PI;                       // the file's front faces −Z
  const wrap = new THREE.Group(); wrap.add(model);
  wrap.updateMatrixWorld(true);

  // find the glass/screen mesh by its emissive-texture material and measure it
  let screenMesh = null;
  model.traverse((o) => { if (o.isMesh && o.material && o.material.emissiveMap && o.material.name === 'LfWiOZjiVQKBzDS') screenMesh = o; });
  if (!screenMesh) { console.error('screen mesh not found'); return useFallback(); }
  const sBox = new THREE.Box3().setFromObject(screenMesh);
  const sSize = sBox.getSize(new THREE.Vector3());

  // drop stray geometry that is far larger than the phone itself (e.g. helper / shadow meshes)
  model.traverse((o) => {
    if (!o.isMesh) return;
    const b = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    if (b.x > sSize.x * 1.6 || b.z > sSize.x * 1.2 || b.y > sSize.y * 1.4) o.visible = false;
  });
  const box = new THREE.Box3();
  model.traverse((o) => { if (o.isMesh && o.visible) box.expandByObject(o); });
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const s = 2.1 / size.y;
  model.position.sub(center);                       // centre on the origin (rotation already applied)
  wrap.scale.setScalar(s);

  const phone = new THREE.Group(); phone.add(wrap); rig.add(phone);
  // unique screen material so we can swap textures
  const screenMat = screenMesh.material.clone();
  screenMat.emissive = new THREE.Color(0xffffff); screenMat.emissiveIntensity = 1.0; screenMat.toneMapped = false;
  screenMat.color = new THREE.Color(0x000000);
  screenMesh.material = screenMat;
  // The model's wallpaper UV covers only the centre strip u∈[0.2695, 0.7305] of a square texture, and is mirrored.
  // Each artboard is the dark app panel on a lilac frame. The phone glass shows a crop window of the untouched PNG
  // (same pixels, uniform scale, no stretching) that sits inside that frame, so no lilac strip shows at the edges.
  const GLASS = 0.4594, AW = 1000, AH = 2048;
  // [top, bottom] rows of the window per artboard. 2–6: panel runs y 21–2026 → trim a little past it.
  // 1: its panel starts at y 321 under a big lilac header. A window starting lower would shave the edges off the headline
  //    (the A / M start at x≈82), so it starts at 196: all of the headline is kept and only a thin sliver of lilac is left.
  const WIN_Y = [[196, 2026], ...Array(5).fill([40, 2008])];
  const windowed = (t, i) => {
    const [y0, y1] = WIN_Y[i], h = y1 - y0, w = h * GLASS;
    const sx0 = (AW - w) / 2 / AW, dx = w / AW, sy0 = y0 / AH, dy = h / AH;
    const c = t.clone(); c.wrapS = THREE.ClampToEdgeWrapping;
    c.repeat.set(-dx / 0.4609, dy); c.offset.set(sx0 + (dx * 0.7305) / 0.4609, sy0); c.needsUpdate = true; return c;
  };
  const phoneTex = tex.map(windowed);
  phoneTex.forEach((c) => renderer.initTexture(c));
  const setScreen = (i) => { shown = i; screenMat.emissiveMap = phoneTex[i]; };   // same material program → no recompile, no hitch
  setScreen(0);

  /* ---------- the six flat screens that fan out ---------- */
  const SIDE = [-1, -1, -1, 1, 1, 1];           // artboards 1-3 left, 4-6 right
  const RANK = [2, 1, 0, 0, 1, 2];              // 0 = inner … 2 = outer
  const ART = 1000 / 2048;                      // original artboard aspect — cards show the whole image as-is
  const cardG = cardGeo(0.95, 0.95 / ART, 0.1), rimG = cardGeo(0.97, 0.97 / ART, 0.11, false);
  const cards = ARTBOARDS.map((a, i) => {
    const g = new THREE.Group();
    const face = new THREE.Mesh(cardG, new THREE.MeshBasicMaterial({ map: tex[i], transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    const rim = new THREE.Mesh(rimG, new THREE.MeshBasicMaterial({ color: 0xf4e0c1, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    rim.position.z = -0.004; face.userData.card = i;
    g.add(face); g.visible = false; rig.add(g);
    return { g, face, rim, i, side: SIDE[i], rank: RANK[i], s: 0, a: 0 };
  });

  /* Full-resolution originals stream in one at a time. A GPU texture can't change size in place (that is what fails with
     "glTexSubImage2D: Offset overflows texture dimensions"), so each original is a NEW texture that replaces the thumbnail
     on the card and on the phone glass; the thumbnail is then freed. It is uploaded right away, never mid-turn. */
  (async () => {
    for (let i = 0; i < n; i++) {
      try {
        const full = await loader.loadAsync(ARTBOARDS[i].src);
        full.colorSpace = THREE.SRGBColorSpace; full.flipY = false; full.anisotropy = maxAniso;
        const oldTex = tex[i], oldPhone = phoneTex[i];
        tex[i] = full; phoneTex[i] = windowed(full, i);
        cards[i].face.material.map = full;
        if (screenMat.emissiveMap === oldPhone) screenMat.emissiveMap = phoneTex[i];
        renderer.initTexture(full); renderer.initTexture(phoneTex[i]);
        oldTex.dispose(); oldPhone.dispose();
      } catch (e) { console.warn('artboard load', i, e); }
      await new Promise((r) => setTimeout(r, 120));
    }
  })();
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.7 }));
  blob.rotation.x = -Math.PI / 2; blob.position.set(0, -1.42, -0.2); scene.add(blob);

  /* ---------- layout ---------- */
  let spreadScale = 1;
  const X = [1.28, 1.86, 2.44];
  const layout = (w, h) => {
    renderer.setSize(w, h, false);
    const aspect = w / h; camera.aspect = aspect; camera.updateProjectionMatrix();
    spreadScale = clamp((aspect - 0.45) / 1.25, 0.3, 1);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fanW = 2 * (X[2] * spreadScale + 0.62) + 0.3;
    camera.position.z = Math.max((2.1 * 1.3) / (2 * tan), fanW / (2 * tan * aspect));
  };
  observeSize(stage, layout);

  /* ---------- state ---------- */
  let ct = 0, frozenUntil = 0, lastHalf = -1;
  const spin = { on: false, t: 0, swapped: true, to: 0 };
  const st = { y: -3.8, ang: 0 };

  const startSpin = (to) => { spin.on = true; spin.t = 0; spin.swapped = false; spin.to = to; };
  select = (i) => {
    i = (i + n) % n;
    if (i === lead) return;
    lead = i; syncUi(); startSpin(i);
    // let people look around: park the loop in the spread-out "hold" phase for a few seconds
    if (ct < TL.fan[1] + 0.2 || ct > TL.hold[1]) ct = 3.4;
    frozenUntil = performance.now() + 7000;
  };

  /* ---------- pointer ---------- */
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const drag = { yaw: 0, pitch: 0, vYaw: 0, moved: 0, down: false, last: 0 };
  const ptr = trackPointer(stage, {
    onDown: () => { drag.down = true; drag.moved = 0; drag.last = performance.now(); },
    onDrag: (p) => { drag.moved += Math.abs(p.dx) + Math.abs(p.dy); drag.yaw += p.dx * 0.0075; drag.pitch = clamp(drag.pitch + p.dy * 0.004, -0.5, 0.5); drag.vYaw = p.vx * 0.0075 * 60; drag.last = performance.now(); },
    onUp: (_, e) => {
      drag.down = false;
      if (drag.moved > 6) return;
      const r = stage.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const targets = [...cards.filter((c) => c.g.visible && c.a > 0.3).map((c) => c.face), phone];
      const hit = raycaster.intersectObjects(targets, true)[0];
      if (!hit) return;
      if (hit.object.userData.card !== undefined) select(hit.object.userData.card);
      else select(lead + 1);
    },
  });
  let scrollP = 0.5;
  const readScroll = () => { const r = stage.getBoundingClientRect(); scrollP = clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1); };
  addEventListener('scroll', readScroll, { passive: true }); readScroll();

  /* ---------- the loop ---------- */
  let phaseName = '';
  const driver = visibleLoop(stage, (dt, t) => {
    const now = performance.now();
    const frozen = now < frozenUntil;
    if (!frozen && !(ptr.inside && ptr.down)) ct += dt * (reduce ? 0.6 : 1);
    if (ct >= TL.loop) { ct -= TL.loop; lastHalf = -1; }

    /* phone pose */
    const rise = E.out(seg(ct, TL.rise));
    const exit = E.in(seg(ct, TL.exit));
    const targetY = ct >= TL.exit[0] ? -3.9 * exit : -3.9 * (1 - rise);
    st.y = damp(st.y, targetY, 16, dt);

    let autoAng = 0;
    if (ct >= TL.rotate[0] && ct < TL.rotate[1]) {
      const raw = rotAngle(ct - TL.rotate[0]);
      autoAng = raw % TAU;
      // swap the screen each time the back of the phone faces the camera (π, 3π) — the swap is never visible
      const back = Math.floor(raw / Math.PI);
      if (back !== lastHalf) {
        if (back % 2 === 1) { lead = (lead + 1) % n; syncUi(); setScreen(lead); }
        lastHalf = back;
      }
    }

    let spinAng = 0;
    if (spin.on) {
      spin.t += dt / 0.95;
      spinAng = E.io(clamp(spin.t, 0, 1)) * Math.PI * 2;
      if (!spin.swapped && spin.t >= 0.5) { spin.swapped = true; setScreen(spin.to); }
      if (spin.t >= 1) { spin.on = false; spinAng = 0; }
    }
    st.ang = autoAng + spinAng;

    /* cards */
    const rotating = ct >= TL.merge[0] && ct < TL.exit[0];
    cards.forEach((c, idx) => {
      const k = c.rank;
      const fanP = E.expo(seg(ct, [TL.fan[0] + k * 0.14, TL.fan[0] + 1.1 + k * 0.14]));
      const mergeP = E.io(seg(ct, [TL.merge[0] + (2 - k) * 0.06, TL.merge[1]]));
      const spreadTarget = fanP * (1 - mergeP);
      c.s = damp(c.s, spreadTarget, 15, dt);
      // fade: in with the fan, ghost-trail while rotating (3 cards), out with the exit
      let aT = clamp(fanP * 3, 0, 1) * (1 - clamp(mergeP * 1.7, 0, 1));
      let ghost = 0;
      if (rotating) { const gi = [2, 3, 1].indexOf(c.i); if (gi >= 0) ghost = [0.5, 0.5, 0.3][gi]; }
      if (ct >= TL.merge[0]) aT = Math.max(aT, ghost * clamp(mergeP * 1.6, 0, 1));
      aT *= 1 - exit;
      c.a = damp(c.a, aT, 14, dt);

      const sp = c.s * spreadScale;
      const sx = c.side * X[k] * sp;
      const isLead = c.i === lead;
      let ry = (c.side < 0 ? 0.52 : -0.52) * c.s;             // fan: faces the middle (left +, right −)
      let z = lerp(-0.3 - k * 0.08, -0.1 * k, c.s);
      let sc = lerp(0.9, isLead ? 1.04 : 1, c.s);
      let xx = sx;
      // merge: every card slides in *behind* the phone's plane and is gone before it reaches the centre
      z = lerp(z, -0.55 - k * 0.06, mergeP);
      if (rotating && ghost) {
        // afterimage trail that lags behind the phone's turn. It blends in with the card's own travel (trail: 0 → 1 as the
        // fan closes), so it never jumps from its fan slot to the centre.
        const gi = [2, 3, 1].indexOf(c.i), lag = [0.28, 0.5, 0.72][gi], trail = 1 - c.s;
        ry = lerp(ry, st.ang - lag, trail); z = lerp(z, -0.14 * (gi + 1), trail); sc = lerp(sc, 0.96, trail);
      }
      c.g.position.set(xx, ct >= TL.exit[0] ? st.y * 0.6 : 0, z);
      c.g.rotation.y = ry; c.g.scale.setScalar(sc);
      c.g.visible = c.a > 0.01;
      c.face.material.opacity = c.a * (isLead || ct < TL.merge[0] ? 1 : 0.9) * (c.s > 0.5 && !isLead ? 0.88 : 1);
      c.rim.material.opacity = c.a * (isLead ? 0.95 : 0.55);
    });

    /* rig orientation: pointer tilt + scroll tilt + drag orbit that springs home */
    if (!drag.down) {
      drag.yaw += drag.vYaw * dt; drag.vYaw = damp(drag.vYaw, 0, 3, dt);
      if (now - drag.last > 1200) { drag.yaw = damp(drag.yaw, 0, 1.4, dt); drag.pitch = damp(drag.pitch, 0, 1.4, dt); }
    }
    const tx = ptr.inside ? ptr.nx : Math.sin(t * 0.45) * 0.2, ty = ptr.inside ? ptr.ny : 0;
    rig.rotation.y = damp(rig.rotation.y, tx * 0.34 + drag.yaw + (scrollP - 0.5) * 0.6, 5, dt);
    rig.rotation.x = damp(rig.rotation.x, -ty * 0.16 + drag.pitch + (scrollP - 0.5) * -0.35, 5, dt);
    phone.position.y = st.y + Math.sin(t * 0.9) * 0.03;
    phone.rotation.y = st.ang;
    blob.material.opacity = 0.7 * clamp(1 + st.y / 3, 0, 1);

    /* HUD */
    let name = 'Explore';
    if (!frozen) { name = PHASES[0][0]; PHASES.forEach(([p, at], i) => { if (ct >= at) name = `${String(i + 1).padStart(2, '0')} · ${p}`; }); }
    else name = 'Explore';   // a picked screen parks the loop: no phase number (it read like a section number)
    if (name !== phaseName) { phaseName = name; hud.phase.textContent = name; }

    renderer.render(scene, camera);
  });

  // test hook: ?debug lets you scrub the choreography from the console — window.__phone.seek(5.8)
  if (/[?&]debug\b/.test(location.search)) window.__phone = { seek: (v) => { ct = v; frozenUntil = performance.now() + 60000; }, play: () => { frozenUntil = 0; } };

  return { kind: 'webgl', select, driver };
}


