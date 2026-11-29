/**
 * R-653 (A-02, supabase 0121): "Which gym?". A mobile number on the logins of two or more BUSINESSES (branches of one
 * business count as one) no longer opens the login seen last, and Forgot PIN no longer resets every gym. The server
 * answers PICK_GYM with one line per business (gym name, role, date made); the person picks one and only that one
 * opens or is reset. PURE (no React, no network).
 */

/** One business the number signs in to, as the server lists it. */
export interface GymChoice {
  gymId: string;
  gymName: string;
  role: string;
  /** When the gym was made (ms since 1970); told apart two gyms with the same name. */
  madeAt: number;
}

/** The server said PICK_GYM: the screen shows the list, then calls again with the picked gym. */
export class PickGymError extends Error {
  constructor(public readonly gyms: GymChoice[]) {
    super('PICK_GYM');
    this.name = 'PickGymError';
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The server's `gyms` list, checked: every entry that is one. PURE. */
export function gymChoicesFrom(raw: unknown): GymChoice[] {
  if (!Array.isArray(raw)) return [];
  const out: GymChoice[] = [];
  for (const g of raw) {
    if (!isObj(g) || typeof g.gymId !== 'string' || !g.gymId) continue;
    const made = typeof g.madeAt === 'string' ? Date.parse(g.madeAt) : Number(g.madeAt);
    out.push({
      gymId: g.gymId,
      gymName: typeof g.gymName === 'string' && g.gymName.trim() ? g.gymName.trim() : 'Your gym',
      role: typeof g.role === 'string' ? g.role : '',
      madeAt: Number.isFinite(made) ? made : 0,
    });
  }
  return out;
}

/** A PICK_GYM answer, or null when the answer is something else. PURE. */
export function pickGymFrom(r: unknown): PickGymError | null {
  if (!isObj(r) || r.error !== 'PICK_GYM') return null;
  const gyms = gymChoicesFrom(r.gyms);
  return gyms.length > 1 ? new PickGymError(gyms) : null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The role as the Staff & sign-in rows say it. PURE. */
export function roleWord(role: string): string {
  if (role === 'owner') return 'Owner';
  if (role === 'trainer') return 'Trainer';
  return 'Staff';
}

/**
 * The button's words: "Iron Temple · Owner". Two gyms with the same name also get "on MettleUp since Nov 2026"
 * (India time), so the person can tell them apart ("made" read as the day the gym opened: fresh-reader check). PURE.
 */
export function gymChoiceLabel(all: readonly GymChoice[], c: GymChoice): string {
  const base = `${c.gymName} · ${roleWord(c.role)}`;
  const twin = all.some((o) => o.gymId !== c.gymId && o.gymName.toLowerCase() === c.gymName.toLowerCase());
  if (!twin || !c.madeAt) return base;
  const ist = new Date(c.madeAt + 330 * 60_000);
  return `${base} · on MettleUp since ${MONTHS[ist.getUTCMonth()]} ${ist.getUTCFullYear()}`;
}
