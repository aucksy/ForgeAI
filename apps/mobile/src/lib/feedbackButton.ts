/**
 * The floating feedback button (R-149, 28 Oct 2026): a small round button on every screen of the
 * member app, so testers can say what is wrong where it happens. Tap → a sheet: type, or tap Speak
 * (R-206: our server turns the recording into text with Groq's Whisper), then Send.
 *
 * PURE rules only (the screen and the store read them; test/lib/feedbackButton.test.ts):
 *  - where it may sit: the whole button, 16 dp in from the left or right edge (R-704), never over the top
 *    bar of a screen and never over the bottom (on a tab screen: the tab bar, the minimised workout bar and
 *    the demo strip; on any other screen: one pinned main button);
 *  - when it hides: switched off in Settings (unless a reply from the team waits unread, R-452), the
 *    keyboard is open, the feedback page itself, and the live workout screen (that screen has its own
 *    button in its top bar, clear of the set ticks, the rest timer and Finish);
 *  - the screen name sent with the message.
 */

export const FEEDBACK_BUTTON_SIZE = 48;
/** Room kept clear at the top: the status bar is added to it (a screen's back button and title). */
export const TOP_CLEAR = 76;
/** Room kept clear at the bottom of a TAB screen: the tab bar, the minimised workout bar, the demo strip. */
export const BOTTOM_CLEAR = 150;
/** R-704: room kept clear at the bottom of any other screen: one pinned main button and its margin. */
export const BOTTOM_CLEAR_NO_TABS = 96;
/**
 * R-704 G5 (picture reviewers): the Workout tab never shows the minimised-workout bar (its Up next card says
 * Resume instead, tracker/lib/miniBar.ts), so it keeps no room for it: the button sits lower, in the corner, 8 dp
 * above the demo strip (phone runs measured 52 dp of empty room there), clear of a routine card's "..." at rest.
 */
export const WORKOUT_TAB_CLEAR = BOTTOM_CLEAR - 44;
/**
 * R-704 (approval item 16, point 6): the whole button shows, this far in from the edge it docks to (it used to
 * tuck half behind the edge as a 24 dp tab, UAT A-01). It sits low in the corner by default. Whole, it can cover a
 * control at the right end of a row once a list scrolls under it; the member scrolls on, drags it, or switches it
 * off. R-704 escape: every scrolling screen keeps room at the end of its list (listEndRoom), so the last row
 * scrolls clear of it.
 */
export const CORNER_GAP = 16;
/**
 * Owner, 4 Nov 2026 (R-318): ON by default on every copy, Google Play included, in the early days, so members
 * send feedback. (The launch audit had proposed off on Play because the button can sit over a button; it tucks
 * in the bottom corner, and the member can drag it or switch it off.) To turn it off by default on
 * Play later, return `distribution === 'github'` here. A member's own choice in Settings always wins.
 * PURE: `saved` is the stored '1' / '0' (null = never chosen).
 */
export const FEEDBACK_BUTTON_ON_ON_PLAY = true;
export function feedbackButtonOn(saved: string | null | undefined, distribution: 'play' | 'github'): boolean {
  if (saved === '1') return true;
  if (saved === '0') return false;
  return distribution === 'github' || FEEDBACK_BUTTON_ON_ON_PLAY;
}

/** A finger that moves less than this is a tap, not a drag. */
export const DRAG_SLOP = 8;

export type DockSide = 'left' | 'right';
/** Where the member left the button: which edge, and how far down the free band (0 top … 1 bottom). */
export interface ButtonSpot {
  side: DockSide;
  y: number;
}
// 0.60.0 phone test (part G, both profiles): at 0.62 the button sat mid-screen on the right, over a
// list row's own "More" button once that row was scrolled to the middle. Lowest spot of the free band
// (still clear of the tab bar and a screen's main button), where list ends scroll out from under it.
export const DEFAULT_SPOT: ButtonSpot = { side: 'right', y: 1 };

/** Screens where the floating button never shows. */
/**
 * Screens where the floating button never shows. 0.60.0 phone test (part UH): on the Calendar the
 * docked button sat over the Sunday column and took a tap meant for a day, so the Calendar has none
 * (its grid fills the width; the Settings page and every other screen still reach feedback).
 */
// UAT A-01: and the workout-complete screen, whose main buttons sit where the tab would.
// (R-782's connect-your-gym page was on this list; R-1060 removed the page: its route now redirects to the Gym tab.)
const HIDDEN_ON = new Set(['/session/active', '/session/finish', '/plus-for-life', '/settings/feedback', '/calendar']);

