/**
 * R-1059 (review J1, J11; decision D18): "This number is on another account". After every WhatsApp proof while signed
 * in, the app asks the server (supabase 0164 member_number_taken) whether the number is the phone sign-in of ANOTHER
 * MettleUp account. If so, the join waits: she can sign in with that account (only when this phone holds no workouts
 * of the current account, so nothing is stranded), use another number, or verify later. No answer (offline, a timeout,
 * a server error) never joins: one retry, then the "could not check" line; only an old server without the function
 * answers "not taken". Never "You are still in <gym>" (D1). PURE.
 */
export const NUMBER_TAKEN_WORDS = {
  title: 'This number is on another account',
  body: (shown: string) => `${shown} is the sign-in number of another MettleUp account. One number can belong to one account only.`,
  signIn: 'Sign in with that account',
  another: 'Use another number',
  later: 'Verify later',
  moveLine: 'To switch to that account, sign out in Settings, then sign in with it.',
} as const;


/**
 * The answer to "is this number on another account?". 'no-answer' = the app could not find out (offline, a timeout, a
 * server error, a lapsed sign-in, a bad proof): the join must NOT go on blind; the screen shows its "could not check"
 * line and the button tries again (review fix, 15 Dec 2026).
 */
export type NumberCheck = 'taken' | 'free' | 'no-answer';

/** PostgREST / Postgres "no such function": a server from before 0164. */
const NO_FUNCTION = new Set(['PGRST202', '42883']);

export function numberCheckFrom(data: unknown, error: { code?: string } | null): NumberCheck {
  // Accepted: an old server without member_number_taken lets the join go on as before (0164 is live since 15 Dec 2026,
  // so this only covers a rollback). Every other error is "no answer", never "not taken".
  if (error) return error.code && NO_FUNCTION.has(error.code) ? 'free' : 'no-answer';
  if (typeof data !== 'object' || data === null) return 'no-answer';
  const d = data as { ok?: unknown; taken?: unknown };
  if (d.ok !== true || typeof d.taken !== 'boolean') return 'no-answer';
  return d.taken ? 'taken' : 'free';
}

/** One try's result: `transport` = no reply reached us (a timeout, a network error, a thrown call). */
export type NumberCheckTry = { check: NumberCheck; transport: boolean };

/** A timeout or network error is tried ONCE more; a real reply (taken, free, or a server's own error) is final. */
export async function numberCheckWithRetry(tryOnce: () => Promise<NumberCheckTry>): Promise<NumberCheck> {
  const first = await tryOnce();
  if (first.check !== 'no-answer' || !first.transport) return first.check;
  return (await tryOnce()).check;
}

export function numberTakenButtons(workoutsHere: number): { signIn: boolean; another: boolean; later: boolean; moveLine: boolean } {
  const signIn = workoutsHere === 0;
  return { signIn, another: true, later: true, moveLine: !signIn };
}
