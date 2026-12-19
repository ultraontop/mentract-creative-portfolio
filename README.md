# Mentract Creatives — Portfolio Web

Static, dependency-free site (plain HTML / CSS / ES modules, Three.js vendored locally). **No build step.**
Seven sections, in this order: 01 Hero · 02 About me · 03 Graphic Design (campaigns) · 04 Video Editing · 05 Motion Graphics · 06 M-ORBIT · 07 Contact. Nav: About · Design · Editing · Motion · M-ORBIT · Contact (`#about`, `#social`, `#editing`, `#motion`, `#orbit`, `#contact`).

Services: **Graphic Design · Motion Graphics · Video Editing**. (The 3D phone section was removed.)

## Section 06 — M-ORBIT showcase (js/modules/orbit.js)

On desktop (`min-width: 1024px` and a fine pointer, hardware WebGL) the corner mascot itself flies into `#moDockSlot` as the section arrives and flies back when it leaves (a FLIP transform; one element, one canvas). On arrival it starts on Normal and auto-cycles Normal → Happy → Shy → Angry: the ring fills over 3.5 s (`RING_MS`), then the next mood is picked. A pill click restarts the ring on that mood; grabbing the mascot pauses the cycle until 4 s after release; keyboard focus on a pill and a hidden tab pause it. On the automatic Happy a labelled demo cursor shows the tracking until the visitor's own pointer moves. Sound cues play on the first trip round only (clicks always). Every mood is the site blue; Angry is red. The EYES and BLADES chips show the live state. Reduced motion: it docks instantly, with no cycle, demo or looping. Sounds (`js/modules/sound.js`): off until the visitor presses "Sound off" in this section; the choice is remembered. Clips go in `assets/audio/` (see the note there); missing ones are synthesized. Elsewhere (phones, tablets, narrow windows) there is no 3D: the pills swap four still images in `_derived/mascot/` (rename them if you re-render them: images are cached for 30 days).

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

Largest files (all compressed for the web, ~16 MB of video in total): `Video Editing/video_editing_file.mp4` (6.5 MB), `Video Editing/Aala Maathra Event Countdown Video.mp4` (4.5 MB), `Motion Graphics/Final Output - Claude.mp4` (3.2 MB), `Final Out - Vex-O.mp4` (1.6 MB). Files uploaded through github.com must be under 25 MB each; with git / GitHub Desktop the limit is 100 MB.

## Compressing media

Keep the full-quality originals outside the repo (the local "Z - Portfolio Web" folder keeps them) and upload only web copies. All videos are H.264 + AAC with `+faststart` (they start playing before they finish downloading), a keyframe every 2 s (quick scrubbing) and a bitrate cap (no buffering spikes):

```powershell
# vertical edits: 720 × 1280, ~1.2–1.4 Mbit/s
ffmpeg -i input.mp4 -c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -vf scale=720:-2 -crf 28 -maxrate 2M -bufsize 4M -g 60 -movflags +faststart -c:a aac -ac 2 -b:a 96k output.mp4
# motion graphics: 1280 × 720 (keeps the source frame rate), CRF 27, cap 2.5–3 Mbit/s
ffmpeg -i input.mp4 -c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -vf scale=1280:-2 -crf 27 -maxrate 2.5M -bufsize 5M -g 60 -movflags +faststart -c:a aac -ac 2 -b:a 112k output.mp4
```

Images are WebP: the full-size posters (`Design Graphics/1–9.webp`, 1200 × 1500, quality 82, ~60–160 KB each, opened in the lightbox) and the portrait (`about me/me.webp`, with transparency, ~150 KB), made with `ffmpeg -i in.png -c:v libwebp -quality 82 -compression_level 6 out.webp`. The poster-wall thumbnails (`_derived/design/*.jpg`, 640 × 800) are re-encoded JPEGs, ~48 KB each. After changing a video, update its `meta` line in `js/config.js`.

