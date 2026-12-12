/**
 * The opening screen (index.html) is on screen from the first paint; this takes it away.
 *
 * - It appears once per full page load. Moving between pages never brings it back.
 * - The app starts, checks the session and loads its data underneath meanwhile: nothing waits for it.
 * - It leaves once its entrance has played and the session check is over. A slow check
 *   doesn't hold it: at MAX_MS the page's own skeleton takes over.
 * - A tap, click or key press ends it early, as soon as the app is ready.
 * - With reduced motion there is no entrance to wait for.
 */
export const INTRO_MS = 2300;
export const MAX_MS = 3000;
const FADE_MS = 450;

const prefersReducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

let logo = null;
/** The animated logo's SVG. Taken from the page, so its drawing is only downloaded once. */
export const logoMarkup = () => logo;

let current = null;

export function startSplash({ intro = prefersReducedMotion() ? 0 : INTRO_MS, max = MAX_MS } = {}) {
  const el = document.getElementById('tripzy-splash');
  if (!el || current) return;
  logo = el.querySelector('svg')?.outerHTML ?? null;

  // How long it has been visible already: the scripts may have taken longer than the intro.
  const paint = performance.getEntriesByType?.('paint')?.[0]?.startTime;
  const shown = paint === undefined ? 0 : Math.max(0, performance.now() - paint);

  let ready = false;
  let played = false;
  let timers = [];
  const leave = () => {
    if (!current) return;
    current = null;
    timers.forEach(clearTimeout);
    ['pointerdown', 'keydown'].forEach((type) => window.removeEventListener(type, skip));
    el.classList.add('tz-leaving');
    setTimeout(() => el.remove(), FADE_MS);
  };
  const check = () => {
    if (ready && played) leave();
  };
  function skip() {
    played = true;
    check();
  }
  current = {
    ready() {
      ready = true;
      check();
    },
  };
  ['pointerdown', 'keydown'].forEach((type) => window.addEventListener(type, skip));
  timers = [setTimeout(skip, Math.max(0, intro - shown)), setTimeout(leave, Math.max(0, max - shown))];
}

/** The app knows whether someone is signed in: there is something to show. */
export const splashReady = () => current?.ready();
