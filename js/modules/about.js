/* 02 — About me: side motion for the portrait stage + 3D accents, and the expandable Design / Video Editing / Motion list.
   The stage and accents slide in from the sides when the portrait reaches the middle of the screen and slide back out once it
   leaves (scrolling on into 03, or back up into 01), re-entering every time it returns. Only a class is toggled; the motion
   itself is CSS transform/opacity (GPU-composited), and the idle loops pause while the stage is out of view. */
import { $, $$, prefersReducedMotion } from './util.js';

export function initAbout() {
  const section = $('#about');
  if (!section) return;

  /* ---- side motion ---- */
  const visual = $('.about__visual', section);
  if (visual) {
    if ('IntersectionObserver' in window && !prefersReducedMotion()) {
      new IntersectionObserver(([e]) => visual.classList.toggle('is-in', e.isIntersecting), { rootMargin: '-14% 0px -14% 0px' })
        .observe(visual);
    } else {
      visual.classList.add('is-in');
    }
  }

  /* ---- expandable list: one row open at a time; a closed row's link can't be tabbed to ---- */
  const items = $$('.acc', section);
  const set = (item, open) => {
    item.classList.toggle('is-open', open);
    $('.acc__btn', item).setAttribute('aria-expanded', String(open));
    $('.acc__panel', item).inert = !open;
  };
  items.forEach((item) => set(item, item.classList.contains('is-open')));
  section.addEventListener('click', (e) => {
    const btn = e.target.closest('.acc__btn');
    if (!btn) return;
    const item = btn.closest('.acc');
    const open = !item.classList.contains('is-open');
    items.forEach((other) => set(other, other === item ? open : false));
  });
}