## Section 01 — 3D dot-matrix mark (js/modules/mark3d.js)

`Logo/Fevicon.svg` is parsed with `SVGLoader` and extruded into a solid; ~24k dots (10k on phones) are scattered over its surface by `MeshSurfaceSampler`, plus a crisp dotted outline of every blade on both faces, so the dots trace the favicon's 3D form (no torus). A hidden depth-only copy of the solid hides the dots on the far side. It loops on its own (swaying yaw + in-plane spin + bob) and reacts in 3D: the mark tilts toward the pointer anywhere on the hero; dots near the cursor are pushed away, ripple outward and turn highlight-blue (stronger the closer the cursor is); a scroll flick lifts the dots off the surface; as the hero scrolls away the mark drifts up, tilts and disperses; dragging spins it with inertia. The dots fly in and settle as the entrance panel lifts. Falls back to the flat SVG when WebGL is unavailable.
The circular **MENTRACT CREATIVES • VISUAL & MOTION STUDIO** stamp in the top-right is plain 2D (SVG ring + flat icon).

## M-ORBIT mascot (js/modules/mascot.js + morbit-model.js)

A small pet-like companion in the bottom-right corner (`#mascot`, a canvas of ~130–200 px). The model is the supplied M-ORBIT (eight interlocking blue-glass / frosted-silver blades, dark face, brow V, chin wraps, glowing eyes), built in code by `morbit-model.js` — no GLB file and no extra three.js add-ons. **No buttons, no mood pills** — it reacts to you:

