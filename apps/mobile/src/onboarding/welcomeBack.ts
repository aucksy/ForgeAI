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
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reads the sign-in result tolerantly: compiles and runs before and after builder S lands. PURE. */
export function welcomeBackOf(done: unknown): WelcomeBack | null {
  if (!isObj(done) || !isObj(done.welcomeBack)) return null;
  const b = done.welcomeBack;
  const n = typeof b.workouts === 'number' && Number.isFinite(b.workouts) && b.workouts > 0 ? Math.floor(b.workouts) : 0;
  const code = typeof b.gymCode === 'string' && b.gymCode.trim() ? b.gymCode.trim().toUpperCase() : null;
  return {
    firstName: typeof b.firstName === 'string' ? b.firstName.trim() : '',
    workouts: n,
    photoUrl: typeof b.photoUrl === 'string' && b.photoUrl.trim() ? b.photoUrl : null,
    gymCode: code,
  };
}

const RECONNECT = 'Verify your number to reconnect to your gym.';

/** The back-mode head (J8). `restored` = the workouts restore has really finished. PURE. */
export function backWords(b: WelcomeBack, restored: boolean): { title: string; body: string } {
  const title = b.firstName ? `Welcome back, ${b.firstName}` : 'Welcome back';
  if (!restored) return { title, body: `Your workouts are coming back to this phone. ${RECONNECT}` };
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