/**
 * R-908 (owner, 5 Dec 2026 ~15:15 IST, "Yes, hide it"): consent and join screens have no round button. On the
 * terms sheet it sat on the "Get news from your gym" switch at large text (phone run 47485024837) and on the join
 * screen on the sharing switch (the join-box flow opened Help). Help stays in Settings > Help and feedback.
 * A path counts when it is the entry or starts with it (the join link carries a code: /j/<code>).
 * R-917 / R-872: and the join's next step, "Verify your gym membership" (/verify-gym): on his phone's text size the
 * button sat on the privacy lines' words at rest (phone run 47550851706); the welcome's verify step has none either.
 */
export const HIDDEN_ON_SHEETS: readonly string[] = ['/terms-changed', '/j', '/verify-gym'];

function hiddenOn(path: string): boolean {
  return HIDDEN_ON.has(path) || HIDDEN_ON_SHEETS.some((p) => path === p || path.startsWith(`${p}/`));
}

export interface ScreenRoom {
  width: number;
  height: number;
  insetTop: number;
  insetBottom: number;
  /** R-704: room kept clear at the bottom on this screen (bottomClearFor); default BOTTOM_CLEAR. */
  bottomClear?: number;
}

/** The tab screens: they have the tab bar (and the minimised-workout bar and demo strip) at the bottom. */
const TAB_PATHS = new Set(['/', '/workout', '/profile', '/progress', '/shop', '/coach']);

/**
 * R-872 (family fix, 6 Dec 2026): the button never rests on top of a screen's content. Every screen where it shows
 * keeps a clear STRIP at its bottom that content never enters (the button, and STRIP_GAP above and below), and the
 * button rests inside it. Stack screens: the root navigator pads the screen by screenStrip (app/_layout.tsx). Tab
 * screens: the tab bar draws the strip as a spacer on top of itself (tabSpacer) and reports its own height, and the
 * button rests STRIP_GAP inside that spacer. Before this the button floated over every screen and covered whatever
 * scrolled under it (release run 47626599069: the trainer-share switch on What my gym can see; Device QA
 * 46892192339: the Gym tab card). The per-screen fixes before it (hidden screens, end-of-list room, one card's
 * clearance) never removed that cause.
 */
export const STRIP_GAP = 8;
export const BUTTON_STRIP = FEEDBACK_BUTTON_SIZE + 2 * STRIP_GAP;

/** The tab bar's own height (tabs row, minimised-workout bar, demo strip, bottom inset), without the spacer. */
export interface TabBarRoom {
  tabBarHeight: number;
  insetBottom: number;
}

/**
 * How much room the bottom of this screen keeps clear below the resting button. PURE.
 * R-872: a Stack screen's strip already sits above the phone's bottom inset, so only STRIP_GAP. A tab screen rests
 * STRIP_GAP above the measured tab bar (inside its spacer); until the tab bar has measured itself the old room is
 * returned (the host does not draw the button on a tab screen before that).
 */
export function bottomClearFor(pathname: string, tab?: TabBarRoom | null): number {
  const path = normalPath(pathname);
  if (!TAB_PATHS.has(path)) return STRIP_GAP;
  if (!tab || !(tab.tabBarHeight > 0)) return BOTTOM_CLEAR;
  return Math.max(0, tab.tabBarHeight - Math.max(0, tab.insetBottom)) + STRIP_GAP;
}

/** Is this one of the tab screens (the tab bar draws their strip)? PURE. */
export function isTabPath(pathname: string): boolean {
  return TAB_PATHS.has(normalPath(pathname));
}

/**
 * A root Stack route name (src/app file) as the address the button reads; null for a group such as "(tabs)" or an
 * expo-router special screen such as "+not-found" (code review). PURE.
 */
export function routeNamePath(routeName: string): string | null {
  if (routeName.startsWith('(') || routeName.startsWith('+')) return null;
  const parts = routeName.split('/').filter(Boolean);
  if (parts[parts.length - 1] === 'index') parts.pop();
  return normalPath(`/${parts.join('/')}`);
}

/**
 * R-872: the strip a root Stack screen keeps at its bottom (dp), the phone's bottom inset included (the screen is told
 * its bottom inset is used up, so it never adds it twice). 0 when the member switched the button off, while the
 * keyboard is open (the button hides then), for the tab group (its tab bar draws the strip) and where the button
 * never shows. It follows the setting, not a team reply that brings the button back for a while (R-452), so a page
 * never jumps on its own. PURE.
 */