- **Normal** (the default when the site loads, and where it always returns after a calm spell with nothing hovering, moving or bothering it): calm light-blue slanted eyes, no mouth, a blink every few seconds. The Blades turn one full turn about every 5–6 s, easing in and out and stopping cleanly between turns.
- **Happy**: whenever the mouse moves around the page — light-blue ^ ^ smiling eyes and a small smile; it turns toward the cursor and its eyes follow it. The Blades give a light, subtle spin that quickens a touch as the mouse moves.
- **Cute**: the cursor drifting slowly up close, a click / tap on the mascot itself, or a slow gentle drag (clicking page items does nothing to it) — big round light-blue eyes with a glossy highlight, a faint light-blue blush, a tiny "ω" mouth, a playful sway. The Blades rock gently forward and back.
- **One mood at a time**, resolved every frame by priority: Angry › Cute › Happy (mouse moved in the last ~1 s) › Normal — a still mouse always ends in Normal. All timing is plain timestamps (no overlapping timers).
- **Hover on a "watch" item** (a video or its list item, a Motion piece, a poster, a contact / social link; list `WATCH` in `mascot.js`) isn't a mood but a light overlay: two friendly "yes, yes" nods, a slight forward lean, a smiling engaged face and a keen Blade turn, easing back when the mouse leaves.
- **Angry** (a secret — never from clicks or double-clicks): fast dragging / flinging / spinning it round, or — one brief flare per hover — the mouse parked still over a **video** item (Edits list / player, Motion player / tabs) right after its two nods (nods → ~0.7 s still → angry ~2.4 s → Normal) — never while a video is playing or the viewer is open (starting a video / opening the viewer cancels a pending or running flare, and it stays neutral); it also calms as soon as the mouse is idle once its first 2.4 s are done — sharp slanted red eyes and a frown (no brows). However far or whichever way it was spun, dragged or flung, it swings smoothly round to face you (never its back to the viewer) while the whole body vibrates furiously and the Blades whirr with a micro-vibration. The reaction is protected for ~2.4 s (cursor movement, hovering or another click can't cut it short), holds ~3.6 s, then the vibration eases out to exactly zero, the Blades wind down and it calms into Normal — or straight on to Happy / Cute if you are moving or hovering.

**Colours:** vivid electric-blue glass that glows from within (emissive, with Neutral tone mapping so the blue stays saturated instead of washing to white), a vivid blue edge light and a cyan kick, and no shadow or glow behind the model. On light backgrounds (sections with `data-tone="paper"`: the hero and Graphic Design) the blue eases a shade deeper and the silver a little darker so it never washes into the cream, and eases back on the dark sections (the section behind it is checked a few times a second). Normal, happy and cute share the same light-blue glow (`BLUE` in `mascot.js`); only angry is red. The mouth is a thin glowing line and the cheeks a soft additive glow, both re-shaped or faded per mood; the supplied brow-V ribbons were removed because their tips crossed in an "X" over the top of the face. Each mood's Blade motion is in the loop in `mascot.js`; the face values are in `EXPR`.

The eight Blades turn on their own (slower / faster per mood) while the face stays put. **Controls:** drag to orbit a full 360° (inertia; after ~3 s idle it eases back to face you), **Ctrl + scroll** (or trackpad pinch / two-finger pinch on touch) to zoom, two fingers to orbit on touch. A plain mouse wheel or a one-finger vertical swipe still scrolls the page (the canvas uses `touch-action: pan-y`), so it never traps scrolling. Its look is tuned in `EXPR` at the top of `mascot.js` (eye shape, brow angle, glow, blade speed, body motion per mood); the supplied model's shape controls are in `MORBIT_CONFIG` in `morbit-model.js`.
Performance: it starts only after the entrance and when the browser is idle; the canvas is tiny (≤1.5× pixel ratio), the glass is translucent + reflective instead of physical transmission, and the eye bloom is a cheap additive halo instead of a post-processing pass; it draws nothing while the tab is hidden or the lightbox is open. `?debug` exposes `window.__mascot` (`mood()`, `set(mood)`, `click()`, `state()`). The 2D page just has no mascot when WebGL is unavailable. The hero's hint and the footer leave the corner clear for it.

## Cursor (js/modules/chrome.js → initCursor, markup in index.html, styles in css/components.css)

A liquid-glass arrow replaces the pointer on mouse devices: a dark translucent glass body, a thin iridescent blue-to-warm rim, an inner glow and a specular streak (one inline SVG). Its tip is the real pointer position — written straight from the pointer event, so it never lags. It leans in 3D with the pointer's speed (the rim's colours swing round with the tilt) and settles flat when you stop, grows slightly over links and buttons, and squeezes on press. It stays a clean arrow everywhere (no label pill, even over the 3D areas and the video player). Over text fields it hides so the normal text cursor shows. Only transforms move (no blend modes, no filters) and the animation loop sleeps whenever the pointer is still. Not used on touch screens. Reduced-motion: no tilt.

## Entrance (js/modules/intro.js)

