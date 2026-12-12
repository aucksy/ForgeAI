/**
 * R-1023 (ledger ON-B): the Quiet list join screen's pure rules. Tests first (test/onboarding/joinQuiet.test.ts):
 * the build commit fills these in. PURE.
 */
import type { SharingChoice } from '@/shop/joinSharing';
import type { VerifyStep } from '@/shop/verifyMembership';

const notBuilt = (): never => {
  throw new Error('R-1023: not built yet');
};

export const JOIN_QUIET_WORDS = {} as Record<string, never> & {
  title: (gym: string) => string;
  buttonVerified: (gym: string) => string;
  [k: string]: unknown;
};

export interface HeldJoin {
  v: 1;
  code: string;
  gymName: string;
  first: string;
  last: string;
  choice: SharingChoice;
  joined: boolean;
  at: number;
}

export function quietJoinShown(_i: { android: boolean; signedIn: boolean; code: string | null }): boolean {
  return notBuilt();
}
export function welcomeJoinView(_i: { held: boolean; joinedOld: boolean; step: VerifyStep; quiet: boolean }): 'quiet' | 'progress' | 'verify' | 'old' {
  return notBuilt();
}
export function joinQuietFace(_i: { look: 'loading' | 'found' | 'none' | 'failed'; offline: boolean; verified: boolean }): string {
  return notBuilt();
}
export function nameCheck(_first: string, _last: string): string | null {
  return notBuilt();
}
export function quietStartName(_i: { google: { first: string | null; last: string | null } | null; draft: string }): { first: string; last: string } {
  return notBuilt();
}
export function benefitsSummary(_c: SharingChoice, _keys: (keyof SharingChoice)[]): string {
  return notBuilt();
}
export function allBenefitsOn(_c: SharingChoice, _keys: (keyof SharingChoice)[]): boolean {
  return notBuilt();
}
export function setAllBenefits(_c: SharingChoice, _keys: (keyof SharingChoice)[], _on: boolean): SharingChoice {
  return notBuilt();
}
export function parseHeldJoin(_raw: string | null, _nowMs: number): HeldJoin | null {
  return notBuilt();
}
export function heldNextStep(_i: { joined: boolean; proofLive: boolean }): 'join' | 'check' | 'claim' | 'membership' {
  return notBuilt();
}
export function verifiedFace(_i: {
  proofWaiting: boolean;
  foundCode: string | null;
  code: string;
  foundMobile: string | null;
  inGym: boolean;
}): { verified: boolean; phone: string; shown: string } {
  return notBuilt();
}
