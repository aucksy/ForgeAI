/**
 * R-633 (No Gaps, Full lane): MettleUp Plus asks OUR server. Kept apart from playBilling.ts (and loaded only by
 * dynamic import) so the pure billing answers and their tests load no cloud client.
 *
 *  - askPlusCheck: the Edge Function `plus-check` checks the phone's Google Play purchases with Google and, for a
 *    signed-in account, the account's own purchases (A13). supabase-js sends the sign-in with the call.
 *  - askPlanDay: `member_plan_day` (0124) answers the server's India day (A11) and the account's free-month first day.
 *
 * THE OFFLINE FIREWALL (cloud/session.ts) holds: a phone with no account and no gym never builds the cloud client,
 * so it asks nothing. It keeps Google Play's own answer on the phone (A4: a server that is never reached can never
 * lock a paying member). Every call has its own time limit and never throws.
 */
import Constants from 'expo-constants';

import { isCloudConfigured } from '@/cloud/config';
import { onOwnServer } from '@/cloud/ownServer';
import { todayISO } from '@/lib/date';
import { isPreviewBuild } from '@/lib/installSource';

import { QA_LIFE_BY } from './memberPlan';
import { isQaPlanBuild } from './memberPlanStore';
import { withTimeout } from './playBilling';
import { readLifeAnswer, type LifeAnswer } from './plusForLife';
import { qaLifeAnswer, qaLifeSet } from './plusForLifeQa';

const SERVER_LIMIT_MS = 8_000;

/**
 * Whether this phone has an account or a gym: only then may it talk to our server. R-1132 (F462): undefined = it could
 * not be told (the phone's data did not open or could not be read in time); that is never "no account". The check can
 * start before the phone's data is open, so it waits for it first (initDb joins the open that runs already).
 */
async function mayAsk(): Promise<boolean | undefined> {
  if (!isCloudConfigured()) return false;
  let why: unknown = 'no answer in time';
  const read = async (): Promise<boolean | undefined> => {
    try {
      const { initDb } = await import('@/db');
      await initDb();
      const { getStoredAccount } = await import('@/cloud/accountMeta');
      if ((await getStoredAccount()) != null) return true;
      const { isCloudActive } = await import('@/cloud/session');
      return await isCloudActive();
    } catch (e) {
      why = e;
      return undefined;
    }
  };
  const may = await withTimeout<boolean | undefined>(read(), SERVER_LIMIT_MS, undefined);
  if (may === undefined) console.warn('[plan] could not tell whether this phone has an account', why);
  return may;
}

/**
 * The signed-in account's id; null when nobody is signed in on this phone; undefined when it could not be told
 * (then the kept "bought" record is left as it is, A2). G5 review: a sign-in that expired while the phone is
 * offline reads as "no session" with an error; that is "could not tell", never "nobody signed in" (else a member
 * who paid on another phone is locked out offline). An account kept on the phone with no session is the same.
 */
export async function currentUserId(): Promise<string | null | undefined> {
  try {
    const may = await mayAsk();
    if (may === undefined) return undefined;
    if (!may) return null;
    const read = async (): Promise<string | null | undefined> => {
      const { getSupabase } = await import('@/cloud/client');
      const { data, error } = await getSupabase().auth.getSession();
      const id = data.session?.user?.id;
      if (id) return id;
      if (error) return undefined;
      const { getStoredAccount } = await import('@/cloud/accountMeta');
      return (await getStoredAccount()) != null ? undefined : null;
    };
    return await withTimeout(read(), SERVER_LIMIT_MS, undefined);
  } catch (e) {
    console.warn('[plan] could not read the sign-in', e);
    return undefined;
  }
}

export interface PlusToken {
  /** R-899: 'apple' = token is Apple's signed transaction (JWS); missing = Google Play (as before). */
  store?: 'apple';
  kind: 'subscription' | 'lifetime';
  product: string;
  token: string;
}

/**
 * R-899: one row as plus-check reads it. Google Play rows go as before ({kind, product, token}); Apple rows go as
 * {store: 'apple', kind, product, token, jws} (the signed transaction under both names: plus-check's readStoreAsks
 * reads jws). PURE.
 */
