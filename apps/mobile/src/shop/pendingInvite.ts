/**
 * Invite link: a gym's link (https://app.mettleup.fit/j/RAMS01, or the old forgeai.aakashpahuja.in) tapped on a phone that has
 * not been set up yet. The first start shows the welcome flow INSTEAD of the app's screens
 * (app/_layout.tsx), so the link's own screen cannot open yet: the code is kept here and the
 * "Join <gym>" screen opens once the welcome flow is done.
 *
 * Audit C6-7: also saved on the phone (only the 6-character code and the time), so a member who
 * closes the app during setup — or whose phone closes it — still gets "Join <gym>" when setup ends.
 * Kept for 7 days; cleared the moment a screen takes it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Where gym links live, newest first (MettleUp, R-105). The first is the address the app writes;
 * every one of them is read, for good: the old address stays on printed posters and in old messages.
 * The panel builds the same links (apps/dashboard src/crm/shop/invite.ts).
 */
export const INVITE_HOSTS = ['app.mettleup.fit', 'forgeai.aakashpahuja.in'] as const;
export const INVITE_HOST: string = INVITE_HOSTS[0];

const CODE = /^[A-Za-z0-9]{6}$/;

/**
 * Is this a link's host one of the gym links' own? Its www. form and an explicit :443/:80 port
 * count (review of wave 4a); anything else — another site, a look-alike — does not. PURE.
 */
export function isInviteHost(host: string): boolean {
  const h = host.toLowerCase().replace(/:(443|80)$/, '').replace(/^www\./, '');
  return (INVITE_HOSTS as readonly string[]).includes(h);
}

