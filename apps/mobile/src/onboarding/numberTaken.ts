/**
 * R-1059 (review J1, J11; decision D18): "This number is on another account". After every WhatsApp proof while signed
 * in, the app asks the server (supabase 0164 member_number_taken) whether the number is the phone sign-in of ANOTHER
 * MettleUp account. If so, the join waits: she can sign in with that account (only when this phone holds no workouts
 * of the current account, so nothing is stranded), use another number, or verify later. An old server without the
 * function answers "not taken". Never "You are still in <gym>" (D1). PURE.
 */
export const NUMBER_TAKEN_WORDS = {
  title: 'This number is on another account',
  body: (shown: string) => `${shown} is the sign-in number of another MettleUp account. One number can belong to one account only.`,
  signIn: 'Sign in with that account',
  another: 'Use another number',
  later: 'Verify later',
  moveLine: 'To switch to that account, sign out in Settings, then sign in with it.',
} as const;


export function numberTakenFrom(data: unknown, error: { code?: string } | null): boolean {
  // Any error (an old server without 0164, offline, a bad proof) = not taken: the join goes on as before, never a crash.
  if (error) return false;
  return typeof data === 'object' && data !== null && (data as { ok?: unknown; taken?: unknown }).ok === true && (data as { taken?: unknown }).taken === true;
}

export function numberTakenButtons(workoutsHere: number): { signIn: boolean; another: boolean; later: boolean; moveLine: boolean } {
  const signIn = workoutsHere === 0;
  return { signIn, another: true, later: true, moveLine: !signIn };
}
