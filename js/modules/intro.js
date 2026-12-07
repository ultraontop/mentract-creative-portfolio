/* Entrance: dot mesh → favicon → rotate → load through the favicon.
     1. MESH     a regular dot grid ripples on across the whole display
     2. GATHER   every dot travels into the Mentract favicon (Logo/Fevicon.svg) — the mesh and the mark are the same dots
     3. ROTATE   the formed dot-favicon makes one clean turn (it starts turning as the last dots land, so there is no dead stop)
     4. LOAD     the favicon opens like a window, still turning, and grows past the screen edges: the site is revealed through it
   2D canvas only (no three.js), ~2.3 s, pointer-events: none throughout — the page underneath is live and scrollable.
   The mesh starts drawing at once; if the SVG is slow to arrive the mesh simply keeps rippling until it does (never a blank wait),
   and if it never arrives the overlay fades away. index.html adds `has-intro` unless the user prefers reduced motion. */
import { LOGOS } from '../config.js';

const T = {
  meshIn: 420,                          // ripple-on of the grid
  gather: 300, gatherSpread: 300, gatherDur: 760,
  turn: [1080, 1900],                   // one full turn of the formed mark
  open: [1760, 2320],                   // the favicon window opens
  reveal: 1900,                         // hero text + hero 3D mark start (they are seen through the opening window)
  maxWait: 2600,                        // give up on the SVG after this long
};

const html = document.documentElement;
const overlay = document.querySelector('.intro');

let revealed = false;
const reveal = () => {
  if (revealed) return;
  revealed = true; html.dataset.introRevealed = '1';
  dispatchEvent(new Event('intro:reveal'));
};

const ease = {
  io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2),
  in3: (t) => t * t * t,
  smooth: (t) => t * t * (3 - 2 * t),
};
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const PASSES = [false, true];                            // cream dots, then blue dots (reused every frame)

/* ---- the favicon, rasterised once: the dots' destinations and the window that opens at the end ---- */
async function loadMark() {
  const svg = await fetch(LOGOS.favicon).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); });
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([svg.replace('<svg ', '<svg width="360" height="360" ')], { type: 'image/svg+xml' }));
  await img.decode();
  const R = 360;
  // the window is the SVG's own vector outline (Path2D), so its edge stays crisp at any zoom
  const outline = new Path2D();
  for (const m of svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)) outline.addPath(new Path2D(m[1]));
  for (const m of svg.matchAll(/<polygon[^>]*\spoints="([^"]+)"/g)) outline.addPath(new Path2D(`M${m[1].trim().split(/\s+/).join(' L ')}Z`));
  const probe = document.createElement('canvas'); probe.width = probe.height = R;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  pctx.drawImage(img, 0, 0, R, R);
  const px = pctx.getImageData(0, 0, R, R).data;
  const inside = [];
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) if (px[(y * R + x) * 4 + 3] > 128) inside.push(x, y);
  return { outline, inside, R };
}

