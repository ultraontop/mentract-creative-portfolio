/* 01 — The hero centrepiece: the Mentract mark as a 3D dot-matrix.
   Logo/Fevicon.svg is parsed into its blade shapes and extruded; points are then scattered over that solid's surface (plus its
   outlines), so the dots *are* the favicon's 3D form. A hidden depth-only copy of the solid hides the dots on the far side, so the
   shape reads cleanly. The dots loop with the mark (swaying yaw + in-plane spin + bob) and react in 3D:
     pointer  → the whole mark tilts toward the cursor, and dots near the cursor are pushed away and ripple outward
     hover    → the closer the cursor, the wider the ripple and the more the dots lift off the surface
     scroll   → a flick scatters the dots along their surface normals; as the hero scrolls away the mark drifts up, tilts and disperses
     drag     → spins the mark with inertia
   Falls back to the flat SVG when WebGL isn't available. */
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOGOS } from '../config.js';
import { clamp, damp, trackPointer, observeSize, visibleLoop, webglAvailable, isCoarse, prefersReducedMotion, onIntroReveal, pixelRatioFor } from './util.js';

const VERT = /* glsl */`
  uniform float uTime, uAspect, uPx, uDot, uHover, uEx, uAppear, uDisperse, uRef;
  uniform vec2 uPtr;
  attribute float aSeed;
  varying float vAlpha;
  varying vec3 vCol;
  float hash(float n) { return fract(sin(n) * 43758.5453123); }
  void main() {
    float h1 = hash(aSeed * 91.7), h2 = hash(aSeed * 17.3 + 3.0), h3 = hash(aSeed * 53.1 + 7.0);
    vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
    vec3 wn = normalize(mat3(modelMatrix) * normal);

    // idle: dots breathe a hair off the surface
    float breathe = sin(uTime * 1.4 + aSeed * 6.2831) * 0.5 + 0.5;
    wp += wn * (0.004 + 0.010 * breathe);

    // entrance: dots fly in from a loose cloud and settle onto the mark
    float ap = 1.0 - uAppear;
    wp += (vec3(h1, h2, h3) - 0.5) * 3.4 * ap * ap;

    // scroll flick + dispersal: lift off along the surface normal (outward only, so nothing ends up inside the solid)
    float sc = uEx * 0.5 + uDisperse;
    wp += wn * sc * (0.08 + 0.5 * h1) + (vec3(h2, h3, h1) - 0.5) * sc * 0.3;

    // cursor: push away on screen and ripple outward, strongest where the cursor is
    vec4 c0 = projectionMatrix * viewMatrix * vec4(wp, 1.0);
    vec2 ndc = c0.xy / c0.w;
    vec2 d = (ndc - uPtr) * vec2(uAspect, 1.0);
    float dist = length(d);
    float infl = smoothstep(0.40, 0.0, dist) * uHover;
    vec2 dir = d / max(dist, 1e-3);
    wp.xy += dir * infl * (0.20 + 0.16 * h2);
    wp += wn * infl * (0.10 * sin(dist * 20.0 - uTime * 6.0) + 0.14);

    vec4 mv = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uDot * uPx * (uRef / -mv.z) * (0.8 + 0.55 * h3) * (1.0 + infl * 0.9);

    float facing = max(dot(wn, normalize(cameraPosition - wp)), 0.0);
    float side = 1.0 - facing;
    vec3 INK = vec3(0.039, 0.094, 0.231), COBALT = vec3(0.0, 0.267, 0.651), HI = vec3(0.243, 0.545, 1.0);
    vCol = mix(mix(INK, COBALT, clamp(side * 0.85 + breathe * 0.12, 0.0, 1.0)), HI, clamp(infl * 0.9 + sc * 0.25, 0.0, 1.0));
    vAlpha = (0.62 + 0.38 * facing) * (0.55 + 0.45 * h3) * clamp(uAppear * 1.4, 0.0, 1.0);
  }
`;
const FRAG = /* glsl */`
  varying float vAlpha;
  varying vec3 vCol;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    gl_FragColor = vec4(vCol, vAlpha * smoothstep(0.5, 0.18, r));
  }
`;

