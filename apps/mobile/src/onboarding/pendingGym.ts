/**
 * R-1060 (decision D1, 15 Dec 2026): the gym a member chose to "Verify later" on the join screen. Joining needs a
 * verified number, so "Verify later" does not join: it remembers the gym on this phone, and the Gym tab's door shows
 * that gym's verify card on top ("Join <gym>" + "Verify with WhatsApp") until she joins a gym.
 *
 * Builder J calls savePendingGym({ joinCode, gymName }) on "Verify later" and clearPendingGym() when a join goes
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
    return { joinCode, gymName, accountId: typeof v.accountId === 'string' && v.accountId ? v.accountId : null, savedAt: v.savedAt };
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
export function pendingGymWords(gymName: string): { title: string; body: string; button: string } {
  return {
    title: `Join ${gymName}`,
    body: `Verify your number with WhatsApp to join ${gymName}.`,
    button: 'Verify with WhatsApp',
  };
}

/** Its button opens the join screen for that gym (the number box and the WhatsApp step live there). PURE. */
export function pendingGymPath(p: Pick<PendingGym, 'joinCode'>): string {
  return `/j/${p.joinCode}?from=door`;
}

/** Remember the gym (builder J: "Verify later"). Never throws. */
export async function savePendingGym(g: { joinCode: string; gymName: string }): Promise<void> {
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
    const value: PendingGym = { joinCode, gymName, accountId: account?.userId ?? null, savedAt: Date.now() };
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