async function run() {
  overlay.style.animation = 'none';                       // the CSS safety net is only for when this script never runs
  const canvas = overlay.querySelector('canvas');
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  const W = innerWidth, H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');

  /* ---- 1. the mesh: a regular grid over the whole display ---- */
  const cx = W / 2, cy = H / 2;
  const sp = Math.min(30, Math.max(12, Math.sqrt((W * H) / 3400)));
  const S = Math.min(Math.min(W, H) * 0.56, 520);         // on-screen size of the favicon
  const cols = Math.ceil(W / sp) + 1, rows = Math.ceil(H / sp) + 1;
  const ox = (W - (cols - 1) * sp) / 2, oy = (H - (rows - 1) * sp) / 2;
  const maxD = Math.hypot(cx, cy);
  const dots = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = ox + c * sp, y = oy + r * sp, d = Math.hypot(x - cx, y - cy);
      dots.push({ x, y, d, dn: d / maxD, tx: x, ty: y, blue: Math.random() < 0.2, r: 1.05 + Math.random() * 0.85 });
    }
  }

  /* ---- 2. destinations: one point inside the favicon per dot (assigned once the SVG is in) ---- */
  let ready = false, failed = false, markMask = null;
  loadMark().then(({ inside, R, outline }) => {
    const pts = inside.length / 2;
    const targets = dots.map(() => {
      const k = Math.floor(Math.random() * pts) * 2;
      const x = cx + ((inside[k] + Math.random()) / R - 0.5) * S, y = cy + ((inside[k + 1] + Math.random()) / R - 0.5) * S;
      return { x, y, d: Math.hypot(x - cx, y - cy) };
    });
    // inner mesh dots fill the inner part of the mark, outer dots the outer: paths fan in cleanly instead of crossing
    const order = dots.slice().sort((a, b) => a.d - b.d);
    targets.sort((a, b) => a.d - b.d);
    order.forEach((dot, i) => {
      dot.tx = targets[i].x; dot.ty = targets[i].y;
      dot.start = T.gather + T.gatherSpread * (1 - dot.dn) + Math.random() * 70;   // far dots leave first
      dot.bend = (Math.random() < 0.5 ? -1 : 1) * (0.06 + Math.random() * 0.1);   // each dot curves a little on its way in
    });
    markMask = outline; ready = true;
  }).catch((e) => { console.warn('[intro] favicon', e); failed = true; });

  overlay.style.background = 'transparent';
  const t0 = performance.now();
  let shift = 0;                                          // time spent waiting for the SVG (the timeline pauses on the mesh)
  let fadeOut = 0;

  await new Promise((resolve) => {
    const frame = (now) => {
      const raw = now - t0;
      if (!ready && raw - shift > T.gather - 40) shift = raw - (T.gather - 40);
      const t = raw - shift;
      if (!ready && (failed || raw > T.maxWait)) fadeOut = Math.min(1, fadeOut + 0.08);

      // timeline values
      const turnE = ease.io(clamp01((t - T.turn[0]) / (T.turn[1] - T.turn[0])));
      const u = ready ? clamp01((t - T.open[0]) / (T.open[1] - T.open[0])) : 0;      // window opening, 0 → 1
      const angle = turnE * Math.PI * 2 + ease.in3(u) * 0.9;                          // keeps turning into the zoom
      const grow = 1 + 16 * ease.in3(u);
      const cos = Math.cos(angle), sin = Math.sin(angle);
      if (ready && t >= T.reveal) reveal();

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);

      // navy field, with the (turning) favicon cut out of it as the window grows
      const fieldA = (1 - ease.smooth(clamp01((u - 0.5) / 0.5))) * (1 - fadeOut);
      ctx.globalAlpha = fieldA; ctx.fillStyle = '#0A183B'; ctx.fillRect(0, 0, W, H);
      if (u > 0 && markMask) {
        const size = S * grow;
        ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle); ctx.scale(size / 360, size / 360); ctx.translate(-180, -180);
        ctx.fillStyle = '#000'; ctx.fill(markMask);
        ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
      }

      // dots
      const fade = (1 - ease.smooth(clamp01(u / 0.38))) * (1 - fadeOut);
      // once the dots have faded out (the window is opening) there is nothing to draw: skip the whole loop
      if (fade > 0.004) for (const pass of PASSES) {
        ctx.beginPath();
        for (const d of dots) {
          if (d.blue !== pass) continue;
          // mesh ripple: each dot pops on as a wave passes from the centre outwards
          const front = t - d.dn * 300;
          const on = clamp01(front / 160);
          if (on <= 0) continue;
          const pop = Math.exp(-(((front - 110) / 85) ** 2)) * 0.9;
          const e = ready ? ease.io(clamp01((t - d.start) / T.gatherDur)) : 0;
          let x = d.x + (d.tx - d.x) * e, y = d.y + (d.ty - d.y) * e;
          if (e > 0 && e < 1) { const sw = Math.sin(Math.PI * e) * d.bend; x += -(d.ty - d.y) * sw; y += (d.tx - d.x) * sw; }
          // the turn applies to dots in proportion to how far they have landed, so in-flight dots swirl into the spin
          const a = e;
          let rx = x - cx, ry = y - cy;
          if (angle !== 0 && a > 0) {
            const ca = a === 1 ? cos : Math.cos(angle * a), sa = a === 1 ? sin : Math.sin(angle * a);
            const nx = rx * ca - ry * sa; ry = rx * sa + ry * ca; rx = nx;
          }
          x = cx + rx * grow; y = cy + ry * grow;
          const idle = !ready ? 0.25 * Math.sin(raw * 0.006 + d.d * 0.05) : 0;            // the mesh breathes while it waits
          const rad = d.r * (on + pop + idle) * (1 + (grow - 1) * 0.08);
          if (rad <= 0.05) continue;
          if (x < -rad || y < -rad || x > W + rad || y > H + rad) continue;   // off screen (the mark is zooming past the edges)
          ctx.moveTo(x + rad, y); ctx.arc(x, y, rad, 0, 6.2832);
        }
        ctx.globalAlpha = (pass ? 0.95 : 0.85) * fade;
        ctx.fillStyle = pass ? '#3E8BFF' : '#F4E0C1';
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const done = (ready && u >= 1) || fadeOut >= 1;
      if (done) resolve(); else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

if (overlay && html.classList.contains('has-intro')) {
  run().catch((e) => console.warn('[intro]', e)).finally(() => { reveal(); overlay.remove(); });
} else {
  overlay?.remove();
}
