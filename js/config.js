/* ------------------------------------------------------------------
   Mentract Creatives — site config + content manifest
   Everything that is content (copy, files, contact details) lives here
   so the section modules stay free of hard-coded strings.
------------------------------------------------------------------- */

/** Encode a workspace-relative asset path ("Design Graphics/1.png") for use in a URL. */
export const asset = (path) => path.split('/').map(encodeURIComponent).join('/');

export const SITE = {
  name: 'Mentract Creatives',
  phone: '075 733 6896',
  whatsappUrl: 'https://wa.me/94757336896',
  instagram: '__mentract_creatives__',
  instagramUrl: 'https://www.instagram.com/__mentract_creatives__/',
  facebook: 'Mentract Creatives',
  facebookUrl: 'https://www.facebook.com/profile.php?id=61597364607751',
  email: 'mentractcreatives@gmail.com',   // the brief form's SEND EMAIL button writes to this address
};

/* ---------------- Logos (the favicon file on disk is spelled "Fevicon.svg") ---------------- */
export const LOGOS = {
  main: asset('Logo/Main Full Logo.svg'),
  text: asset('Logo/Brand Text Logo.svg'),
  favicon: asset('Logo/Fevicon.svg'),
};

/* ---------------- 3D model ---------------- */
export const PHONE_MODEL = asset('3D Models/Iphone_14_Pro_Max_Silver.glb');

/* ---------------- Motion graphics ---------------- */
export const VIDEOS = [
  {
    id: 'claude',
    title: 'Studio Intro',
    file: 'Final Output - Claude.mp4',
    src: asset('Motion Graphics/Final Output - Claude.mp4'),
    poster: '_derived/video/claude.jpg',
    duration: 33.3,
    meta: '1920×1080 · 30 fps · 0:33',
    frames: [
      { t: 2,  label: 'Hook',     note: 'Mark in. Line types on.',       img: '_derived/video/claude-1.jpg' },
      { t: 8,  label: 'Build',    note: 'Timeline beats drive the cut.', img: '_derived/video/claude-2.jpg' },
      { t: 20, label: 'Output',   note: 'The poster wall lands.',        img: '_derived/video/claude-3.jpg' },
      { t: 31, label: 'Sign-off', note: 'Lock-up and the promise.',      img: '_derived/video/claude-4.jpg' },
    ],
  },
  {
    id: 'vexo',
    title: 'Vex-O Product Reel',
    file: 'Final Out - Vex-O.mp4',
    src: asset('Motion Graphics/Final Out - Vex-O.mp4'),   // must match the file name's exact case (Vercel is case-sensitive)
    poster: '_derived/video/vexo.jpg',
    duration: 15,
    meta: '1920×1080 · 60 fps · 0:15',
    frames: [
      { t: 1,  label: 'Title',     note: 'Wordmark and tagline settle.', img: '_derived/video/vexo-1.jpg' },
      { t: 4,  label: 'Interface', note: 'The tool, in motion.',         img: '_derived/video/vexo-2.jpg' },
      { t: 10, label: 'Result',    note: 'One image. One click. Done.',  img: '_derived/video/vexo-3.jpg' },
      { t: 13, label: 'Reveal',    note: 'Stay ready — releasing soon.', img: '_derived/video/vexo-4.jpg' },
    ],
  },
];

/* ---------------- Social / campaign posters (Design Graphics 1–9) ---------------- */
const POSTER_META = [
  { title: 'Invisible',            tag: 'Awareness' },
  { title: 'Built From Zero',      tag: 'Brand build' },
  { title: 'Have a Seat',          tag: 'Service' },
  { title: 'Focus on the Bridge',  tag: 'Positioning' },
  { title: 'Powerful Branding',    tag: 'Identity' },
  { title: 'Attention Won’t Wait', tag: 'Impact' },
  { title: 'You Can’t Undo',       tag: 'Quality' },
  { title: 'Brand Refresh',        tag: 'Rebrand' },
  { title: 'Make It Official',     tag: 'Call to act' },
];

export const POSTERS = POSTER_META.map((m, i) => ({
  id: `poster-${i + 1}`,
  n: i + 1,
  ...m,
  file: `${i + 1}.png`,
  src: asset(`Design Graphics/${i + 1}.png`),
  thumb: `_derived/design/${i + 1}.jpg`,
}));

/* ---------------- App UI artboards (App UI Graphics 1–6) ----------------
   Shown exactly as supplied on the 3D phone and the fan — `thumb` is only the instant placeholder. */
const ARTBOARD_META = [
  { title: 'Net Worth Home', tag: 'Dashboard' },
  { title: 'Analytics',      tag: 'Charts' },
  { title: 'Budget',         tag: 'Planning' },
  { title: 'Income',         tag: 'Tracking' },
  { title: 'Transactions',   tag: 'Ledger' },
  { title: 'Accounts',       tag: 'Wallets' },
];

export const ARTBOARDS = ARTBOARD_META.map((m, i) => ({
  id: `artboard-${i + 1}`,
  n: i + 1,
  ...m,
  file: `Artboard ${i + 1}.png`,
  src: asset(`App UI Graphics/Artboard ${i + 1}.png`),
  thumb: `_derived/app/${i + 1}.jpg`,
}));