export function screenStrip(p: { routeName: string; enabled: boolean; keyboardOpen: boolean; insetBottom: number; fills?: boolean }): number {
  if (p.keyboardOpen || p.fills || !buttonRestsOn(p)) return 0;
  return BUTTON_STRIP + Math.max(0, p.insetBottom);
}

/** Does the round button rest on this root Stack screen (switched on, and not a screen where it never shows)? PURE. */
export function buttonRestsOn(p: { routeName: string; enabled: boolean }): boolean {
  if (!p.enabled) return false;
  const path = routeNamePath(p.routeName);
  return path !== null && !hiddenOn(path);
}

/**
 * R-1410 (owner, 29 Dec 2026: "a persistent black bar right above the navigation bar"): R-872's strip cut every page 64 dp
 * short, all the time. Now a page that scrolls runs down to the tab bar (or the phone's edge) and keeps that room at the
 * END of its own list (listEndRoom), so the end of a page looks as before and nothing is cut in the middle. The button
 * floats over the page and steps aside while the member scrolls down (buttonAfterScroll). The strip stays only under a
 * page that does not say it fills (components/ui/PageFill.tsx): a page with a pinned bottom bar, a chat, an exercise picker.
 *
 * The spacer the tab bar draws on top of itself: only for a tab page that does not fill (Coach, switched off). PURE.
 */
const TABS_THAT_DO_NOT_FILL: ReadonlySet<string> = new Set(['coach']);
export function tabFills(tab: string | undefined): boolean {
  return tab !== undefined && !TABS_THAT_DO_NOT_FILL.has(tab);
}
export function tabSpacer(p: { enabled: boolean; tab: string | undefined }): number {
  return p.enabled && !tabFills(p.tab) ? BUTTON_STRIP : 0;
}

/** R-1410: what the button remembers of a page's scroll: where it was, and the point where the direction last turned. */
export interface ScrollTrack {
  y: number;
  turn: number;
  down: boolean;
}
export const SCROLL_START: ScrollTrack = { y: 0, turn: 0, down: false };
/** A scroll shorter than this (dp) in one direction does not move the button. */
export const STEP_ASIDE_AFTER = 8;
/**
 * R-1410: after a scroll, does the button step aside? Down (the member reads on): yes, so it never covers the row she wants
 * to tap. Up, at the very top, and at the very end (the list keeps room for it there): no. null = as it was. A bounce past
 * an edge counts as that edge. PURE.
 */
export function buttonAfterScroll(was: ScrollTrack, at: { y: number; viewHeight: number; contentHeight: number }): { track: ScrollTrack; aside: boolean | null } {
  const max = Math.max(0, at.contentHeight - at.viewHeight);
  const y = Number.isFinite(at.y) ? Math.min(max, Math.max(0, at.y)) : was.y;
  if (y <= 1 || y >= max - 1) return { track: { y, turn: y, down: y > was.y }, aside: false };
  if (y === was.y) return { track: was, aside: null };
  const down = y > was.y;
  const turn = down === was.down ? was.turn : was.y;
  return { track: { y, turn, down }, aside: Math.abs(y - turn) >= STEP_ASIDE_AFTER ? down : null };
}

/** R-704 escape: the gap kept between the last row of a list, scrolled to its end, and the round button. */
export const LIST_END_GAP = 8;
/** The tab bar's height above the phone's bottom inset (10 dp top padding + a 48 dp tab); never more. */
export const TAB_BAR_HEIGHT = 58;
/**
 * R-704 escape (30 Nov 2026, phone run of part G for R-716): the round button sat over a routine folder's "..."
 * at the end of a row on the Workout tab, and a tap meant for the menu opened Help. The family: the button covers
 * tappable things at the bottom right of any scrolling screen. The fix: every scrolling screen where the button
 * shows keeps this much empty room at the end of its list, so the last row scrolls up clear of the button at its
 * resting spot (the bottom of its free band). The one value every screen reads (components/BubbleRoom.tsx);
 * test/lib/bubbleListRoom.test.ts fails for a scrolling screen without it.
 * Measured from the bottom of the scrolling area: a tab screen's list ends at the tab bar (so the bar's height is
 * taken off), any other screen's list runs to the bottom of the phone (so the bottom inset is added). The room is
 * kept even when the member switched the button off: a reply from the team brings it back (R-452), and the end of
 * a list does not jump when the setting changes. Screens where the button never shows keep none. PURE.
 * R-872 (6 Dec 2026): the strip at the bottom of every screen kept the last row clear, so this was 0 everywhere.
 * R-1410 (29 Dec 2026): a page that fills to the bottom has no strip under it, so its list keeps exactly the strip's room
 * at its end (`rests`: the button rests on this page; `fills`: no strip is drawn under it). 0 where the strip is drawn.
 * It follows the setting, as the strip did. The phone's bottom inset is added by the page itself (R-934).
 */
