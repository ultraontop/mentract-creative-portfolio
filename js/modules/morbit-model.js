/* M-ORBIT — the Mentract mascot, built in code (ported from the supplied M-ORBIT-Website-Project / morbit-model.js).
   Eight interlocking swept ribbons ("Blades": blue glass with a frosted-silver skin) around a dark face with chin wraps and two
   glowing eyes. The geometry is the supplied one; what changed for the website:
     · lighter by default (fewer samples / ring segments, a smaller face sphere) so it stays smooth beside the 3D hero + badges
     · the glass is translucent + reflective instead of physical "transmission", and the eye bloom is a cheap additive halo
       (transmission and a bloom post-pass each cost extra full render passes every frame)
     · the supplied brow-V ribbons are left out (their tips crossed in an "X" over the face)
     · the face is a live rig: each eye is a small mesh re-shaped every frame (lid tilt, roundness, squint, blink), and a thin
       glowing mouth + cheek blush fade in per mood, so mascot.js can move between faces smoothly.
   buildMOrbit() returns { root, blades, head, eyes, mouth, blush, mat } — `blades` spins on its own, `head` holds everything on the face. */
import * as THREE from 'three';

const TAU = Math.PI * 2;
export const BLADES = 8;

export const MORBIT_CONFIG = {
  radius: 1.0,      // blade tip radius
  hub: 0.1,         // where blades converge (pinwheel centre)
  halfWidth: 0.3,   // petal loop half-width (gives the overlap / weave)
  swirl: 0.95,      // pinwheel sweep (radians from hub to tip)
  dome: 0.22,       // forward bulge toward centre (compact, orb-like)
  weave: 0.13,      // leading edge up / trailing edge down = interlock
  bandHalf: 0.13,   // ribbon wall half-height (side thickness)
  glassHalfThick: 0.02,
  silverThick: 0.011,
  twist: 1.05,      // ribbon twist along each loop
  samples: 150,     // (supplied: 240) — plenty at the mascot's on-screen size
  ring: 16,         // (supplied: 24)
};

function makeMaterials() {
  return {
    // blue liquid glass: translucent, glossy, lit by the reflection room (no transmission pass)
    glass: new THREE.MeshPhysicalMaterial({
      name: 'MOrbit_BlueLiquidGlass', color: 0x1a86ff, metalness: 0.05, roughness: 0.08,
      transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide,
      emissive: 0x0a78ff, emissiveIntensity: 0.9,          // glows from within, so the blue stays saturated instead of washing to white
      clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 0.6, envMapIntensity: 0.5,
    }),
    silver: new THREE.MeshPhysicalMaterial({
      name: 'MOrbit_FrostedSilver', color: 0xdfe6ef, metalness: 0.92, roughness: 0.34,
      clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 1.2,
    }),
    face: new THREE.MeshPhysicalMaterial({
      name: 'MOrbit_FaceGloss', color: 0x050d22, metalness: 0.2, roughness: 0.08,
      clearcoat: 1, clearcoatRoughness: 0.02,
    }),
    eye: new THREE.MeshBasicMaterial({ name: 'MOrbit_EyeGlow', color: 0x22d8ff, toneMapped: false, side: THREE.DoubleSide }),
    mouth: new THREE.MeshBasicMaterial({ name: 'MOrbit_Mouth', color: 0x22d8ff, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }),
    spark: new THREE.MeshBasicMaterial({ name: 'MOrbit_EyeSpark', color: 0xffffff, toneMapped: false }),
  };
}

/* ---------------- ribbon geometry (as supplied) ---------------- */

