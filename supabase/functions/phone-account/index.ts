// F237 "Phone number sign-in also backs up workouts" (owner, 25 Nov 2026, R-627). Supabase Edge Function
// "phone-account", deployed with verify_jwt OFF: the caller is not signed in yet, and the WhatsApp proof is the check.
//
//   POST { proof, name, choice?, ask? }
//     ->  { ok: true, token_hash, fresh, linked }
//       | { error: 'NAME_CHECK', tries_left } | { error: 'TOO_MANY' }   (only when ask is true)
//       | { error: OFF | BAD_PROOF | NO_NAME | ... }
//
// 1. phone_account_open (migration 0143, R-808) checks the proof (signed by our panel Worker, 15 minutes, purpose
//    'member'; only LOOKED at, so the same proof still joins the gym) and says which backup this number opens: a
//    made-up e-mail m-<code>@phone.mettleup.fit (no number in it), or the Google account the member added this number
//    to (linked). A number not proved for 90 days opens an old backup only with the first name used then (exact after
//    cleaning; 3 wrong answers a day). The request and answer rules are in steps.ts (PURE, tested in the app's lane):
//    an app that does not send ask: true (the one in stores) keeps 0099's behaviour and never sees the name question.
// 2. A new account is made here (e-mail confirmed, nothing is ever e-mailed; app_metadata via=phone + name_key).
// 3. A one-time sign-in link is made for it (admin generateLink: never sent anywhere). Only its hashed token goes back;
//    the app calls supabase.auth.verifyOtp({ token_hash, type: 'magiclink' }) and is signed in as that account.
//
// The service key is the function's own (SUPABASE_SERVICE_ROLE_KEY, set by Supabase); it never leaves the server.
// Rollback without a release: set the function's secret PHONE_ACCOUNT_ON=off -> every call says OFF, and the app
// behaves as 0.79.0 (phone sign-in to the gym still works; the backup card says it is off).
// NOT DEPLOYED with 0143 yet: deploy only after 0143 is live and the owner says yes (R-808).
// Logs carry the outcome only: never the proof, the number, the name or the token.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { nextStep, readRequest, signedInBody, type OpenAnswer, type PhoneStep } from './steps.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function answer(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return answer({ error: 'METHOD' }, 405);
  if ((Deno.env.get('PHONE_ACCOUNT_ON') ?? 'on').toLowerCase() === 'off') {
    console.log('[phone-account] off by the server switch');
    return answer({ error: 'OFF' });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return answer({ error: 'BAD_REQUEST' }, 400);
  }
  const want = readRequest(body);
  if (!want) return answer({ error: 'BAD_REQUEST' }, 400);
  if (!want.proof) return answer({ error: 'BAD_PROOF' });

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !key) {
    console.error('[phone-account] no server key');
    return answer({ error: 'NOT_READY' }, 500);
  }
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const open = async (choice: string): Promise<OpenAnswer | null> => {
    const { data, error } = await admin.rpc('phone_account_open', { p_proof: want.proof, p_name: want.name, p_choice: choice });
    if (error || !data) {
      console.error('[phone-account] open failed', error?.message ?? 'no answer');
      return null;
    }
    return data as OpenAnswer;
  };
  let got = await open(want.choice);
  if (!got) return answer({ error: 'SERVER' }, 500);
  let step: PhoneStep = nextStep(want, got);
  if (step.kind === 'again-new') {
    console.log('[phone-account] name not matched and the app cannot ask: a new backup (0099 behaviour)');
    got = await open('new');
    if (!got) return answer({ error: 'SERVER' }, 500);
    step = nextStep(want, got, true);
  }
  if (step.kind !== 'sign-in') {
    const refusal = step.kind === 'reply' ? step.body : { error: 'SERVER' };
    console.log('[phone-account] refused', String(refusal.error ?? 'unknown'));
    return answer(refusal);
  }
  const p = step;

  if (p.create) {
    const { error } = await admin.auth.admin.createUser({
      email: p.email,
      email_confirm: true,
      app_metadata: { via: 'phone', name_key: p.nameKey },
    });
    // Two taps at once: the second finds it made already. Anything else is a real failure.
    if (error && !/already|registered|exists/i.test(error.message)) {
      console.error('[phone-account] could not make the account', error.message);
      return answer({ error: 'SERVER' }, 500);
    }
    console.log(error ? '[phone-account] made already (two calls at once)' : '[phone-account] account made');
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email: p.email });
  const tokenHash = link?.properties?.hashed_token;
  if (linkError || !tokenHash) {
    console.error('[phone-account] no sign-in link', linkError?.message ?? 'no token');
    return answer({ error: 'SERVER' }, 500);
  }
  console.log(`[phone-account] signed in (${p.create ? 'new' : 'existing'} account${p.fresh ? ', fresh' : ''}${p.linked ? ', linked' : ''})`);
  return answer(signedInBody(tokenHash, p.fresh, p.linked));
});
