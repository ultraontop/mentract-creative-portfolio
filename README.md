# Mentract Creatives — Portfolio Web

Static, dependency-free site (plain HTML / CSS / ES modules, Three.js vendored locally). **No build step.**
Six sections: 01 Hero · 02 Manifesto · 04 Reel · 05 Campaigns · 08 3D phone · 12 Contact
(numbers kept from the original brief; 03, 06, 07, 09, 10, 11 are removed).

## Run it locally

ES modules need http, so don't open `index.html` by double-clicking:

```powershell
npx --yes http-server . -p 5173 -c-1
```

or double-click `start.bat` (or `npm start`), then open http://localhost:5173. A server with HTTP range support is needed so the MP4s can be scrubbed.

- `?nowebgl` forces the 2D fallbacks (flat centre mark, phone row).
- `?debug` exposes `window.__phone.seek(seconds)` to scrub the section-08 choreography (0–10.7 s).

## Deploy: GitHub → Vercel

1. Push this folder to a GitHub repository (the root of the repo is the root of this folder; `.gitignore` already keeps scratch files, `.claude/` and the source `.zip` out).
2. In Vercel: **Add New → Project → import the repo**. Framework preset **Other**, leave Build Command and Output Directory empty (`vercel.json` already sets `framework: null`; the site is served straight from the repo root). Deploy.
3. All asset paths are relative and case-correct (Vercel serves from Linux, which is case-sensitive). Folder names contain spaces (`App UI Graphics/…`); they are URL-encoded by `js/config.js`.

Largest files: `Motion Graphics/Final Output - Claude.mp4` (~45 MB), `Final Out - Vex-O.mp4` (~5 MB). Both are under GitHub's 100 MB per-file limit.

## Section 01 — 3D dot-matrix mark (js/modules/mark3d.js)

`Logo/Fevicon.svg` is parsed with `SVGLoader` and extruded into a solid; ~24k dots (10k on phones) are scattered over its surface by `MeshSurfaceSampler`, plus a crisp dotted outline of every blade on both faces, so the dots trace the favicon's 3D form (no torus). A hidden depth-only copy of the solid hides the dots on the far side. It loops on its own (swaying yaw + in-plane spin + bob) and reacts in 3D: the mark tilts toward the pointer anywhere on the hero; dots near the cursor are pushed away, ripple outward and turn highlight-blue (stronger the closer the cursor is); a scroll flick lifts the dots off the surface; as the hero scrolls away the mark drifts up, tilts and disperses; dragging spins it with inertia. The dots fly in and settle as the entrance panel lifts. Falls back to the flat SVG when WebGL is unavailable.
The circular **MENTRACT CREATIVES • VISUAL & MOTION STUDIO** stamp in the top-right is plain 2D (SVG ring + flat icon).

## Entrance (js/modules/intro.js)