// Sweep a rounded-rectangle cross-section along frames {p,U,N,a,b}
function sweepRibbon(frames, closed, ring, exp = 0.28) {
  const n = frames.length;
  const pos = new Float32Array(n * ring * 3);
  let o = 0;
  for (const f of frames) {
    for (let k = 0; k < ring; k++) {
      const t = (k / ring) * TAU;
      const c = Math.cos(t), s = Math.sin(t);
      const cu = Math.sign(c) * Math.pow(Math.abs(c), exp) * f.a;
      const cn = Math.sign(s) * Math.pow(Math.abs(s), exp) * f.b;
      pos[o++] = f.p.x + f.U.x * cu + f.N.x * cn;
      pos[o++] = f.p.y + f.U.y * cu + f.N.y * cn;
      pos[o++] = f.p.z + f.U.z * cu + f.N.z * cn;
    }
  }
  const idx = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const i2 = (i + 1) % n;
    for (let k = 0; k < ring; k++) {
      const k2 = (k + 1) % ring;
      const a = i * ring + k, b = i * ring + k2, c = i2 * ring + k2, d = i2 * ring + k;
      idx.push(a, b, c, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// One closed petal loop: hub -> leading edge -> pointed tip -> trailing edge -> hub
function petalPoint(s, i, c) {
  const u = 1 - Math.abs(1 - s / Math.PI);
  const side = s < Math.PI ? 1 : -1;
  const env = Math.pow(Math.sin(Math.PI * u), 0.85) * (1 - 0.25 * u);
  const r = c.hub + u * (c.radius - c.hub);
  const w = side * c.halfWidth * env;
  const ang = (i / BLADES) * TAU + c.swirl * Math.pow(u, 1.25);
  const ca = Math.cos(ang), sa = Math.sin(ang);
  return {
    u,
    p: new THREE.Vector3(
      r * ca - w * sa,
      r * sa + w * ca,
      c.dome * (1 - u * u) + side * c.weave * Math.sin(Math.PI * u),
    ),
  };
}

function petalFrames(i, c) {
  const n = c.samples;
  const pts = [];
  for (let j = 0; j < n; j++) pts.push(petalPoint((j / n) * TAU, i, c));
  const Z = new THREE.Vector3(0, 0, 1);
  return pts.map((pt, j) => {
    const s = (j / n) * TAU;
    const T = pts[(j + 1) % n].p.clone().sub(pts[(j - 1 + n) % n].p).normalize();
    const txy = new THREE.Vector2(T.x, T.y).normalize();
    const nOut = new THREE.Vector3(-txy.y, txy.x, 0); // outward for clockwise loop
    const alpha = c.twist * Math.sin(s);               // twisting ribbon wall
    const U = Z.clone().multiplyScalar(Math.cos(alpha)).addScaledVector(nOut, Math.sin(alpha));
    U.addScaledVector(T, -U.dot(T)).normalize();
    const N = new THREE.Vector3().crossVectors(T, U).normalize();
    const a = c.bandHalf * (0.45 + 0.55 * Math.pow(Math.sin(Math.PI * pt.u), 0.6));
    return { p: pt.p, U, N, a, b: c.glassHalfThick };
  });
}

// Silver skin on the outer face (-N) of the glass ribbon
function silverFrames(frames, c) {
  return frames.map((f) => ({
    p: f.p.clone().addScaledVector(f.N, -(f.b + c.silverThick + 0.002)),
    U: f.U, N: f.N, a: f.a * 0.86, b: c.silverThick,
  }));
}

// Open ribbon along a curve, broad face toward +Z (used for brow / chin wraps)
function curveFrames(points, width, thick, zOffset = 0) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const pts = curve.getSpacedPoints(70);
  const Z = new THREE.Vector3(0, 0, 1);
  return pts.map((p, j) => {
    const T = curve.getTangentAt(j / (pts.length - 1)).normalize();
    const U = new THREE.Vector3().crossVectors(T, Z).normalize();
    const N = new THREE.Vector3().crossVectors(T, U).normalize();
    const t = j / (pts.length - 1);
    const taper = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.03)), 0.45) + 0.08;
    return { p: p.clone().add(new THREE.Vector3(0, 0, zOffset)), U, N, a: width * taper, b: thick };
  });
}

/* ---------------- eyes: a small flat mesh re-shaped every frame ----------------
   Drawn for the right eye (inner end at −x, outer end at +x); the left eye is the same mesh mirrored (scale.x = −1).
   u runs inner → outer. p = {
     w, h      width / height multipliers
     tilt      how much higher the outer end sits than the inner end (the sharp "lid" slope; 0 = level, <0 = soft puppy eyes)
     round     lid envelope exponent: 0.5 = ellipse (round), ~1 = pointed ends (sharp)
     squint    0 = open; ~0.6 = the lower lid pushes up into a smiling crescent
     open      blink factor 1 → 0
   } */
