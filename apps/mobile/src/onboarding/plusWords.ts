/**
 * R-1063 (review J14, decision D3): the Plus words, one helper for every join and Gym tab place (JoinQuiet, the Gym
 * tab's MembershipCard, and builder G's Gym tab door). Android, and iPhone once Apple payments are live
 * (IPHONE_PAYMENTS_LIVE, R-899): the approved prototype's Plus words. iPhone while payments are off (Apple 3.1.1: an
 * app may not point to a way to unlock features that it does not sell there): "every MettleUp feature free", never
 * the word Plus. Android never reads the iPhone switch. PURE.
 */
import { IPHONE_PAYMENTS_LIVE } from '@forgeai/theme';

export interface PlusWords {
  /** Join screen, not verified: "Verify your membership and get <lead> while your plan is active." */
  lead: string;
  /** Join screen, verified: "✓ Membership verified. <verified> while your plan is active." */
  verified: string;
  /** Gym tab card title for a member who has not verified. */
  unlock: string;
  /** Gym tab door line (builder G imports it). */
  door: string;
  /** Gym tab card line end: "... and <stays> while your plan is active." */
  stays: string;
  /** R-1081 F399 (design D3): join screen heading, not verified, not back. */
  verifyTitle: string;
  /** Join screen lead, drawn as verifyLeadPre(gym) + accent `lead` + verifyLeadPost; iPhone: the whole line, no accent. */
  verifyLeadPre: (gym: string) => string;
  /** The accent part between Pre and Post (design D3: Android `lead`; iPhone "", no accent part). */
  verifyAccent: string;
  verifyLeadPost: string;
}

const PLUS: PlusWords = {
  lead: 'MettleUp Plus free',
  verified: 'MettleUp Plus is free',
  unlock: 'Unlock MettleUp Plus free',
  door: 'You get every MettleUp Plus feature free while your gym plan is active.',
  stays: 'Plus stays free',
  verifyTitle: 'Verify your gym membership to unlock MettleUp Plus',
  verifyLeadPre: (gym: string) => `${gym} members get `,
  verifyAccent: 'MettleUp Plus free',
  verifyLeadPost: ' while their gym plan is active.',
};

const EVERY: PlusWords = {
  lead: 'every MettleUp feature free',
  verified: 'every MettleUp feature is free',
  unlock: 'Unlock every MettleUp feature free',
  door: 'You get every MettleUp feature free while your gym plan is active.',
  stays: 'every feature stays free',
  // R-1081 (D3, L8): verifying unlocks nothing on iPhone while payments are off: no Plus, unlock or free claim here.
  verifyTitle: 'Verify your gym membership',
  verifyLeadPre: (gym: string) => `Send one WhatsApp message to verify your number and link the app to ${gym}.`,
  verifyAccent: '',
  verifyLeadPost: '',
};

/** `gift` (R-1405): the member has Plus for life already, so joining a gym unlocks nothing: the plain words, as on iPhone. */
export function plusWords(ios: boolean, iphonePaymentsLive: boolean = IPHONE_PAYMENTS_LIVE, gift: boolean = false): PlusWords {
  if (gift) return EVERY;
  return ios && !iphonePaymentsLive ? EVERY : PLUS;
}