/** The gym code in an invite URL (https://<a gym-link host>/j/CODE, mettleup://j/CODE or forgeai://j/CODE), else null. PURE. */
export function inviteCodeFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /^(?:https?:\/\/([^/?#]+)|(?:mettleup|forgeai):\/)\/j\/([^/?#]+)/i.exec(url.trim());
  if (!m) return null;
  if (m[1] !== undefined && !isInviteHost(m[1])) return null;
  let raw = m[2];
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return CODE.test(raw) ? raw.toUpperCase() : null;
}

let pending: string | null = null;
/**
 * join-one-journey A2: where the waiting code came from. A tapped link opens at once, as always; a code that Play gave
 * late waits while a workout is open (app/_layout.tsx openWaitingInvite). Null = nothing waits.
 */
export type InviteFrom = 'link' | 'play';
let pendingFrom: InviteFrom | null = null;
/** Did the phone keep the last write? (pendingSaved) */
let savedOk = true;

/** Where the waiting codes are saved, and for how long they wait. */
export const PENDING_LINK_STORAGE_KEY = 'forgeai-pending-link';
export const PENDING_LINK_KEEP_MS = 7 * 24 * 60 * 60 * 1000;

/** Saves what is waiting now (both kinds), in order: a later save never lands under an earlier one. */
let saving: Promise<void> = Promise.resolve();
function saveWaiting(): void {
  const invite = pending;
  const checkIn = pendingCheckIn;
  const play = invite && pendingFrom === 'play' ? { from: 'play' } : {};
  saving = saving.then(async () => {
    try {
      if (!invite && !checkIn) await AsyncStorage.removeItem(PENDING_LINK_STORAGE_KEY);
      else await AsyncStorage.setItem(PENDING_LINK_STORAGE_KEY, JSON.stringify({ invite, checkIn, at: Date.now(), ...play }));
      savedOk = true;
    } catch (e) {
      savedOk = false;
      console.warn('[ForgeErr] pending gym link: could not save', e);
    }
  });
}

/** Did the phone save what waits now? A gym code from Play is marked as read only then. Never throws. */
export async function pendingSaved(): Promise<boolean> {
  await saving;
  return savedOk;
}

/**
 * After a restart: put a saved, still-fresh code back in memory (what is already there wins), so
 * the screens open once setup is done. Never throws.
 */
export async function restorePendingLinks(nowMs: number = Date.now()): Promise<void> {
  await saving;
  try {
    const raw = await AsyncStorage.getItem(PENDING_LINK_STORAGE_KEY);
    if (!raw) return;
    const v = JSON.parse(raw) as { invite?: unknown; checkIn?: unknown; at?: unknown; from?: unknown } | null;
    const at = typeof v?.at === 'number' ? v.at : NaN;
    if (!(nowMs - at >= 0 && nowMs - at < PENDING_LINK_KEEP_MS)) {
      await AsyncStorage.removeItem(PENDING_LINK_STORAGE_KEY);
      return;
    }
    const ok = (c: unknown) => (typeof c === 'string' && CODE.test(c) ? c.toUpperCase() : null);
    if (!pending) {
      pending = ok(v?.invite);
      pendingFrom = pending ? (v?.from === 'play' ? 'play' : 'link') : null;
    }
    pendingCheckIn = pendingCheckIn ?? ok(v?.checkIn);
  } catch (e) {
    console.warn('[ForgeErr] pending gym link: could not read', e);
  }
}

/** `from` left out: the code already waiting keeps where it came from; any other code counts as a link. */
export function setPendingInvite(code: string | null, from?: InviteFrom): void {
  pendingFrom = code == null ? null : (from ?? (code === pending ? pendingFrom : null) ?? 'link');
  pending = code;
  saveWaiting();
}

/** Where the waiting code came from, or null when none waits. */
export function pendingInviteFrom(): InviteFrom | null {
  return pending ? pendingFrom : null;
}

/** The waiting code, left waiting (the welcome screen shows a code kept from a link or typed there). */
export function peekPendingInvite(): string | null {
  return pending;
}

/** The waiting code, once: whoever takes it opens the screen. */
export function takePendingInvite(): string | null {
  const c = pending;
  pending = null;
  pendingFrom = null;
  if (c) saveWaiting();
  return c;
}

/**
 * join-one-journey F477 (cause b): this gym's join is made, or its page is open: the waiting code of the same gym goes,
 * also when only the phone's storage still holds it (after a restart), so the old link never opens the page again. The
 * code of another gym and a waiting check-in stay. Returns the code it dropped, else null. Never throws.
 */
export async function finishInvite(code: string): Promise<string | null> {
  await restorePendingLinks();
  if (pending?.toUpperCase() !== code.trim().toUpperCase()) return null;
  const dropped = takePendingInvite();
  await saving;
  return dropped;
}

// QR self check-in (15 Oct 2026): a check-in poster (/c/CODE) scanned on a phone not set up yet is
// kept the same way, and its "Check in at <gym>" screen opens once the welcome flow is done.
let pendingCheckIn: string | null = null;

export function setPendingCheckIn(code: string | null): void {
  pendingCheckIn = code;
  saveWaiting();
}

/** The waiting check-in code, left waiting. */
export function peekPendingCheckIn(): string | null {
  return pendingCheckIn;
}

/** The waiting check-in code, once. */
export function takePendingCheckIn(): string | null {
  const c = pendingCheckIn;
  pendingCheckIn = null;
  if (c) saveWaiting();
  return c;
}

/** The page of a link that took its waiting code when it opened ("/j/CODE" or "/c/CODE"), until the start step reads it. */
let pageTook: string | null = null;

/** InviteScreen and CheckInScreen: this page has the code now (null = none waited, so nothing would be lost). */
export function notePageTook(page: 'j' | 'c', code: string | null): void {
  if (code) pageTook = `/${page}/${code}`;
}

/** The page that took a waiting code, once (app/_layout.tsx, keepsLinkPage). */
export function takePageTook(): string | null {
  const p = pageTook;
  pageTook = null;
  return p;
}

/** Called after keepLinksOver put the links back (app/_layout.tsx: the welcome shows the gym, and Play is asked anew). */
let onLinksKept: (() => void) | null = null;
export function whenLinksKept(cb: (() => void) | null): void {
  onLinksKept = cb;
}

/**
 * join-one-journey A2 (S23): an erase on the sign-in screens ("Erase and start fresh") must not lose the gym of the QR
 * that brought her here: the waiting gym link and check-in (in memory, else saved) are put back after it, also when it
 * fails. A tapped link wins over a code that Play gave meanwhile. No Play mark is written. Never for the erase in
 * Settings, which leaves no gym behind.
 */
export async function keepLinksOver<T>(run: () => Promise<T>): Promise<T> {
  await restorePendingLinks();
  const invite = pending;
  const from = pendingFrom;
  const checkIn = pendingCheckIn;
  try {
    return await run();
  } finally {
    if (invite && (!pending || pendingFrom === 'play')) {
      pending = invite;
      pendingFrom = from;
    }
    pendingCheckIn = pendingCheckIn ?? checkIn;
    if (pending || pendingCheckIn) saveWaiting();
    onLinksKept?.();
  }
}
