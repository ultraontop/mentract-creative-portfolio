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

/* ---------------- Motion graphics (05) — one tab per piece ---------------- */
export const VIDEOS = [
  {
    id: 'claude',
    title: 'Mentract Services',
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
    title: 'Vex-O Web Teaser',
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

/* ---------------- Video editing (04) ----------------
   One entry per edit, shown in order in the Video Editing list. To add one:
     1. put the file in "Video Editing/" (keep it web-sized — under 25 MB if you upload through github.com)
     2. copy an entry below and change `src` to the file name, matching its exact upper/lower case (Vercel is case-sensitive)
   `poster` (a still image), `aspect` ('9 / 16' vertical, '16 / 9' wide, '1 / 1' square), `meta` and `note` are optional. */
export const EDITS = [
  {
    id: 'edit-1',
    title: 'Green Popup Market — Christmas Market',
    src: asset('Video Editing/video_editing_file.mp4'),
    poster: '_derived/video/edit-1.jpg',
    duration: 40.9,
    aspect: '9 / 16',
    meta: 'Vertical 9:16 · 1080×1920 · 0:40',
    note: 'Event footage cut to the beat — stalls, makers and crowd, ending on the date-and-venue card.',
  },
  {
    id: 'edit-2',
    title: 'Aala Maathra — Event Countdown',
    src: asset('Video Editing/Aala Maathra Event Countdown Video.mp4'),   // exact file name, spaces and capitals included
    poster: '_derived/video/edit-2.jpg',
    duration: 30.3,
    aspect: '9 / 16',
    meta: 'Vertical 9:16 · 1080×1920 · 0:30',
    note: 'Countdown teaser for the Aala Maathra concert — hosts on camera, day-count titles, closing on the line-up and date card.',
  },
];

/* ---------------- Graphic design: social / campaign posters (03, Design Graphics 1–9) ---------------- */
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

