/**
 * R-942 G5 code review (10 Dec 2026): what the app-start check may conclude from the sign-in library's getSession().
 *
 * When the stored sign-in is more than an hour old, getSession() renews it first. With no internet (a gym basement)
 * that renewal fails and the library answers "no session" WITH a retryable network error, while the sign-in stays
 * stored. Reading that as "the sign-in is gone" showed the Home card "Your workouts are not being backed up" and
 * hid "Signed in as" for a member who was still signed in, until their next workout was sent.
 *
 *   live     a session                                   -> waiting changes go now
 *   none     no session and no error, or a refusal       -> "Sign in again" (a restored or new phone, a lost key,
 *                                                           a sign-in the server ended)
 *   unknown  no session because of a network error      -> say nothing now; the next copy decides
 *
 * PURE.
 */
export type SignInState = 'live' | 'none' | 'unknown';

export function signInStateOf(
  answer: { session: unknown; error: unknown },
  isNetworkError: (e: unknown) => boolean,
): SignInState {
  if (answer.session != null) return 'live';
  if (answer.error != null && isNetworkError(answer.error)) return 'unknown';
  return 'none';
}
