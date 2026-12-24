/**
 * Final-merge item 5 (R-1061 + R-1060, 15 Dec 2026): welcome-back mode, her number is on the member list of SEVERAL
 * gyms. The welcome finishes on the Gym tab and opens Find my gym's "Pick your gym" (/find-gym?pick=back) with the
 * gyms already found, so she never verifies with WhatsApp a second time. Memory only (never saved): a restart drops
 * it, and Find my gym then simply asks for the proof again. The proof is the same short-lived one the back mode used.
 */
export interface BackPickGym {
  gymId: string;
  gymName: string;
  joinCode: string;
}

/** The proof is good for this long after the WhatsApp answer (the same 14 minutes as the back-mode join). */
export const BACK_PICK_MS = 14 * 60 * 1000;

/** The route Find my gym opens for the list. */
export const BACK_PICK_PATH = '/find-gym?pick=back';

let held: { gyms: BackPickGym[]; proof: string; mobile: string | null; at: number } | null = null;

/**
 * Keep the list for Find my gym (a QA build's made-up answer passes proof 'qa'). `mobile` = the 10-digit number that the
 * proof is for (join-one-journey B2): the join of the gym she picks needs it, and names it on "Join <gym>".
 */
export function holdBackPick<G extends BackPickGym>(gyms: G[], proof: string | null, mobile: string | null, now: number = Date.now()): void {
  held = gyms.length > 1 ? { gyms: gyms.map((g) => ({ ...g })), proof: proof ?? 'qa', mobile: mobile || null, at: now } : null;
}

/** A list waits (the welcome then opens Find my gym on it). */
export function backPickWaiting(now: number = Date.now()): boolean {
  return held != null && (held.proof === 'qa' || now - held.at < BACK_PICK_MS);
}

/** Find my gym takes the list once; null when none waits or the proof ran out. */
export function backPickList<G extends BackPickGym = BackPickGym>(now: number = Date.now()): { gyms: G[]; proof: string; mobile: string | null } | null {
  const h = held;
  held = null;
  if (!h || (h.proof !== 'qa' && now - h.at >= BACK_PICK_MS)) return null;
  return { gyms: h.gyms as G[], proof: h.proof, mobile: h.mobile };
}

/** Back mode starts again or is left: the list goes. */
export function dropBackPick(): void {
  held = null;
}
