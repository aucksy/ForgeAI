import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { routedFetch, sessionKey } from '@/cloud/address';
import { sessionStorage } from '@/cloud/sessionStore';
import { SUPABASE_KEY, SUPABASE_PROXY_URLS, SUPABASE_URL, isCloudConfigured } from '@/cloud/config';

/**
 * Lazily-constructed Supabase client. Nothing here runs until the app is linked
 * to a gym (see cloud/session.isCloudLinked) — the offline demo with no account
 * never calls getSupabase(), so it constructs no client and makes zero network
 * calls. The session lives in this device's secure store, never in a device backup (R-942, sessionStore.ts).
 */
let client: SupabaseClient | null = null;
let appStateWired = false;

export function getSupabase(): SupabaseClient {
  if (!isCloudConfigured()) {
    throw new Error('Cloud is not configured (missing Supabase extra in app.json).');
  }
  if (!client) {
    // R-55 / R-105: our own addresses first, newest first (cloud/address.ts), Supabase's own when
    // none of ours answers. The client builds every request on the first; routedFetch sends it on.
    const url = SUPABASE_PROXY_URLS[0] ?? SUPABASE_URL;
    client = createClient(url, SUPABASE_KEY, {
      auth: {
        // R-942: the sign-in key never travels in a device backup (sessionStore.ts).
        storage: sessionStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        storageKey: sessionKey(SUPABASE_URL), // what was kept before the switch stays readable
      },
      global: SUPABASE_PROXY_URLS.length === 0 ? undefined : { fetch: routedFetch(SUPABASE_PROXY_URLS, SUPABASE_URL, (...a) => fetch(...a)) },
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

/** Whether a client has been constructed this session (i.e. cloud was touched). */
export function hasSupabase(): boolean {
  return client !== null;
}
