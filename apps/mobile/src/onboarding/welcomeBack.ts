/**
 * R-1061 (review J3, J5, J8; decisions D21, D33, D34): a member back on a new phone. Builder S's sign-in hands the
 * welcome `welcomeBack` ({ firstName, workouts, photoUrl, gymCode }); the join screen opens in back mode. After her
 * WhatsApp proof the app finds her gym by her number: the same code as her old gym = join it; another gym = the
 * verified join screen so she chooses; none = the welcome finishes on the Gym tab door. PURE.
 */
export interface WelcomeBack {
  firstName: string;
  workouts: number;
  photoUrl: string | null;
  gymCode: string | null;
  /** The restored profile's gym name (D33). Optional: builder S's shape may not carry it yet (card hand-over). */
  gymName?: string | null;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reads the sign-in result tolerantly: compiles and runs before and after builder S lands. PURE. */
export function welcomeBackOf(done: unknown): WelcomeBack | null {
  if (!isObj(done)) return null;
  // Builder S's SignFirst says { kind: 'back', back }; the older shape said { welcomeBack }.
  const b = isObj(done.welcomeBack) ? done.welcomeBack : done.kind === 'back' && isObj(done.back) ? done.back : null;
  if (!b) return null;
  const n = typeof b.workouts === 'number' && Number.isFinite(b.workouts) && b.workouts > 0 ? Math.floor(b.workouts) : 0;
  const code = typeof b.gymCode === 'string' && b.gymCode.trim() ? b.gymCode.trim().toUpperCase() : null;
  return {
    firstName: typeof b.firstName === 'string' ? b.firstName.trim() : '',
    workouts: n,
    photoUrl: typeof b.photoUrl === 'string' && b.photoUrl.trim() ? b.photoUrl : null,
    gymCode: code,
    gymName: typeof b.gymName === 'string' && b.gymName.trim() ? b.gymName.trim().replace(/\s+/g, ' ') : null,
  };
}

const RECONNECT = 'Verify your number to reconnect to your gym.';

/** The back-mode head (J8). `restored` = the workouts restore has really finished. PURE. */
export function backWords(b: WelcomeBack, restored: boolean): { title: string; body: string } {
  const title = b.firstName ? `Welcome back, ${b.firstName}` : 'Welcome back';
  if (!restored) return { title, body: `We are bringing your workouts back to this phone. ${RECONNECT}` };
  if (b.workouts <= 0) return { title, body: RECONNECT };
  const count = b.workouts === 1 ? 'Your 1 workout is' : `Your ${b.workouts} workouts are`;
  return { title, body: `${count} back on this phone. ${RECONNECT}` };
}

/** Which gym she joins after the proof (J3, D33). PURE. */
export function backJoinTarget(i: { backCode: string | null; foundCode: string | null }): 'auto' | 'verified' | 'none' {
  const found = (i.foundCode ?? '').trim().toUpperCase();
  if (!found) return 'none';
  const back = (i.backCode ?? '').trim().toUpperCase();
  return back && back === found ? 'auto' : 'verified';
}

// ------------------------------------------------------------------ back mode with NO gym code (scenario H)

/** The gym the number search found (shop/findGym FoundGym, the fields used here). */
export interface BackFoundGym {
  gymId: string;
  gymName: string;
  joinCode: string;
}

export type BackFindRoute<G extends BackFoundGym = BackFoundGym> =
  | { kind: 'taken' }
  | { kind: 'auto'; gym: G }
  | { kind: 'verified'; gym: G }
  | { kind: 'pick'; gyms: G[] }
  | { kind: 'none' };

/** Two gym names are the same gym name: case, spaces and punctuation do not count. Blank never matches. PURE. */
export function sameGymName(a: string | null | undefined, b: string | null | undefined): boolean {
  const n = (v: string | null | undefined) => (v ?? '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, '');
  const x = n(a);
  return x !== '' && x === n(b);
}

/**
 * Back mode with no gym code (a reinstall: the code is almost always gone, D33). After her WhatsApp proof: the number
 * on another account wins (numberTaken); else the gyms that list her number. Exactly one of them has her restored gym
 * name: join it (J3). One gym, another name: its join screen verified, she confirms. Several, none with her name: pick.
 * None: the Gym tab door with the not-found words. PURE.
 */
export function backFindRoute<G extends BackFoundGym>(i: { taken: boolean; gymName: string | null | undefined; gyms: G[] }): BackFindRoute<G> {
  if (i.taken) return { kind: 'taken' };
  if (i.gyms.length === 0) return { kind: 'none' };
  const mine = i.gyms.filter((g) => sameGymName(g.gymName, i.gymName));
  if (mine.length === 1) return { kind: 'auto', gym: mine[0] };
  if (i.gyms.length === 1) return { kind: 'verified', gym: i.gyms[0] };
  return { kind: 'pick', gyms: i.gyms };
}

/** Words for the ways on after a back-mode proof (SPEC findNone; the pick note until G's pick screen takes a list). */
export const BACK_FIND_WORDS = {
  none: (shown: string) =>
    `No gym on MettleUp has ${shown} on its member list. Your gym may have another number for you, or it may not use MettleUp yet. If there is a MettleUp QR code at its front desk, scan it to join.`,
  pick: 'Your number is on the member list of more than one gym. Go to the Gym tab and tap “Verify with my phone number” to pick your gym.',
  /** The verify screen's sub line when the gym name is not known. */
  yourGym: 'your gym',
} as const;
