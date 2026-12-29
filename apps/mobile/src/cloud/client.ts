import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { endsSignIn, routedFetch, sessionKey } from '@/cloud/address';
import { noteRenewal } from '@/cloud/renewal';
import { closableStorage } from '@/cloud/sessionStore';
import { SUPABASE_KEY, SUPABASE_PROXY_URLS, SUPABASE_URL, isCloudConfigured } from '@/cloud/config';
import { fetchWithTimeout, stoppedError } from '@/lib/fetchTimeout';

/** R-1142: how long one try to renew the sign-in may take. Every other call waits for it, and the library tries twice. */
export const RENEW_MS = 15_000;
/** R-1142: the limit of any other call that brings no stop signal (a sign-in on a slow line that still moves finishes). */
export const NO_SIGNAL_MS = 30_000;
const RENEW_ADDRESS = '/auth/v1/token?grant_type=refresh_token';

/**
 * R-1142: the one way out of the phone for the server client, so no call can wait for ever on a line that is silent.
 * A call that was stopped while it waited for the renewal is refused here: it never leaves the phone later.
 */
async function limited(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const signal = init?.signal;
  if (signal?.aborted) throw stoppedError();
  if (signal) return fetch(input as string, init);
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.includes(RENEW_ADDRESS)) return fetchWithTimeout(url, init, NO_SIGNAL_MS);
  try {
    const answer = await fetchWithTimeout(url, init, RENEW_MS);
    noteRenewal(answer.status);
    return answer;
  } catch (e) {
    noteRenewal(null);
    throw e;
  }
}
// React Native's and the browser's `fetch` types differ (a URL or not), as in address.ts.
const limitedFetch = limited as unknown as typeof fetch;

/**
 * Lazily-constructed Supabase client. Nothing here runs until the app is linked
 * to a gym (see cloud/session.isCloudLinked) — the offline demo with no account
 * never calls getSupabase(), so it constructs no client and makes zero network
 * calls. The session lives in this device's secure store, never in a device backup (R-942, sessionStore.ts).
 */
let client: SupabaseClient | null = null;
/** Shuts the storage of `client`: nothing it still does can read or write a sign-in afterwards. */
let closeStorage: (() => void) | null = null;
let appStateWired = false;

export function getSupabase(): SupabaseClient {
  if (!isCloudConfigured()) {
    throw new Error('Cloud is not configured (missing Supabase extra in app.json).');
  }
  if (!client) {
    // R-55 / R-105: our own addresses first, newest first (cloud/address.ts), Supabase's own when
    // none of ours answers. The client builds every request on the first; routedFetch sends it on.
    const url = SUPABASE_PROXY_URLS[0] ?? SUPABASE_URL;
    const own = closableStorage();
    closeStorage = own.close;
    client = createClient(url, SUPABASE_KEY, {
      auth: {
        // R-942: the sign-in key never travels in a device backup (sessionStore.ts).
        storage: own.storage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        storageKey: sessionKey(SUPABASE_URL), // what was kept before the switch stays readable
      },
      global: { fetch: SUPABASE_PROXY_URLS.length === 0 ? limitedFetch : endsSignIn(routedFetch(SUPABASE_PROXY_URLS, SUPABASE_URL, limitedFetch)) },
    });
    if (!appStateWired) {
      appStateWired = true;
      // Refresh the auth token only while the app is foregrounded.
      AppState.addEventListener('change', (state) => {
        if (!client) return;
        // quiet: a refresh that fails (offline) is retried by the client itself.
        if (state === 'active') void client.auth.startAutoRefresh();
        else void client.auth.stopAutoRefresh();
      });
    }
  }
  return client;
}

/**
 * R-1132: a sign-out ends on this phone. The client of the sign-in that ends is closed at once, so a renewal still on its
 * way never brings it back; the next getSupabase() makes a new client. Only forgetSession.ts calls this.
 */
export function dropSupabase(): void {
  const old = client;
  closeStorage?.();
  client = null;
  closeStorage = null;
  // quiet: its timer reads a closed storage at most, and finds no sign-in.
  if (old) void old.auth.stopAutoRefresh().catch(() => undefined);
}

/** Whether a client has been constructed this session (i.e. cloud was touched). */
export function hasSupabase(): boolean {
  return client !== null;
}