const EYE_K = 18;          // segments across the eye
const EYE_W = 0.19;        // base width (supplied eye is ~0.158; a little larger so the mood reads at the mascot's small size)
const EYE_H = 0.125;       // base height at its tallest (supplied ~0.1)

function makeEye(mat, haloTex) {
  const verts = (EYE_K + 1) * 2;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
  const idx = [];
  for (let i = 0; i < EYE_K; i++) {
    const t0 = i * 2, b0 = t0 + 1, t1 = t0 + 2, b1 = t0 + 3;
    idx.push(t0, b0, t1, b0, b1, t1);
  }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat.eye);
  mesh.frustumCulled = false;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({
    map: haloTex, color: 0x22d8ff, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  halo.position.set(0.012, 0, -0.004);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 8), mat.spark);
  spark.scale.set(1, 1, 0.4);
  spark.position.set(0.022, 0.012, 0.018);
  const group = new THREE.Group();
  group.add(halo, mesh, spark);
  return { group, mesh, halo, spark };
}

export function shapeEye(eye, p) {
  const W = EYE_W * p.w, H = EYE_H * p.h * Math.max(0.02, p.open);
  const a = eye.mesh.geometry.attributes.position.array;
  let o = 0;
  for (let i = 0; i <= EYE_K; i++) {
    const u = i / EYE_K, d = 2 * u - 1;
    const e = Math.pow(Math.max(0, 1 - d * d), p.round);
    const x = (u - 0.5) * W + 0.009;
    const slope = p.tilt * (u - 0.5);
    a[o++] = x; a[o++] = e * H * 0.5 + slope; a[o++] = 0;                                   // upper lid
    a[o++] = x; a[o++] = -e * H * 0.5 * (1 - 2 * p.squint) + slope * 0.7; a[o++] = 0;       // lower lid
  }
  eye.mesh.geometry.attributes.position.needsUpdate = true;
}

/* ---------------- mouth: a thin glowing line, re-shaped live ----------------
   Drawn as a flat strip along y(u), u = 0 → 1 across its width. p = {
     w   width
     c   curvature of a smile (+) / frown (−), centre lowest for a smile
     o   0 → 1 blends in the small "ω" of the cute face (two little lobes)
   } It is invisible on the Normal face (opacity 0) and eases in / out with the mood. */
const MOUTH_K = 36;

