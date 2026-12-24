/**
 * R-687 G5 (feel review, 30 Nov 2026): a bell card opens a page AT its person. The row marked `data-found-row` is
 * brought fully on screen: clear of the sticky header at the top and of the phone's bottom bar, with the page's
 * search box (holding the person's name) just above it when both fit. Neha's receipt sat half cut under the four
 * money boxes on a computer, and on a phone the page landed mid-scroll with "Cancel receipt" under the thumb.
 *
 * The page scrolls the window (AppShell). Rows can still grow after the first paint (fonts, a list that loads), so
 * the place is measured again for 1.5 s, and never after the person has scrolled or typed themselves.
 *
 * G5 round 4 (30 Nov 2026): when the person fits on screen with the page at its top, the page shows its top (its
 * title, chips and search box), so a second tap on the same card lands exactly as the first did; and every landing
 * marks the person's row with a ring that stays until the person scrolls, taps or types (only one page of four had it).
 */
import { useEffect } from 'react';
import { color } from './kit';

const GAP = 8;
/** The person's own scroll, tap or typing: from then on the page is theirs. */
export const HANDS = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;

/** How far down the sticky or fixed bars cover the top of the screen, and from where they cover the bottom. */
function covers(): { top: number; bottom: number } {
  const vh = window.innerHeight;
  let top = 0;
  let bottom = vh;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('header, nav, [role="banner"]'))) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
    const r = el.getBoundingClientRect();
    // A full-height side menu (the computer's) covers nothing above or below a row.
    if (r.width === 0 || r.height === 0 || r.height > vh / 2) continue;
    if (cs.position === 'sticky') {
      // Where it sits once stuck, wherever the page is scrolled to now.
      const stuckAt = Number.parseFloat(cs.top);
      if (Number.isFinite(stuckAt)) top = Math.max(top, stuckAt + r.height);
      continue;
    }
    if (r.top <= 1) top = Math.max(top, r.bottom);
    else if (r.bottom >= vh - 1) bottom = Math.min(bottom, r.top);
  }
  return { top, bottom };
}

/** One placement from where the page is NOW. */
function place(row: HTMLElement, anchor: HTMLElement | null): void {
  const { top, bottom } = covers();
  const r = row.getBoundingClientRect();
  const a = anchor?.getBoundingClientRect() ?? null;
  // The page as it opens, at its top, when the row fits there clear of the bottom bar.
  if (window.scrollY > 0 && r.bottom + window.scrollY <= bottom - GAP) {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    return;
  }
  const rowClear = r.top >= top + 1 && r.bottom <= bottom - 1;
  const anchorShown = !a || (a.top >= top && a.bottom <= bottom);
  if (rowClear && anchorShown) return;
  // The search box just under the header, with the row below it ...
  let dy = (a ? a.top : r.top) - top - GAP;
  // ... unless that leaves the row cut at the bottom: then the row itself goes just under the header.
  if (r.bottom - dy > bottom - GAP) dy = r.top - top - GAP;
  if (Math.abs(dy) < 1) return;
  window.scrollTo({ top: window.scrollY + dy, behavior: 'instant' as ScrollBehavior });
}

/** Brings `row` fully on screen (see the top of this file). Returns the clean-up. */
export function landOn(row: HTMLElement, anchor: HTMLElement | null): () => void {
  let live = true;
  const again = () => {
    if (live && row.isConnected) place(row, anchor);
  };
  const main = document.querySelector('main') ?? document.body;
  const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(again);
  let timer: number | undefined;
  const stop = () => {
    live = false;
    seen?.disconnect();
    window.clearTimeout(timer);
    for (const e of HANDS) window.removeEventListener(e, stop, true);
  };
  again();
  for (const e of HANDS) window.addEventListener(e, stop, { capture: true, passive: true });
  seen?.observe(main);
  void document.fonts?.ready.then(again);
  timer = window.setTimeout(stop, 1500);
  return stop;
}

/** The ring's look, as one style sheet (code review 4, 30 Nov 2026): it was written into the row's own inline style,
 * and the clean-up put back what was there when the ring began, so a theme switch or a voided receipt in between
 * came back wrong. Now the ring is only an attribute, and the colours are the theme's own (they follow a switch).
 * A row whose look is drawn by a child (Joined in the app: a button holding a card) says so with data-ring-child,
 * and the child gets the same tint (feel review 4: Vikram got a thin outline where everyone else got a filled box). */
// R-1124 (picture review, 22 Dec 2026): a request row has no padding of its own, so its ring sits 5 px outside it; inside,
// it covered the first letters ("Is it their number?").
const RING_CSS = `[data-found-ring]{outline:2px solid ${color.accent}!important;outline-offset:-2px!important;background-color:${color.accentSoft}!important}
[data-found-ring][data-request-row]{outline-offset:5px!important;border-radius:4px;box-shadow:0 0 0 5px ${color.accentSoft}}
[data-found-ring][data-ring-child]{background-color:transparent!important}
[data-found-ring][data-ring-child]>*{box-shadow:inset 0 0 0 100vmax ${color.accentSoft}!important}`;

function ringSheet(): void {
  if (document.querySelector('style[data-found-ring-css]')) return;
  const s = document.createElement('style');
  s.setAttribute('data-found-ring-css', '');
  s.textContent = RING_CSS;
  document.head.append(s);
}

/**
 * Marks the found row: an outline ring and a soft tint (a table row on a computer draws no outline in every
 * browser, but it does draw its background). Returns the clean-up, which only takes the mark away again.
 */
export function ringRow(row: HTMLElement): () => void {
  ringSheet();
  row.setAttribute('data-found-ring', '');
  let on = true;
  const off = () => {
    if (!on) return;
    on = false;
    row.removeAttribute('data-found-ring');
    for (const e of HANDS) window.removeEventListener(e, off, true);
  };
  for (const e of HANDS) window.addEventListener(e, off, { capture: true, passive: true });
  return off;
}

/**
 * Lands on the page's `[data-found-row]` each time `key` changes to a value (a new person, the same card opened
 * again, the row first appearing once the list has loaded), and rings it until the person's own scroll, tap or typing.
 */
export function useLandOnFound(key: string | null): void {
  useEffect(() => {
    if (!key) return undefined;
    let stop: (() => void) | null = null;
    let unring: (() => void) | null = null;
    const frame = window.requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>('[data-found-row]');
      if (!row) return;
      const box = document.querySelector<HTMLElement>('main input[type="search"]');
      const anchor = box && box.getBoundingClientRect().top <= row.getBoundingClientRect().top ? box : null;
      stop = landOn(row, anchor);
      unring = ringRow(row);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      stop?.();
      unring?.();
    };
    // Only `key` says when to land: a re-render with the same person must not pull the page back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