export async function initMark(hero, canvas) {
  if (!webglAvailable()) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' }); }
  catch { return null; }
  let pr = pixelRatioFor(innerWidth, innerHeight, { max: 1.5, budget: 1.4e6 });   // re-fitted to the canvas size in the layout below
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  /* ---------- extrude the real SVG into a solid ---------- */
  let svgText;
  try { svgText = await fetch(LOGOS.favicon).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }); }
  catch (e) { console.warn('[mark3d] svg', e); return null; }

  const parsed = new SVGLoader().parse(svgText);
  const DEPTH = 16, BEVEL = 1.4;
  const mark = new THREE.Group();            // everything that spins / tilts
  const blades = new THREE.Group();
  const flip = new THREE.Group(); flip.add(blades);   // only used to place the blades; never rendered itself (the dots are what you see)
  const shapes = [];
  parsed.paths.forEach((path) => {
    path.toShapes(true).forEach((shape) => {   // true: the SVG's y-down outlines are wound the other way
      const g = new THREE.ExtrudeGeometry(shape, {
        depth: DEPTH, curveSegments: 10, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: 0.9, bevelSegments: 1,
      });
      g.translate(0, 0, -DEPTH / 2);             // centred on z = 0, so the whole mark pivots about its own middle
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
      // every piece (each blade's straight bar AND its curved hook) sits on the same plane with the same depth, so the front
      // and back faces of all blades line up exactly and nothing steps or juts out when the mark is seen from the side
      blades.add(m); shapes.push({ shape, m });
    });
  });
  if (!blades.children.length) return null;

  // y-down SVG → flip, centre, normalise to ~2 units across
  const box = new THREE.Box3().setFromObject(blades);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const k = 2 / Math.max(size.x, size.y);
  blades.position.set(-center.x, -center.y, 0);
  flip.scale.set(k, -k, k);
  flip.updateMatrixWorld(true);

  // bake every blade into one solid (in the mark's own space) …
  const baked = blades.children.map((m) => { const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); return g; });
  const solidGeo = mergeGeometries(baked);
  const solid = new THREE.Mesh(solidGeo, new THREE.MeshBasicMaterial());

  // … and scatter dots over its surface, plus a crisp trace of each blade's outline on both faces
  const small = isCoarse() || innerWidth < 700;
  const N_SURFACE = small ? 10000 : 24000, PER_OUTLINE = small ? 70 : 130;
  const sampler = new MeshSurfaceSampler(solid).build();
  const pos = [], nor = [], seed = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < N_SURFACE; i++) { sampler.sample(p, n); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); seed.push(Math.random() * 1000); }
  const zFace = DEPTH / 2 + BEVEL;
  shapes.forEach(({ shape, m }) => {
    const pts = shape.getSpacedPoints(PER_OUTLINE);
    for (const z of [zFace, -zFace]) {
      for (const q of pts) {
        p.set(q.x, q.y, z).applyMatrix4(m.matrixWorld);
        pos.push(p.x, p.y, p.z); nor.push(0, 0, Math.sign(z)); seed.push(Math.random() * 1000);
      }
    }
  });
  const dotsGeo = new THREE.BufferGeometry();
  dotsGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  dotsGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  dotsGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));

  const uniforms = {
    uTime: { value: 0 }, uAspect: { value: 1 }, uPx: { value: pr }, uDot: { value: 2.2 }, uHover: { value: 0 }, uEx: { value: 0 },
    uAppear: { value: 0 }, uDisperse: { value: 0 }, uRef: { value: 8 }, uPtr: { value: new THREE.Vector2(9, 9) },
  };
  const dots = new THREE.Points(dotsGeo, new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true,
  }));
  dots.frustumCulled = false;

  // depth-only copy of the solid: hides the dots on the far side so the form reads cleanly (no colour output)
  const occluder = new THREE.Mesh(solidGeo, new THREE.MeshBasicMaterial({
    colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3,
  }));
  occluder.renderOrder = -1;
  mark.add(occluder, dots);

  /* ---------- scene ---------- */
  const scene = new THREE.Scene();
  const FOV = 28;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  const pivot = new THREE.Group(); pivot.add(mark); scene.add(pivot);

  /* layout: on wide screens the mark is ~54 % of the hero's height, centred horizontally, a little above the middle.
     On phones it is fitted into the free band between the eyebrow / stamp block and the PORTFOLIO title (with a margin),
     and never wider than 70 % of the screen, so it never runs under the header text or out past the screen edges. */
  const L = { w: 1, h: 1, visH: 4, D: 400, left: 0, top: 0, cy: 0.40 };
  const fit = (w, h) => {
    if (w < 700) {
      const hr = hero.getBoundingClientRect(), top = hero.querySelector('.hero__top'), title = hero.querySelector('.hero__title');
      if (top && title) {
        const a = top.getBoundingClientRect().bottom - hr.top + 14, b = title.getBoundingClientRect().top - hr.top - 14;
        if (b - a > 140) return { D: Math.min(b - a, w * 0.7), cy: (a + b) / 2 / h };
      }
      return { D: Math.min(h * 0.46, w * 0.7), cy: 0.45 };
    }
    return { D: Math.min(h * 0.54, w * 0.8, 600), cy: 0.40 };
  };
  // the dots are soft round points, so a lighter pixel budget (max 1.5×, ≤1.4 MP) looks the same and halves the fill work
  const layout = (w, h) => {
    pr = pixelRatioFor(w, h, { max: 1.5, budget: 1.4e6 });
    renderer.setPixelRatio(pr); uniforms.uPx.value = pr;
    renderer.setSize(w, h, false);
    const r = canvas.getBoundingClientRect(); L.left = r.left; L.top = r.top + scrollY;   // cached: no layout reads per pointer move
    camera.aspect = w / h;
    const { D, cy } = fit(w, h);                              // on-screen diameter of the mark (px) and its centre
    L.w = w; L.h = h; L.D = D; L.cy = cy;
    L.visH = (h * 2) / D;                                    // world units visible vertically (mark = 2 units wide)
    camera.position.z = L.visH / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    camera.updateProjectionMatrix();
    uniforms.uAspect.value = w / h;
    uniforms.uRef.value = camera.position.z;                 // dots are uDot px wide at the mark's depth
    uniforms.uDot.value = clamp(D / 215, 1.7, 3.1);
  };
  observeSize(canvas, layout);
  // the title's height settles once the web font arrives: re-fit then
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { const r = canvas.getBoundingClientRect(); layout(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height))); });

  /* ---------- interaction ---------- */
  const reduce = prefersReducedMotion();
  const aim = { x: 0, y: 0, px: -1e4, py: -1e4 };            // pointer: -1..1 across the viewport, plus px inside the canvas
  addEventListener('pointermove', (e) => {
    aim.x = (e.clientX / innerWidth) * 2 - 1; aim.y = (e.clientY / innerHeight) * 2 - 1;
    aim.px = e.clientX - L.left; aim.py = e.clientY - (L.top - scrollY);
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { aim.px = aim.py = -1e4; });
  const spin = { yaw: 0, pitch: 0, vel: 0, down: false };
  trackPointer(canvas, {
    onDown: () => { spin.down = true; spin.vel = 0; },
    onDrag: (pt) => { spin.yaw += pt.dx * 0.011; spin.pitch = clamp(spin.pitch + pt.dy * 0.006, -0.7, 0.7); spin.vel = pt.vx * 0.011 * 60; },
    onUp: () => { spin.down = false; },
  });
  let lastY = scrollY, kick = 0;
  addEventListener('scroll', () => {
    const dy = scrollY - lastY; lastY = scrollY;
    kick = clamp(kick + dy * 0.0022, -1.6, 1.6);             // scroll flicks the dots off the surface
  }, { passive: true });

  const st = { tiltX: 0, tiltY: 0, ang: 0, hover: 0, ptrX: 9, ptrY: 9 };
  // test hook: ?debug → window.__mark.pose(yaw, pitch) holds the mark at an exact angle (radians); .play() resumes
  let pose = null;
  if (/[?&]debug\b/.test(location.search)) window.__mark = { pose: (y, x = 0) => { pose = { y, x }; }, play: () => { pose = null; } };
  // the hero's dots gather as the entrance's favicon window opens; with no entrance, just after load
  let startAt = Infinity;
  renderer.compile(scene, camera);                           // shaders ready now, so the first visible frame doesn't stall
  onIntroReveal(() => { startAt = performance.now() + (document.documentElement.classList.contains('has-intro') ? 0 : 250); });
  visibleLoop(hero, (dt, t) => {
    if (startAt === Infinity) return;                          // still behind the entrance: the dots are fully transparent, draw nothing
    const appear = clamp((performance.now() - startAt) / 1500, 0, 1), ease = 1 - (1 - appear) ** 3;
    const idle = reduce ? 0 : t;
    if (!spin.down) {
      spin.yaw += spin.vel * dt; spin.vel = damp(spin.vel, 0, 2.4, dt);
      spin.pitch = damp(spin.pitch, 0, 1.6, dt);
    }
    kick = damp(kick, 0, 3.2, dt);

    // cursor → shader space (NDC inside the canvas), smoothed
    const inside = aim.px > -1e3 && aim.px < L.w && aim.py > 0 && aim.py < L.h;
    st.hover = damp(st.hover, inside ? 1 : 0, 6, dt);
    if (inside) {
      const tx = (aim.px / L.w) * 2 - 1, ty = -((aim.py / L.h) * 2 - 1);
      st.ptrX = st.ptrX > 5 ? tx : damp(st.ptrX, tx, 16, dt);
      st.ptrY = st.ptrY > 5 ? ty : damp(st.ptrY, ty, 16, dt);
    }
    const cx = L.w / 2, cy = L.h * L.cy;
    const near = inside ? clamp(1 - Math.hypot(aim.px - cx, aim.py - cy) / (L.D * 0.62), 0, 1) : 0;

    st.ang += (0.14 + kick * 1.4) * dt * (reduce ? 0 : 1);
    st.tiltY = damp(st.tiltY, aim.x * 0.6, 4.5, dt);
    st.tiltX = damp(st.tiltX, aim.y * 0.42, 4.5, dt);

    const sp = clamp(scrollY / Math.max(1, L.h), 0, 1.2);     // how far the hero has scrolled away
    pivot.rotation.y = st.tiltY + spin.yaw + Math.sin(idle * 0.55) * 1.1;   // sways ±63° so it never rests edge-on; dragging can still spin it all the way round
    pivot.rotation.x = st.tiltX + spin.pitch + Math.sin(idle * 0.7) * 0.2 + sp * 0.5;
    mark.rotation.z = st.ang;
    if (pose) { pivot.rotation.set(pose.x, pose.y, 0); mark.rotation.z = 0; }
    pivot.position.y = (0.5 - L.cy) * L.visH + Math.sin(idle * 0.9) * 0.05 + sp * 0.28 * L.visH;
    pivot.scale.setScalar(1 + Math.sin(idle * 1.3) * 0.012 - sp * 0.1);

    uniforms.uTime.value = t;
    uniforms.uAppear.value = ease;
    uniforms.uHover.value = st.hover * (0.55 + 0.45 * near);
    uniforms.uPtr.value.set(st.ptrX, st.ptrY);
    uniforms.uEx.value = damp(uniforms.uEx.value, clamp(Math.abs(kick) + (spin.down ? 0.4 : 0), 0, 1), 6, dt);
    uniforms.uDisperse.value = sp * 0.9;
    occluder.visible = appear >= 1;                           // while the dots are still flying in, nothing hides them
    renderer.render(scene, camera);
  });

  hero.classList.add('is-3d');
  return { dots };
}
