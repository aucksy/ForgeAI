/**
 * D7 (night build 15 Dec 2026): one helper that shows an account without giving it away. Email: the first two
 * letters, "•••", then "@domain" ("pr•••@gmail.com"). Apple's private relay address: "your Apple account" (the relay
 * address means nothing to her). Phone-number account: "the number ending in 4321". PURE.
 */
export type AccountWay = 'google' | 'apple' | 'phone';

export interface AccountLookFacts {
  way: AccountWay | null;
  email: string | null;
  phoneEnd: string | null;
}

export const APPLE_RELAY_DOMAIN = 'privaterelay.appleid.com';

export function maskedAccount(f: AccountLookFacts): string {
  const email = (f.email ?? '').trim();
  const at = email.lastIndexOf('@');
  if (at > 0) {
    const domain = email.slice(at + 1).toLowerCase();
    if (domain === APPLE_RELAY_DOMAIN) return 'your Apple account';
    return `${email.slice(0, Math.min(2, at))}•••@${domain}`;
  }
  if (f.phoneEnd) return `the number ending in ${f.phoneEnd}`;
  if (f.way === 'apple') return 'your Apple account';
  if (f.way === 'google') return 'your Google account';
  return 'your other account';
}