function makeMouth(mat, haloTex) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((MOUTH_K + 1) * 2 * 3), 3));
  const idx = [];
  for (let i = 0; i < MOUTH_K; i++) { const t0 = i * 2; idx.push(t0, t0 + 1, t0 + 2, t0 + 1, t0 + 3, t0 + 2); }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat.mouth);
  mesh.frustumCulled = false;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.15), new THREE.MeshBasicMaterial({
    map: haloTex, color: 0x22d8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  halo.position.z = -0.003;
  const group = new THREE.Group();
  group.add(halo, mesh);
  group.position.set(0, -0.165, 0.478);                      // just proud of the face, low on it
  group.rotation.x = 0.28;                                   // follows the face's curve toward the chin
  return { group, mesh, halo };
}

export function shapeMouth(mouth, p) {
  const a = mouth.mesh.geometry.attributes.position.array;
  let o = 0;
  for (let i = 0; i <= MOUTH_K; i++) {
    const u = i / MOUTH_K, d = 2 * u - 1;
    const smile = p.c * d * d;
    const omega = -0.03 * Math.abs(Math.sin(u * TAU));
    const y = smile * (1 - p.o) + omega * p.o;
    const th = 0.011 * (0.4 + 0.6 * Math.sin(Math.PI * u));
    const x = d * p.w * 0.5;
    a[o++] = x; a[o++] = y + th; a[o++] = 0;
    a[o++] = x; a[o++] = y - th; a[o++] = 0;
  }
  mouth.mesh.geometry.attributes.position.needsUpdate = true;
}

function haloTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.4, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------------- the model ---------------- */
export function buildMOrbit(config = {}) {
  const c = { ...MORBIT_CONFIG, ...config };
  const mat = makeMaterials();
  const root = new THREE.Group();
  root.name = 'M-ORBIT';

  // 8 interlocking blades (spun on their own by mascot.js)
  const blades = new THREE.Group();
  blades.name = 'Blades';
  for (let i = 0; i < BLADES; i++) {
    const f = petalFrames(i, c);
    const glass = new THREE.Mesh(sweepRibbon(f, true, c.ring), mat.glass);
    glass.name = `Blade_${i + 1}_Glass`;
    glass.renderOrder = 1;
    const silver = new THREE.Mesh(sweepRibbon(silverFrames(f, c), true, c.ring), mat.silver);
    silver.name = `Blade_${i + 1}_Silver`;
    blades.add(glass, silver);
  }
  root.add(blades);

  // everything that belongs to the face
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.z = 0.04;
  head.scale.setScalar(1.14);                               // a touch larger than supplied so the face stays the focus of the whirling blades
  root.add(head);

  const faceGeo = new THREE.SphereGeometry(0.42, 56, 36);
  faceGeo.scale(1.05, 0.9, 0.62);
  const face = new THREE.Mesh(faceGeo, mat.face);
  face.name = 'Face';
  face.position.set(0, -0.02, 0.22);
  head.add(face);

  // chin wraps. (The supplied brow-V ribbons are left out: their inner tips crossed in an "X" over the top of the face. The moods
  // are carried by the eyes, mouth and blush instead.)
  const wraps = [
    { name: 'Chin_L', pts: [[-0.62, 0.02, 0.14], [-0.46, -0.28, 0.34], [-0.18, -0.44, 0.4], [0.12, -0.46, 0.3]], w: 0.06 },
    { name: 'Chin_R', pts: [[0.62, 0.02, 0.14], [0.46, -0.28, 0.34], [0.18, -0.44, 0.4], [-0.12, -0.46, 0.3]], w: 0.06 },
  ];
  for (const wr of wraps) {
    const v = wr.pts.map((p) => new THREE.Vector3(...p));
    const s = new THREE.Mesh(sweepRibbon(curveFrames(v, wr.w, 0.013), false, c.ring), mat.silver);
    s.name = `${wr.name}_Silver`;
    const g = new THREE.Mesh(sweepRibbon(curveFrames(v, wr.w * 1.18, 0.02, -0.03), false, c.ring), mat.glass);
    g.name = `${wr.name}_Glass`;
    g.renderOrder = 2;
    head.add(g, s);
  }

  // eyes (re-shaped live)
  const haloTex = haloTexture();
  const eyes = [];
  for (const m of [1, -1]) {
    const eye = makeEye(mat, haloTex);
    eye.m = m;
    eye.group.name = m > 0 ? 'Eye_R' : 'Eye_L';
    eye.base = new THREE.Vector3(0.155 * m, -0.03, 0.49);   // just proud of the face surface (the supplied 0.455 sat under it once the eye is a flat shape)
    eye.group.position.copy(eye.base);
    eye.group.rotation.set(0.05, 0.32 * m, 0);
    eye.group.scale.x = m;                                    // the left eye is the right one mirrored
    head.add(eye.group);
    shapeEye(eye, { w: 1, h: 1, tilt: 0.042, round: 0.8, squint: 0, open: 1 });
    eyes.push(eye);
  }

  // mouth + cheek blush (both fade in only for the moods that use them)
  const mouth = makeMouth(mat, haloTex);
  head.add(mouth.group);
  const blush = [];
  for (const m of [1, -1]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.12), new THREE.MeshBasicMaterial({
      map: haloTex, color: 0x9be9ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    b.position.set(0.215 * m, -0.115, 0.468);
    b.rotation.set(0.12, 0.5 * m, 0);
    b.visible = false;
    head.add(b);
    blush.push(b);
  }

  return { root, blades, head, eyes, mouth, blush, mat };
}