export function listEndRoom(p: { rests: boolean; fills: boolean }): number {
  return p.rests && p.fills ? BUTTON_STRIP : 0;
}

/** The top and bottom limits for the button's top edge. A tiny screen still gets one spot. */
export function freeBand(room: ScreenRoom): { minY: number; maxY: number } {
  const minY = Math.max(0, room.insetTop) + TOP_CLEAR;
  const maxY = room.height - Math.max(0, room.insetBottom) - (room.bottomClear ?? BOTTOM_CLEAR) - FEEDBACK_BUTTON_SIZE;
  return maxY >= minY ? { minY, maxY } : { minY, maxY: minY };
}

const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : DEFAULT_SPOT.y);

/** The button's top-left corner for a saved spot. */
export function spotToXY(spot: ButtonSpot, room: ScreenRoom): { x: number; y: number } {
  const { minY, maxY } = freeBand(room);
  const x = spot.side === 'left' ? CORNER_GAP : room.width - CORNER_GAP - FEEDBACK_BUTTON_SIZE;
  return { x, y: Math.round(minY + clamp01(spot.y) * (maxY - minY)) };
}

/** Let go after a drag: dock to the nearer edge and stay inside the free band. */
export function spotFromDrop(x: number, y: number, room: ScreenRoom): ButtonSpot {
  const { minY, maxY } = freeBand(room);
  const side: DockSide = x + FEEDBACK_BUTTON_SIZE / 2 < room.width / 2 ? 'left' : 'right';
  const span = maxY - minY;
  const at = span > 0 ? (Math.min(maxY, Math.max(minY, y)) - minY) / span : 0;
  return { side, y: Math.round(at * 1000) / 1000 };
}

/** A saved spot read back; anything odd is the default. */
export function parseSpot(raw: string | null | undefined): ButtonSpot {
  if (!raw) return DEFAULT_SPOT;
  try {
    const v = JSON.parse(raw) as { side?: unknown; y?: unknown };
    const side = v.side === 'left' || v.side === 'right' ? v.side : null;
    if (!side || typeof v.y !== 'number' || !Number.isFinite(v.y)) return DEFAULT_SPOT;
    return { side, y: clamp01(v.y) };
  } catch {
    return DEFAULT_SPOT; // quiet: a damaged saved spot is simply the default spot
  }
}

/**
 * Does the floating button show on this screen right now? R-452: a reply from the MettleUp team that is not
 * read yet (`unread`) brings it back even when the member switched it off, until they read the reply.
 * R-704 escape (30 Nov 2026, phone run 46401901623): `undoBars` = how many Undo bars are on screen now
 * (lib/undoBarsShowing.ts). While one shows the button hides, so a tap on "Undo" is never a tap on the button;
 * it comes back when the bar goes (about 6 s). It hides rather than moves up, so it never jumps.
 */
export function showsFloatingButton(p: { pathname: string; enabled: boolean; keyboardOpen: boolean; unread?: number; undoBars?: number }): boolean {
  if ((!p.enabled && !(p.unread && p.unread > 0)) || p.keyboardOpen) return false;
  if (p.undoBars && p.undoBars > 0) return false;
  return !hiddenOn(normalPath(p.pathname));
}

function normalPath(pathname: string): string {
  const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

/**
 * The screen name sent with a message: the address without ids or codes, so it names the screen and
 * never a member's record ("exercise/:id", "j/:code"). "home" for the first tab.
 */
export function feedbackScreenName(pathname: string): string {
  const parts = normalPath(pathname)
    .split('/')
    .filter(Boolean)
    .map((s) => (/\d/.test(s) || s.length > 24 ? ':id' : s.toLowerCase()));
  const name = parts.join('/');
  return (name || 'home').slice(0, 120);
}

/** The words a member reads (member-words skill, R-98). */
export const FEEDBACK_BUTTON_WORDS = {
  button: 'Send feedback about this screen',
  intro: 'Ask about this screen. You often get an answer in a few seconds. Or tell us what is wrong here.',
  placeholder: 'Type here, or tap Speak',
  hideHow: 'To turn off this round button: Settings → "Help and feedback".',
  switchTitle: 'Show the feedback button on every screen',
  switchCaption: 'Drag the round button up or down to move it out of your way.',
} as const;

/** How the message was written: the member tapped "Speak" first, or only typed. */
export type FeedbackInput = 'voice' | 'typed';
