/**
 * R-917 (owner-approved prototype, Sat 5 Dec 2026): "Verify your gym membership" after a join. The member types the
 * phone number they gave the gym and sends one WhatsApp message; the proof then goes straight to the gym's own
 * "link my number" (member_claim_phone), which has no plan-today rule: active, ended, no plan or future plan link the
 * same. The same proof also signs the member in to their MettleUp account (owner 18:50 addition 1), never for an
 * account already signed in or an under-18 member. PURE: the words and the decisions. The run itself (store, poll,
 * claim) is onboarding/gymFirstApi.ts; the screen is VerifyMembership.tsx.
 */
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';

import { FIND_PHONE_ERROR, mobile10 } from './findGym';
import type { MembershipAnswer } from './membership';

/**
 * The line under "Verify with WhatsApp" (owner's yes, 19:10 IST, "ship exactly as drafted", Gemini-checked). The
 * second sentence only when this check also signs in (signInAfterVerify). Replaces Find my gym's "delete that record
 * after 2 days" line, which is not true here: the gym keeps the number with the member record (G2 promises B5). PURE.
 */
export function verifyPrivacyLine(signsInToo: boolean): string {
  return signsInToo ? `${GYM_FIRST_WORDS.privacyLink} ${GYM_FIRST_WORDS.privacySignIn}` : GYM_FIRST_WORDS.privacyLink;
}

/** The typed number as 10 digits, or the existing "Type your 10-digit mobile number." PURE. */
export function verifyNumber(raw: string): { ok: true; mobile: string } | { ok: false; error: string } {
  const mobile = mobile10(raw);
  return mobile ? { ok: true, mobile } : { ok: false, error: FIND_PHONE_ERROR };
}

/** "98765 43210": how the not-on-list card names the number the member typed. PURE. */
export function shownNumber(mobile: string): string {
  const d = mobile.replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : mobile;
}

/**
 * G2 A1: the claim got no answer (offline, timeout), so it may have landed. One "My membership" read decides: a
 * member the gym's list knows (any plan, a pass, none) is linked = found; NO_PHONE or no answer = start a fresh check
 * ("Try again"), never resend a used proof. PURE.
 */
export function afterMembershipRead(a: MembershipAnswer | null): 'found' | 'retry' {
  return a?.ok === true ? 'found' : 'retry';
}

/**
 * The verify screen's state. 'saving' = signing in with the proof; 'checking' = linking the gym's list. 'taken'
 * (R-1059 J1/J11/D18): the proven number is the phone sign-in of another MettleUp account; nothing joined, the join waits.
 */
export type VerifyStep = 'form' | 'waiting' | 'saving' | 'checking' | 'notOnList' | 'found' | 'taken';

/** Which screen view a step draws: the verify card, or the "Not on <gym>'s list yet" card. PURE. */
export function verifyView(step: VerifyStep): 'verify' | 'notOnList' {
  return step === 'notOnList' ? 'notOnList' : 'verify';
}

/** Everything that the verify page can draw under its title. 'whatsapp' = the waiting card of a running message. */
export type VerifyShows = 'form' | 'whatsapp' | 'checking' | 'notOnList' | 'opening' | 'taken';

/**
 * join-one-journey B2: what each step draws. `started` = a WhatsApp message runs for it. A join with a kept number has
 * none: it draws its own spinner ('checking'), so no step can leave the page empty. PURE.
 */
export function verifyShows(step: VerifyStep, started: boolean): VerifyShows {
  switch (step) {
    case 'form':
    case 'notOnList':
    case 'taken':
      return step;
    case 'found':
      return 'opening';
    case 'waiting':
    case 'saving':
    case 'checking':
      return started ? 'whatsapp' : 'checking';
  }
}

/**
 * Does the line under the title say "It takes one WhatsApp message"? Never for a join that needs none. `noWhatsApp` =
 * the number box holds the number that she verified a moment ago. PURE.
 */
export function verifySaysWhatsApp(step: VerifyStep, started: boolean, noWhatsApp = false): boolean {
  if (step === 'form') return !noWhatsApp;
  return started && step !== 'notOnList';
}
