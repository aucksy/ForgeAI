/**
 * R-1140 (F348): "We've updated our terms" (app/terms-changed.tsx) comes first: while it is on screen no gym page opens
 * over it. Continue and Back both close it (R-908), and then what waited opens.
 *
 * No import on purpose: app/+native-intent.tsx and app/_layout.tsx read this at the very start of the app.
 */
const OPENING_MS = 3000;
const CLOSED_MS = 300;

/** The page was asked for and is not on screen yet. */
let opening = false;
/** How many copies are on screen. */
let copies = 0;
let openingTimer: ReturnType<typeof setTimeout> | null = null;
let closedTimer: ReturnType<typeof setTimeout> | null = null;
let waiting: (() => void)[] = [];
let onClose: (() => void) | null = null;

function stopOpening(): void {
  opening = false;
  if (openingTimer) clearTimeout(openingTimer);
  openingTimer = null;
}
function stopClosed(): void {
  if (closedTimer) clearTimeout(closedTimer);
  closedTimer = null;
}

/** On screen, about to be, or closed less than 300 ms ago: until then what waited has not opened yet. */
export function termsPageUp(): boolean {
  return opening || copies > 0 || closedTimer !== null;
}

function safely(run: () => void): void {
  try {
    run();
  } catch (e) {
    console.warn('[terms] a page that waited for the terms page did not open', e);
  }
}

/** The page went away. The app may only be drawing it again (the gym's colours), so 300 ms pass first. */
function closed(): void {
  stopClosed();
  closedTimer = setTimeout(() => {
    closedTimer = null;
    const runs = waiting;
    waiting = [];
    runs.forEach(safely);
    if (onClose) safely(onClose);
  }, CLOSED_MS);
}

/** Right before the page is opened. It ends by itself after 3 seconds, so a page that never came up holds nothing. */
export function termsPageOpening(): void {
  stopClosed();
  stopOpening();
  opening = true;
  openingTimer = setTimeout(() => {
    stopOpening();
    if (!termsPageUp()) closed();
  }, OPENING_MS);
}

/** How many copies are on screen now (termsTickRun.termsSheetShown). */
export function termsPageCount(n: number): void {
  const before = copies;
  copies = n;
  if (n > 0) {
    stopOpening();
    stopClosed();
  } else if (before > 0 && !opening) closed();
}

/** Runs at once when the terms page is not up, else after it closed. */
export function afterTermsPage(run: () => void): void {
  if (termsPageUp()) waiting.push(run);
  else run();
}

/** One listener (app/_layout.tsx), called after all that waited. */
export function whenTermsPageCloses(cb: () => void): void {
  onClose = cb;
}

/** The welcome opened: what waited is forgotten (its gym code stays on the phone, shop/pendingInvite.ts). Also in tests. */
export function resetTermsFirst(): void {
  waiting = [];
  stopOpening();
  stopClosed();
}