export function askRow(t: PlusToken): Record<string, string> {
  if (t.store === 'apple') return { store: 'apple', kind: t.kind, product: t.product, token: t.token, jws: t.token };
  return { kind: t.kind, product: t.product, token: t.token };
}

/** plus-check's raw answer (playBilling.serverOwned reads it), or null when it was not asked or did not answer. */
export async function askPlusCheck(tokens: readonly PlusToken[]): Promise<unknown> {
  try {
    if ((await mayAsk()) !== true) return null;
    const { getSupabase } = await import('@/cloud/client');
    const call = getSupabase()
      .functions.invoke('plus-check', { body: { tokens: tokens.map(askRow) } })
      .then(({ data, error }) => {
        if (error) {
          console.warn('[plan] plus-check did not answer', error.message ?? error);
          return null;
        }
        return data as unknown;
      });
    const a = await withTimeout<unknown>(call, SERVER_LIMIT_MS, null);
    if (a == null) console.warn('[plan] plus-check: no answer in time');
    return a;
  } catch (e) {
    console.warn('[plan] plus-check failed', e);
    return null;
  }
}

/** member_plan_day's answer {ok, today, trialStartedOn}, or null. Sends only the free month's first day. */
export async function askPlanDay(trialStart: string | null): Promise<{ today: string | null; trialStartedOn: string | null } | null> {
  try {
    if ((await mayAsk()) !== true) return null;
    const { getSupabase } = await import('@/cloud/client');
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), SERVER_LIMIT_MS);
    try {
      const { data, error } = await getSupabase().rpc('member_plan_day', { p_trial_start: trialStart }).abortSignal(ac.signal);
      if (error) {
        console.warn('[plan] member_plan_day failed', error.code ?? error.message);
        return null;
      }
      const v = (data ?? {}) as { ok?: unknown; today?: unknown; trialStartedOn?: unknown };
      if (v.ok !== true) return null;
      return {
        today: typeof v.today === 'string' ? v.today : null,
        trialStartedOn: typeof v.trialStartedOn === 'string' ? v.trialStartedOn : null,
      };
    } finally {
      clearTimeout(t);
    }
  } catch (e) {
    console.warn('[plan] member_plan_day failed', e);
    return null;
  }
}

/**
 * R-1405 (design D16): a test build and the preview app use made-up answers and never ask the live server. A test build on
 * its own small server (part u1405real) asks the real function there, unless a link set a made-up answer.
 */
function lifeIsMadeUp(): boolean {
  return isQaPlanBuild() || isPreviewBuild(Constants.expoConfig?.extra);
}

/** R-1405: who is signed in, as currentUserId; a test build has its made-up account once a link gave an answer. */
export async function lifeUserId(): Promise<string | null | undefined> {
  if (lifeIsMadeUp()) {
    if (qaLifeSet()) return QA_LIFE_BY;
    // Nobody signed in = "could not tell", as in every test build: the made-up gift of another part is never dropped.
    return onOwnServer() ? ((await currentUserId()) ?? undefined) : undefined;
  }
  return currentUserId();
}

/**
 * R-1405: asks for MettleUp Plus for life. Sends the workouts that count (an id, the start and the end; the server does not
 * keep them) and whether the page was shown. No answer, a server without the function or an odd answer = null.
 */
export async function askPlusLife(rows: readonly { i: string; s: number; e: number }[], shown: boolean): Promise<LifeAnswer | null> {
  try {
    if (lifeIsMadeUp() && (qaLifeSet() || !onOwnServer())) return qaLifeAnswer(rows.length, shown, todayISO());
    if ((await mayAsk()) !== true) return null;
    const { getSupabase } = await import('@/cloud/client');
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), SERVER_LIMIT_MS);
    try {
      const { data, error } = await getSupabase().rpc('member_plus_life_ask', { p_workouts: rows, p_shown: shown }).abortSignal(ac.signal);
      if (error) {
        console.warn('[plan] member_plus_life_ask failed', error.code ?? error.message);
        return null;
      }
      return readLifeAnswer(data);
    } finally {
      clearTimeout(t);
    }
  } catch (e) {
    console.warn('[plan] member_plus_life_ask failed', e);
    return null;
  }
}
