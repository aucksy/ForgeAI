/**
 * R-1060 (decision D1, 15 Dec 2026): the gym a member chose to "Verify later" on the join screen. Joining needs a
 * verified number, so "Verify later" does not join: it remembers the gym on this phone, and the Gym tab's door shows
 * that gym's verify card on top ("Join <gym>" + "Verify with WhatsApp") until she joins a gym.
 *
 * Builder J calls savePendingGym({ joinCode, gymName, first, last }) on "Verify later" and clearPendingGym() when a join goes
 * through. The door reads it on every focus (readPendingGym).
 * Kept in the meta table (this phone only, never backed up); Erase all data empties it.
 * The account it was saved under is kept too (review G4): a different account, or no account, never sees it
 * (and it is cleared). It expires after 60 days. Shared code: Android and iPhone alike.
 */
import { getStoredAccount } from '@/cloud/accountMeta';
import { getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

export const PENDING_GYM_KEY = 'pending_gym';
export const PENDING_GYM_DAYS = 60;

export interface PendingGym {
  joinCode: string;
  gymName: string;
  /** The account signed in when it was saved (null = none). */
  accountId: string | null;
  /** When it was saved (ms). */
  savedAt: number;
  /**
   * onboarding-signup-fixes D10 (review A2): the name typed on the join screen, so the door's join screen opens with
   * it filled in. Name only (trimmed, at most 40 characters each); the number is never kept.
   */
  first?: string;
  last?: string;
}

export const PENDING_NAME_MAX = 40;

/** A name part as kept: trimmed, at most 40 characters, or undefined when empty or not text. PURE. */
export function cleanPendingName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const t = raw.trim().slice(0, PENDING_NAME_MAX).trim();
  return t ? t : undefined;
}

/** first/last only when they hold a name (an old saved value has none and still reads). PURE. */
function nameParts(first: unknown, last: unknown): { first?: string; last?: string } {
  const f = cleanPendingName(first);
  const l = cleanPendingName(last);
  return { ...(f ? { first: f } : {}), ...(l ? { last: l } : {}) };
}

/** A gym code cleaned to its 6 letters or numbers, or null. PURE. */
function cleanCode(raw: unknown): string | null {
  const c = String(raw ?? '').replace(/[\s-]/g, '').toUpperCase();
  return /^[A-Z0-9]{6}$/.test(c) ? c : null;
}

/** The saved text as a pending gym; anything odd (or empty) is null. PURE. */
export function parsePendingGym(raw: string | null | undefined): PendingGym | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<PendingGym> | null;
    if (!v || typeof v !== 'object') return null;
    const joinCode = cleanCode(v.joinCode);
    const gymName = typeof v.gymName === 'string' ? v.gymName.trim().slice(0, 80) : '';
    if (!joinCode || !gymName || typeof v.savedAt !== 'number') return null;
    return {
      joinCode,
      gymName,
      accountId: typeof v.accountId === 'string' && v.accountId ? v.accountId : null,
      savedAt: v.savedAt,
      ...nameParts(v.first, v.last),
    };
  } catch {
    // quiet: a damaged value reads as "no gym waiting"; the next "Verify later" writes a good one
    return null;
  }
}

/**
 * Show the remembered gym's card? Only with no gym joined, under the SAME signed-in account it was saved under,
 * and for 60 days. PURE.
 */
export function pendingGymShown(p: PendingGym | null, o: { inGym: boolean; accountId: string | null; nowMs: number }): boolean {
  if (!p || o.inGym) return false;
  if (!p.accountId || !o.accountId || p.accountId !== o.accountId) return false;
  const age = o.nowMs - p.savedAt;
  return age >= 0 && age < PENDING_GYM_DAYS * 86_400_000;
}

/** The door's card for the remembered gym (prototype words, D1). PURE. */
export function pendingGymWords(gymName: string): { title: string; body: string; button: string; otherGym: string } {
  return {
    title: `Join ${gymName}`,
    body: `Verify your number with WhatsApp to join ${gymName}.`,
    button: 'Verify with WhatsApp',
    /** onboarding-signup-fixes D10 (F437): the text link under the card that opens the other ways in. */
    otherGym: 'Join a different gym',
  };
}