A 2D canvas overlay, ~1 s, `pointer-events: none` (the page underneath is live): **1. mesh** — a regular dot grid ripples on across the whole display; **2. gather** — every dot travels into the Mentract favicon (`Logo/Fevicon.svg`), so the mesh and the mark are the same dots; **3. rotate** — the formed dot-favicon makes one clean turn, starting as the last dots land; **4. load** — the favicon opens as a window (the SVG's own vector outline, crisp at any size), still turning, and grows past the screen edges to reveal the site. The mesh draws immediately; if the SVG is slow it keeps rippling until it arrives, and if it never does the overlay fades away. The hero text and the hero's 3D dot mark start on the `intro:reveal` event (`onIntroReveal()` in `js/modules/util.js`, with a fallback timer). Skipped for `prefers-reduced-motion`.

## Section 02 — About me (js/modules/about.js)

`about me/me.webp` (exact path; Vercel is case-sensitive; WebP with transparency, ~150 KB) sits on a solid brand-blue disc inside a curved MENTRACT CREATIVES ring, masked so the head rises out of the disc, and shifted so the face sits on the disc's centre line. A pure-white copy of the favicon (`_derived/logo/mark-white.svg`) glows white dead-centre on the face void (void centre measured at 48.54% / 35% of the image; slow turn + breathing white glow; it lifts on hover). Four 3D liquid-glass badges in order — Photoshop, Illustrator, After Effects, Premiere Pro — sit at the stage corners (`js/modules/badges3d.js`, ported from adobe-3d-badges.js: extruded rounded-rect body, glossy glass face, solid CanvasTexture letters, sides tinted in each badge's hue; colours as in Sample.png — Ps #001E36 / #31A8FF, Ai #330000 / #FF9A00, Ae + Pr #00005B / #9999FF; no captions under the badges, the names are screen-reader text). Drag a badge to spin it (inertia, then it settles face-on; works with touch), hover to boost its glow with a slight lift and tilt, and a soft, wide liquid-glass sheen sweeps one badge at a time, Ps → Ai → Ae → Pr, every 5 s. One full-width canvas draws each badge in a small square over its slot (no perspective skew, tiny fill cost); nothing renders while off-screen or in a hidden tab; physical transmission is off (nothing to refract on a transparent canvas, and it would cost an extra pass). Without WebGL the flat CSS tiles show instead. `?debug` exposes `window.__badges.stats()` / `.state()`. The stage and badge slots slide in from the sides when the portrait reaches the middle of the screen and slide back out once it leaves — every time, both directions; only a class is toggled and the motion is `transform`/`opacity`, with the idle loops paused while out of view. On phones the ring + disc shrink to 78% inside the badge square so the curved text and badges never touch. "MENTRACT CREATIVES" is bold (Black 900) on both lines; on the ring only "MENTRACT CREATIVES" is pure white. The badge canvas stops short of the About copy, so badges waiting off to the side never show over text or while the hero is on screen; they slide in from the sides when the section arrives. Brand palette only: dark-blue ground (with a soft blue glow, like the other dark sections), white type, cream for the lower brand line and highlights, blue for labels; no grid. Highlights: 2.5+ years (since June 2024), 500+ projects, Graphic Designer at a marketing agency + active freelance. The Graphic Design (posters, logo, branding) / Video Editing / Motion Graphics rows expand one at a time and link to their sections. To update the years later, edit the "2.5+" in `index.html`.

## Video players (sections 04 + 05, js/modules/player.js)

One shared player drives both the Video Editing section (`editing.js`: list of edits) and the Motion Graphics section (`reel.js`: one tab per piece + frame-breakdown cards). Sound is **on** by default (the `<video>` has no `muted` attribute); the mute button toggles it. If a browser ever refuses audible playback without a click, it falls back to muted and the button shows it. Controls are Apple-style rounded, frosted icon buttons; full screen uses the native video player on iPhone. Starting one player pauses the other; each pauses when scrolled away or when the tab is hidden. The player takes each video's shape from `aspect` (vertical 9:16 edits are sized by height so they fit on screen).

## Adding a video edit (section 04)

1. Put the file in `Video Editing/` (web-sized; under 25 MB if uploading on github.com).
2. In `js/config.js`, copy the entry in `EDITS` and set `src: asset('Video Editing/<exact file name>')` — the exact upper/lower case of the file name (Vercel is case-sensitive).
3. Optional: `poster` (a still in `_derived/video/`), `aspect` (`'9 / 16'`, `'16 / 9'`, `'1 / 1'`), `meta`, `note`.
The list, the count and the player pick it up automatically.

## Top bar

The brand is the white favicon (`_derived/logo/mark-white.svg`) plus the outlined MENTRACT / CREATIVES wordmark (`_derived/logo/mentract-creatives-word-white.svg`). The favicon turns with the scroll (`initBrandSpin` in `js/modules/chrome.js`): one full 360° turn per screen-height scrolled, eased, finishing the turn it is in when scrolling stops so it always rests upright; big jumps catch up at most one turn; `transform: rotate()` only, and the loop stops once settled. The nav links have one liquid-glass pill (`initNavPill`) that glides to the hovered / focused link, or to the link of the section in view. "Direct connect" is white with dark-blue text.

## Section 03 — Graphic Design

One poster view for every screen (no zoom modes): a 3 × 3 wall on desktop and tablet, 2 columns on phones with the 9th poster centred. "HIT HARD.", "BEAT." (04), "FRAME." (05) and "UNFORGETTABLE." (06) use each section's brand accent colour.

## Start from the top

Every load and refresh starts at section 01 with the entrance playing: `history.scrollRestoration = 'manual'`, any `#section` in the URL is dropped on load, and the nav links no longer write one. Clicking the Mentract logo in the top bar reloads the site from the start.

## Performance

- Scrolling is the browser's own (no JS wheel-scroller), so it runs off the main thread and stays smooth while the 3D canvases draw. Nav links use the browser's built-in smooth scroll.
- WebGL canvases use `pixelRatioFor()` (`js/modules/util.js`), lowered so a canvas never renders more than its pixel budget: the hero's dot mark at most 1.5× and ~1.4 M pixels (soft round dots, no MSAA), the About badges ~1.2 M pixels.
- The hero's 3D mark draws nothing while the entrance plays and stops when it's off-screen or the tab is hidden (`visibleLoop`). Shaders are compiled up front (`compile` / `compileAsync`), so neither 3D scene stalls the page on its first frame.
- Videos use `preload="none"` until the player is within ~a screen of the viewport (or hovered / focused), then fetch metadata only (the MP4s are `+faststart`); they pause when scrolled away or when the tab is hidden; only one plays at a time. The Video Editing section's code loads as it approaches.
- Software-rendered WebGL (SwiftShader, llvmpipe, Basic Render Driver — what PageSpeed Insights' headless Chrome uses, and some VMs / remote desktops) is treated as "no WebGL" by `webglAvailable()`: those visitors get the 2D fallbacks (flat mark, flat badge tiles, no mascot) instead of 300 ms+ frames. Add `?forcewebgl` to the URL to skip that check when testing.
- The Google Fonts stylesheet is loaded without blocking first paint (`media="print"` + `onload`, with a `<noscript>` fallback).
- Caching (`vercel.json`): `vendor/three-r187/` is immutable for a year; images, SVG, video and fonts are cached for 30 days (+1 day stale-while-revalidate); HTML, JS and CSS are revalidated every time (their file names are not hashed). **When you replace an image / video / logo, give the new file a new name** (and update `js/config.js` / `index.html`), or visitors can keep the old copy for up to 30 days.
- Scroll handlers do no layout reads: section and stage positions are cached and re-measured only when the page's size changes. The custom cursor's animation loop stops once it has caught up with the pointer.
- Animations use `transform` / `opacity` only. No live `backdrop-filter` blur on the nav or over playing video (tinted backgrounds instead); only the paused play button keeps its frosted glass on desktop.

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
js/modules/         intro · mark3d · about · badges3d · player · reel · editing · posters · contact · chrome · lightbox · util
vendor/three-r187/  three.js r187 + SVGLoader, MeshSurfaceSampler, BufferGeometryUtils — minified (esbuild --minify, same exports), served
                    with a 1-year immutable cache (vercel.json). To upgrade three, put the new build in a NEW folder (e.g. three-r188/),
                    point the importmap in index.html and the vercel.json cache rule at it. vendor/three/ is the old unminified copy (unused; safe to delete)
Video Editing/      video_editing_file.mp4 (web copy; the 85 MB original is kept outside the repo) · Aala Maathra Event Countdown Video.mp4 (21 MB, re-saved losslessly with fast start)
_derived/           generated thumbnails, video frames, and the logo lockups: `logo/mentract-creatives-white.svg` (favicon + MENTRACT / CREATIVES, letters outlined from the Nativera font so no font file ships; used in the top bar and footer), `logo/mark-white.svg` (About-me face mark)
Logo/ Design Graphics/ Motion Graphics/ about me/   your originals (untouched)
```
