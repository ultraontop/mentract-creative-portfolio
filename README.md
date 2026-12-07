# Mentract Creatives — Portfolio Web

Static, dependency-free site (plain HTML / CSS / ES modules, Three.js vendored locally). **No build step.**
Six sections, in this order: 01 Hero · 02 Manifesto · 03 Graphic Design (campaigns) · 04 Video Editing · 05 Motion Graphics · 06 Contact. Nav: Design · Editing · Motion · Contact (`#social`, `#editing`, `#motion`, `#contact`).
Services: **Graphic Design · Motion Graphics · Video Editing**. (The 3D phone section was removed.)

## Run it locally

ES modules need http, so don't open `index.html` by double-clicking:

```powershell
npx --yes http-server . -p 5173 -c-1
```

or double-click `start.bat` (or `npm start`), then open http://localhost:5173. A server with HTTP range support is needed so the MP4s can be scrubbed.

- `?nowebgl` forces the 2D fallback (flat centre mark).

## Deploy: GitHub → Vercel

1. Push this folder to a GitHub repository (the root of the repo is the root of this folder; `.gitignore` already keeps scratch files, `.claude/` and the source `.zip` out).
2. In Vercel: **Add New → Project → import the repo**. Framework preset **Other**, leave Build Command and Output Directory empty (`vercel.json` already sets `framework: null`; the site is served straight from the repo root). Deploy.
3. All asset paths are relative and case-correct (Vercel serves from Linux, which is case-sensitive). Folder names contain spaces (`Video Editing/…`); they are URL-encoded by `js/config.js`.

Largest files: `Motion Graphics/Final Output - Claude.mp4` (~45 MB), `Video Editing/video_editing_file.mp4` (~19 MB, web copy: 1080×1920, 30 fps, H.264 ~3.6 Mbit/s, fast-start), `Final Out - Vex-O.mp4` (~5 MB). Files uploaded through github.com must be under 25 MB each; with git / GitHub Desktop the limit is 100 MB.

## Section 01 — 3D dot-matrix mark (js/modules/mark3d.js)

`Logo/Fevicon.svg` is parsed with `SVGLoader` and extruded into a solid; ~24k dots (10k on phones) are scattered over its surface by `MeshSurfaceSampler`, plus a crisp dotted outline of every blade on both faces, so the dots trace the favicon's 3D form (no torus). A hidden depth-only copy of the solid hides the dots on the far side. It loops on its own (swaying yaw + in-plane spin + bob) and reacts in 3D: the mark tilts toward the pointer anywhere on the hero; dots near the cursor are pushed away, ripple outward and turn highlight-blue (stronger the closer the cursor is); a scroll flick lifts the dots off the surface; as the hero scrolls away the mark drifts up, tilts and disperses; dragging spins it with inertia. The dots fly in and settle as the entrance panel lifts. Falls back to the flat SVG when WebGL is unavailable.
The circular **MENTRACT CREATIVES • VISUAL & MOTION STUDIO** stamp in the top-right is plain 2D (SVG ring + flat icon).

## Entrance (js/modules/intro.js)

A 2D canvas overlay, ~2.3 s, `pointer-events: none` (the page underneath is live): **1. mesh** — a regular dot grid ripples on across the whole display; **2. gather** — every dot travels into the Mentract favicon (`Logo/Fevicon.svg`), so the mesh and the mark are the same dots; **3. rotate** — the formed dot-favicon makes one clean turn, starting as the last dots land; **4. load** — the favicon opens as a window (the SVG's own vector outline, crisp at any size), still turning, and grows past the screen edges to reveal the site. The mesh draws immediately; if the SVG is slow it keeps rippling until it arrives, and if it never does the overlay fades away. The hero text and the hero's 3D dot mark start on the `intro:reveal` event (`onIntroReveal()` in `js/modules/util.js`, with a fallback timer). Skipped for `prefers-reduced-motion`.

## Video players (sections 04 + 05, js/modules/player.js)

One shared player drives both the Video Editing section (`editing.js`: list of edits) and the Motion Graphics section (`reel.js`: one tab per piece + frame-breakdown cards). Sound is **on** by default (the `<video>` has no `muted` attribute); the mute button toggles it. If a browser ever refuses audible playback without a click, it falls back to muted and the button shows it. Controls are Apple-style rounded, frosted icon buttons; full screen uses the native video player on iPhone. Starting one player pauses the other; each pauses when scrolled away or when the tab is hidden. The player takes each video's shape from `aspect` (vertical 9:16 edits are sized by height so they fit on screen).

## Adding a video edit (section 04)

1. Put the file in `Video Editing/` (web-sized; under 25 MB if uploading on github.com).
2. In `js/config.js`, copy the entry in `EDITS` and set `src: asset('Video Editing/<exact file name>')` — the exact upper/lower case of the file name (Vercel is case-sensitive).
3. Optional: `poster` (a still in `_derived/video/`), `aspect` (`'9 / 16'`, `'16 / 9'`, `'1 / 1'`), `meta`, `note`.
The list, the count and the player pick it up automatically.

## Start from the top

Every load and refresh starts at section 01 with the entrance playing: `history.scrollRestoration = 'manual'`, any `#section` in the URL is dropped on load, and the nav links no longer write one. Clicking the Mentract logo in the top bar reloads the site from the start.

## Performance

- WebGL canvases use `pixelRatioFor()` (`js/modules/util.js`): at most 1.5× on touch screens and 2× elsewhere, and lowered further so a canvas never renders more than ~2.4 M pixels (4K / high-DPR screens stay smooth). The hero's dot mark renders without MSAA (soft round dots don't need it).
- The hero's 3D mark stops rendering when it's off-screen or the tab is hidden (`visibleLoop`). Videos only load metadata until played, and pause when scrolled away or when the tab is hidden; only one plays at a time. The Video Editing section's code loads as it approaches.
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
js/modules/         intro · mark3d · manifesto · player · reel · editing · posters · contact · chrome · lightbox · util
vendor/three/       three.js r187 + SVGLoader, MeshSurfaceSampler (used by the hero mark)
Video Editing/      video_editing_file.mp4 (web copy; the 85 MB original is kept outside the repo)
_derived/           generated thumbnails, video frames, and the cream full-logo lockup cut from Logo/Main Full Logo.svg
Logo/ Design Graphics/ Motion Graphics/   your originals (untouched)
```
