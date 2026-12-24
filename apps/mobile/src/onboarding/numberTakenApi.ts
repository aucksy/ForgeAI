/**
 * R-1059 (J1, J11, D18): asks the server (supabase 0164 member_number_taken) whether the number just proven with
 * WhatsApp is the phone sign-in of ANOTHER MettleUp account. Only while signed in (not signed in = nothing to clash
 * with: 'free'). The server only LOOKS at the proof (it is not used up), so a retry may send it again.
 * Review fix (15 Dec 2026): a timeout or network error is tried once more; still no answer = 'no-answer', and the
 * caller shows its "could not check" line with the button to try again. Never joins blind. Never throws.
 */
// The sign-in store and the server client load only when asked (dynamic import): this file sits on the join path
// (gymFirstApi), and loading them eagerly pulled native modules into every join test and the join screen's start.
import { lookForDeadAccount } from '@/cloud/deadAccountLook';
import { orStopped } from '@/lib/fetchTimeout';
import { numberCheckFrom, numberCheckWithRetry, type NumberCheck, type NumberCheckTry } from './numberTaken';

const TIMEOUT_MS = 8000;

async function askOnce(proof: string): Promise<NumberCheckTry> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const { getSupabase } = await import('@/cloud/client');
    const ac = new AbortController();
    timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
    const res = await orStopped(getSupabase().rpc('member_number_taken', { p_proof: proof }).abortSignal(ac.signal), ac.signal);
    const err = res.error ? { code: (res.error as { code?: string }).code } : null;
    const check = numberCheckFrom(res.data, err);
    if (check === 'no-answer') console.warn('[number-taken] no answer', err?.code ?? (res.data as { error?: string } | null)?.error ?? '');
    // A transport error (abort, offline, 5xx) comes back as res.error; the server's own {error: ...} reply is in data.
    return { check, transport: err != null };
  } catch (e) {
    console.warn('[number-taken] the number lookup failed', e instanceof Error ? e.message : e);
    return { check: 'no-answer', transport: true };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function numberCheckNow(proof: string): Promise<NumberCheck> {
  if (!proof) return 'no-answer';
  try {
    const { useAccount } = await import('@/store/accountStore');
    if (useAccount.getState().account == null) return 'free';
  } catch (e) {
    console.warn('[number-taken] could not read the sign-in', e instanceof Error ? e.message : e);
    return 'no-answer';
  }
  const check = await numberCheckWithRetry(() => askOnce(proof));
  // join-one-journey F475: the account of this phone is deleted, so the server never answers. Once the phone forgot it,
  // nobody is signed in and there is nothing to clash with. Any other reason stays "no answer".
  return check === 'no-answer' && (await lookForDeadAccount()) ? 'free' : check;
}