A 2D canvas overlay, ~2.3 s, `pointer-events: none` (the page underneath is live): **1. mesh** — a regular dot grid ripples on across the whole display; **2. gather** — every dot travels into the Mentract favicon (`Logo/Fevicon.svg`), so the mesh and the mark are the same dots; **3. rotate** — the formed dot-favicon makes one clean turn, starting as the last dots land; **4. load** — the favicon opens as a window (the SVG's own vector outline, crisp at any size), still turning, and grows past the screen edges to reveal the site. The mesh draws immediately; if the SVG is slow it keeps rippling until it arrives, and if it never does the overlay fades away. The hero text and the hero's 3D dot mark start on the `intro:reveal` event (`onIntroReveal()` in `js/modules/util.js`, with a fallback timer). Skipped for `prefers-reduced-motion`.

## Section 04 player

Sound is **on** by default when a reel plays (the `<video>` has no `muted` attribute); the mute button toggles it. If a browser ever refuses audible playback without a click, it falls back to muted and the button shows it. Controls are Apple-style rounded, frosted icon buttons (inline SVG glyphs in `js/modules/reel.js`); full screen uses the native video player on iPhone.

## Section 08 choreography (js/modules/phones.js)

Six copies of `3D Models/Iphone_14_Pro_Max_Silver.glb`, one per artboard: `ENTER 0–1.75s` (they glide in from both sides and gather into a fanned stack) → `FAN OUT 2.2–3.5` (a row of six on wide stages, a 3 × 2 grid on narrow ones) → `SHOWCASE 3.5–6.5` (each phone lifts forward in turn; its name shows in the readout) → `CONVERGE 6.5–7.7` → `ROTATE 7.7–8.7` (the stack makes one turn) → `DISPERSE 8.7–10.1` (they spread out past both sides) → the loop re-enters from there. Every pose is computed straight from the timeline, so there are no jumps; nothing moves downward. The camera eases in on the stack and out for the row. Pointer tilt, drag-orbit and scroll tilt stay live; clicking a phone lifts it and pauses the loop for ~7 s. The screens are the original `App UI Graphics/Artboard 1–6.png` (thumbnails first, then the full PNGs), shown through a crop window inside each artboard's lilac frame — same pixels, no stretching, nothing redrawn.

## Start from the top

Every load and refresh starts at section 01 with the entrance playing: `history.scrollRestoration = 'manual'`, any `#section` in the URL is dropped on load, and the nav links no longer write one. Clicking the Mentract logo in the top bar reloads the site from the start.

## Performance

- WebGL canvases use `pixelRatioFor()` (`js/modules/util.js`): at most 1.5× on touch screens and 2× elsewhere, and lowered further so a canvas never renders more than ~2.4 M pixels (4K / high-DPR screens stay smooth). The hero's dot mark renders without MSAA (soft round dots don't need it).
- Section 08 bakes the phone model into one mesh per material and draws each material once for all six phones (`InstancedMesh`): ~42 draw calls per frame instead of ~330. Poses are blended into reused objects; nothing is allocated per frame.
- Every 3D scene stops rendering when it's off-screen or the tab is hidden (`visibleLoop`). The reel pauses when scrolled away or when the tab is hidden.
- Scroll handlers do no layout reads: section and stage positions are cached and re-measured only when the page's size changes. The custom cursor's animation loop stops once it has caught up with the pointer.
- Animations use `transform` / `opacity` only. Blur is limited to the video control bar and the nav on desktop; touch devices get solid tints instead.

## Brand + type

Palette is sampled from the logo files, posters and intro reel: ink `#0B0B0B`, navy `#0A183B` / `#1D2E4A`, poster blue `#0044A6`, highlight blue `#3E8BFF`, logo cream `#F4E0C1`, paper `#F7EEDD` (css/tokens.css).
Type is SF UI Display in exactly three styles — Black 900 (hero/focal headlines), Semibold 600 (titles, labels, UI), Regular 400 (body); Inter 400/600/900 is the web fallback.

## Contact

WhatsApp `https://wa.me/94757336896` · Instagram `@__mentract_creatives__` · Facebook `https://www.facebook.com/profile.php?id=61597364607751`. The rows are plain links in `index.html` (they work without JS); the DM button and the brief form are in `js/modules/contact.js`.

## Structure

```
index.html
vercel.json · package.json · .gitignore · start.bat · README.md
css/        tokens · base · components · sections
js/config.js        all content: copy, paths, screens
js/main.js          entry; lazy-loads WebGL / video modules
js/modules/         intro · mark3d · manifesto · reel · posters · phones · contact · chrome · lightbox · util
vendor/three/       three.js r187 + GLTFLoader, SVGLoader, MeshSurfaceSampler, RoomEnvironment (and their deps)
3D Models/          Iphone_14_Pro_Max_Silver.glb
_derived/           generated thumbnails, video frames, and the cream full-logo lockup cut from Logo/Main Full Logo.svg
Logo/ App UI Graphics/ Design Graphics/ Motion Graphics/   your originals (untouched)
```
