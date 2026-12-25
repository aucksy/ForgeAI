/**
 * R-1132: a sign-out ends on this phone, with or without the internet. The one way the app signs out.
 *
 * The phone goes first, the server second:
 * 1. the client of this sign-in is closed (client.ts dropSupabase): a renewal still on its way writes nothing any more,
 *    and the next call or sign-in gets a new client;
 * 2. the sign-in and the library's two extra keys leave the storage;
 * 3. `alsoHere` runs: the caller forgets whose sign-in it was, before anything waits for the internet;
 * 4. the server is told with the access token taken in step 2, for at most TELL_SERVER_MS. This call never touches the
 *    storage, so a late answer cannot end a newer sign-in.
 * The app stops between the steps: the next start clears a sign-in that belongs to nobody (sessionStore.ts).
 * Rejects only when the phone's own storage could not be opened.
 */
import { sessionKey } from './address';
import { dropSupabase, getSupabase } from './client';
import { isCloudConfigured, SUPABASE_URL } from './config';
import { sessionStorage } from './sessionStore';

/** How long a sign-out waits for the server. The phone has forgotten the sign-in before this starts. */
export const TELL_SERVER_MS = 3000;

function accessTokenOf(kept: string | null): string | null {
  if (!kept) return null;
  try {
    const token = (JSON.parse(kept) as { access_token?: unknown } | null)?.access_token;
    return typeof token === 'string' && token ? token : null;
  } catch {
    // Never print the value itself.
    console.warn('[account] the kept sign-in could not be read; the server is not told');
    return null;
  }
}

/** Only THIS phone (scope 'local'): the same account stays signed in on its other phones (tracker #50). Never throws. */
async function tellServer(token: string): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tell = async (): Promise<void> => {
    try {
      const { error } = await getSupabase().auth.admin.signOut(token, 'local');
      if (error) console.warn('[account] the server was not told of the sign-out', error.message);
    } catch (e) {
      console.warn('[account] the server was not told of the sign-out', e);
    }
  };
  await Promise.race([
    tell(),
    new Promise<void>((done) => {
      timer = setTimeout(done, TELL_SERVER_MS);
    }),
  ]);
  clearTimeout(timer);
}

export async function forgetSession(alsoHere?: () => Promise<void>): Promise<void> {
  if (!isCloudConfigured()) {
    await alsoHere?.();
    return;
  }
  dropSupabase();
  const token = accessTokenOf(await sessionStorage.takeSession(sessionKey(SUPABASE_URL)));
  await alsoHere?.();
  if (token) await tellServer(token);
}
