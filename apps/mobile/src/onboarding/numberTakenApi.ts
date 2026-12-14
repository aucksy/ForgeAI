/**
 * R-1059 (J1, J11, D18): asks the server (supabase 0164 member_number_taken) whether the number just proven with
 * WhatsApp is the phone sign-in of ANOTHER MettleUp account. Only while signed in (the server answers SIGN_IN
 * otherwise). The server only LOOKS at the proof (it is not used up). Any failure (offline, an old server without
 * 0164, a bad proof) answers "not taken": the join goes on as before, never a crash. Never throws.
 */
import { getSupabase } from '@/cloud/client';
import { useAccount } from '@/store/accountStore';

import { numberTakenFrom } from './numberTaken';

const TIMEOUT_MS = 8000;

export async function numberTakenNow(proof: string): Promise<boolean> {
  if (!proof || useAccount.getState().account == null) return false;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const res = await getSupabase().rpc('member_number_taken', { p_proof: proof }).abortSignal(ac.signal);
    const err = res.error ? { code: (res.error as { code?: string }).code } : null;
    if (err) console.warn('[number-taken] no answer; treated as not taken', err.code ?? '');
    return numberTakenFrom(res.data, err);
  } catch (e) {
    console.warn('[number-taken] the check failed; treated as not taken', e instanceof Error ? e.message : e);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
