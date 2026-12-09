// R-808 slice 1: the phone-account Edge Function's decisions, PURE (no Deno APIs and no imports), so the member app's
// vitest lane tests them too (apps/mobile/test/cloud/r808-phone-account-steps.test.ts), as plus-check/verdict.ts.
//
// The request:  { proof, name, choice?, ask? }
//   choice  'open' (default) | 'new' ("Start a new backup") | 'old' (the name of an older backup of this number)
//   ask     true only from an app that can show the first-name question. The app in stores today sends neither field.
// The answers:  { ok: true, token_hash, fresh, linked }
//             | { error: 'NAME_CHECK', tries_left } | { error: 'TOO_MANY' }     (only when ask is true)
//             | { error: OFF | BAD_PROOF | NO_NAME | BAD_REQUEST | NO_SECRET | SERVER | ... }
// An app that does not ask (the one in stores) keeps 0099's behaviour exactly: a number unused for 90 days whose
// typed first name is not the one used before gets a new, empty backup (choice 'new'), and the old backup stays locked
// and still reachable by its own first name later (0143). It never sees NAME_CHECK or TOO_MANY.

export type PhoneChoice = 'open' | 'new' | 'old';

export interface PhoneAccountRequest {
  proof: string;
  name: string;
  choice: PhoneChoice;
  ask: boolean;
}

/** The request body, cut to size; null when it is not an object. */
export function readRequest(body: unknown): PhoneAccountRequest | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const b = body as { proof?: unknown; name?: unknown; choice?: unknown; ask?: unknown };
  const choice: PhoneChoice = b.choice === 'new' || b.choice === 'old' ? b.choice : 'open';
  return {
    proof: typeof b.proof === 'string' ? b.proof.slice(0, 400) : '',
    name: typeof b.name === 'string' ? b.name.slice(0, 60) : '',
    choice,
    ask: b.ask === true,
  };
}

/** What phone_account_open (migration 0143) answered. */
export interface OpenAnswer {
  ok?: boolean;
  error?: string;
  email?: string;
  create?: boolean;
  name_key?: string;
  fresh?: boolean;
  linked?: boolean;
  tries_left?: number;
}

export type PhoneStep =
  /** Call phone_account_open again with choice 'new' (an app that cannot ask: 0099's behaviour). */
  | { kind: 'again-new' }
  /** Answer the app with this body now. */
  | { kind: 'reply'; body: Record<string, unknown> }
  /** Make the account when create is true, then sign in to email. */
  | { kind: 'sign-in'; email: string; create: boolean; nameKey: string; fresh: boolean; linked: boolean };

/** The next step after phone_account_open answered. `again` = this answer already came from the 'new' retry. */
export function nextStep(req: PhoneAccountRequest, ans: OpenAnswer, again = false): PhoneStep {
  if (ans.ok === true && typeof ans.email === 'string' && ans.email.length > 0) {
    return {
      kind: 'sign-in',
      email: ans.email,
      create: ans.create === true,
      nameKey: typeof ans.name_key === 'string' ? ans.name_key : '',
      fresh: ans.fresh === true,
      linked: ans.linked === true,
    };
  }
  const error = typeof ans.error === 'string' && ans.error ? ans.error : 'BAD_PROOF';
  if (error === 'NAME_CHECK' || error === 'TOO_MANY') {
    if (req.ask) {
      return error === 'NAME_CHECK'
        ? { kind: 'reply', body: { error, tries_left: typeof ans.tries_left === 'number' ? Math.max(0, ans.tries_left) : 0 } }
        : { kind: 'reply', body: { error } };
    }
    // The app in stores cannot ask: 0099's answer (a new backup), once. A second refusal is a server fault.
    if (!again && req.choice !== 'new') return { kind: 'again-new' };
    return { kind: 'reply', body: { error: 'SERVER' } };
  }
  return { kind: 'reply', body: { error } };
}

/** The signed-in answer: 0099's shape (ok, token_hash, fresh) plus `linked` (the number opened a Google backup). */
export function signedInBody(tokenHash: string, fresh: boolean, linked: boolean): Record<string, unknown> {
  return { ok: true, token_hash: tokenHash, fresh, linked };
}
