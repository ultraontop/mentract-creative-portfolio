/* Mentract Creatives — entry point.
   Each section is its own module; heavy ones (WebGL, video) are loaded lazily as they approach the viewport. */
import { LOGOS } from './config.js';
import { $, watchVisible, onIntroReveal } from './modules/util.js';
import { initSmoothScroll, initAnchors, initScrollState, initReveal, initCursor, initBrandReset, initNavPill, initBrandSpin } from './modules/chrome.js';
import { initLightbox } from './modules/lightbox.js';
import { initAbout } from './modules/about.js';
import { initPosterWall } from './modules/posters.js';
import { initContact } from './modules/contact.js';
import { initOrbit } from './modules/orbit.js';

const safe = (name, fn) => { try { return fn(); } catch (err) { console.error(`[${name}]`, err); } };
const lazy = (el, load, margin = '600px') => {
  const io = watchVisible(el, (v) => { if (v) { io.disconnect(); load(); } }, margin);
};

/* ---- chrome ---- */
const scroller = initSmoothScroll();
window.__scroller = scroller;
safe('anchors', () => initAnchors(scroller));
safe('brand-reset', initBrandReset);
safe('nav-pill', initNavPill);          // before scroll-state, so it hears the first "current section" event
safe('brand-spin', initBrandSpin);
safe('scroll-state', initScrollState);
safe('cursor', initCursor);
safe('lightbox', initLightbox);

/* ---- light sections ---- */
safe('about', initAbout);
safe('poster-wall', initPosterWall);
// after sections that inject .reveal nodes; the hero text reveals as the entrance's favicon window opens
onIntroReveal(() => safe('reveal', initReveal));

/* Mobile interface (narrow or touch-first screens): the hero shows the flat favicon and there is no M-ORBIT mascot, so neither
   three.js scene is downloaded or drawn there (the About badges still use WebGL). Desktop is unchanged. */
const MOBILE_UI = matchMedia('(max-width: 700px), (pointer: coarse)').matches;
if (MOBILE_UI) { const mascotBox = $('#mascot'); if (mascotBox) mascotBox.hidden = true; }   // (the "Drag to spin" hint is hidden in sections.css)
safe('orbit', initOrbit);   // 06 M-ORBIT showcase: docks that same mascot on desktop, a still image elsewhere (after MOBILE_UI)

/* ---- 01 hero: the 3D Mentract mark (loops on its own, reacts to pointer / hover / drag / scroll) ---- */
if (!MOBILE_UI) import('./modules/mark3d.js')
  .then((m) => m.initMark($('#hero'), $('#markCanvas')))
  .catch((e) => console.error('[mark3d]', e));

/* ---- 05 motion graphics + 06 contact (contact needs the motion player for "replay") ---- */
import('./modules/reel.js').then((m) => { const reel = m.initReel(); initContact({ replay: () => reel.replay() }); })
  .catch((e) => { console.error('[reel]', e); safe('contact', () => initContact(null)); });

/* ---- 04 video editing (set up as it approaches; the video itself only loads its metadata until played) ---- */
lazy($('#editing'), () => import('./modules/editing.js').then((m) => m.initEditing())
  .catch((e) => console.error('[editing]', e)), '900px');

/* ---- 02 about me: Ps · Ai · Ae · Pr 3D liquid-glass badges (WebGL; the flat CSS tiles stay if it can't start) ---- */
lazy($('.about__visual'), () => import('./modules/badges3d.js').then((m) => m.initBadges($('.about__visual')))
  .catch((e) => console.error('[badges3d]', e)), '700px');

/* ---- M-ORBIT mascot: a pet in the corner (WebGL). Set up once the entrance is over and the browser is idle, so it never competes with it ---- */
if (!MOBILE_UI) onIntroReveal(() => {
  const go = () => import('./modules/mascot.js').then((m) => m.initMascot($('#mascot')))
    .catch((e) => { console.error('[mascot]', e); const b = $('#mascot'); if (b) b.hidden = true; });
  setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 2000 }) : go()), 700);
});

/* favicon is wired from the logo manifest too, so the path lives in one place */
const fav = document.querySelector('link[rel="icon"]');
if (fav) fav.href = LOGOS.favicon;