/** Which parts the Gym tab's no-gym door draws (onboarding-signup-fixes D10, F437). */
export interface DoorParts {
  /** "Gym added you" (F239): the one exception, above the remembered card whenever it has an answer. */
  addedYou: boolean;
  /** The remembered gym's card ("Join <gym>" + "Verify with WhatsApp"). */
  pending: boolean;
  /** "Join a different gym": under the remembered card until tapped. */
  otherLink: boolean;
  /** The gym-let-you-go notice, the join card, the perks and "Recommend MettleUp to my gym". */
  notice: boolean;
  joinCard: boolean;
  perks: boolean;
  recommend: boolean;
}

/**
 * The no-gym door: with a remembered gym only its card and "Join a different gym" show; the rest shows with no
 * remembered gym or after that link. "Gym added you" shows whenever a gym added this number. PURE.
 */
export function doorParts(i: { remembered: boolean; otherOpen: boolean; addedYou: boolean }): DoorParts {
  const rest = !i.remembered || i.otherOpen;
  return {
    addedYou: i.addedYou,
    pending: i.remembered,
    otherLink: i.remembered && !i.otherOpen,
    notice: rest,
    joinCard: rest,
    perks: rest,
    recommend: rest,
  };
}

/**
 * The name the join screen opens with from the door (D10): the account's name when it has one, else the name kept
 * with the remembered gym (only for that gym's code). PURE.
 */
export function doorStartName(i: {
  account: { first: string; last: string };
  pending: Pick<PendingGym, 'joinCode' | 'first' | 'last'> | null;
  code: string | null;
  fromDoor: boolean;
}): { first: string; last: string } {
  if (i.account.first.trim()) return i.account;
  const p = i.pending;
  if (!i.fromDoor || !p || !i.code || p.joinCode !== i.code.toUpperCase()) return i.account;
  if (!p.first && !p.last) return i.account;
  return { first: p.first ?? '', last: p.last ?? '' };
}

/** Its button opens the join screen for that gym (the number box and the WhatsApp step live there). PURE. */
export function pendingGymPath(p: Pick<PendingGym, 'joinCode'>): string {
  return `/j/${p.joinCode}?from=door`;
}

/** Remember the gym (builder J: "Verify later"). Never throws. */
export async function savePendingGym(g: { joinCode: string; gymName: string; first?: string; last?: string }): Promise<void> {
  try {
    const joinCode = cleanCode(g.joinCode);
    const gymName = String(g.gymName ?? '').trim().slice(0, 80);
    if (!joinCode || !gymName) {
      console.warn('[pending-gym] not saved: no usable gym code or name');
      return;
    }
    const account = await getStoredAccount().catch((e: unknown) => {
      console.warn('[pending-gym] could not read the account; treated as signed out', e);
      return null;
    });
    // D10: the typed name rides along (name only; the number is never saved).
    const value: PendingGym = { joinCode, gymName, accountId: account?.userId ?? null, savedAt: Date.now(), ...nameParts(g.first, g.last) };
    // TF-210: "Verify later" finishes setup at the same moment; a write beside setup's transaction locked the database.
    await enqueueWrite(() => setMeta(PENDING_GYM_KEY, JSON.stringify(value)));
  } catch (e) {
    console.warn('[pending-gym] could not save the gym to verify later', e);
  }
}

/** Forget it (a join went through, or the door found it is not hers). Never throws. */
export async function clearPendingGym(): Promise<void> {
  try {
    await enqueueWrite(() => setMeta(PENDING_GYM_KEY, ''));
  } catch (e) {
    console.warn('[pending-gym] could not clear the gym to verify later', e);
  }
}

/**
 * The remembered gym the door shows now, or null. A gym saved under another account, with no account now, or past
 * 60 days is cleared. Never throws.
 */
export async function readPendingGym(inGym: boolean): Promise<PendingGym | null> {
  try {
    const raw = await getMeta(PENDING_GYM_KEY);
    const p = parsePendingGym(raw);
    if (!p) return null;
    const account = await getStoredAccount().catch((e: unknown) => {
      console.warn('[pending-gym] could not read the account; treated as signed out', e);
      return null;
    });
    if (pendingGymShown(p, { inGym, accountId: account?.userId ?? null, nowMs: Date.now() })) return p;
    // Joined a gym, another account, signed out or too old: this card is no longer hers.
    await clearPendingGym();
    return null;
  } catch (e) {
    console.warn('[pending-gym] could not read the gym to verify later', e);
    return null;
  }
}
