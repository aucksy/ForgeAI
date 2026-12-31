/**
 * "Sign out of this device?": how this person comes back (desk-day-fixes, 24 Dec 2026). It used to say "a new code" to
 * everybody, also to a person with a PIN. With the WhatsApp way on, "Forgot your PIN?" sets a new PIN with no help from an
 * owner. A code that an owner makes for himself works for 30 minutes only, so it is not promised for later. member-words.
 */
import { t } from '../lang/lang';

/** `pin`: null while it is not read. `isOwner`: he cannot be sent to "an owner"; he may be the only one. */
export function signOutWords(
  pin: { hasPin: boolean; lockedUntil: number | null } | null,
  whatsAppOn: boolean,
  isOwner: boolean,
  now: number,
): string {
  // Not read, or locked now: name the PIN and the other way that works here.
  if (pin === null || (pin.lockedUntil !== null && pin.lockedUntil > now)) {
    if (whatsAppOn) return t('Your gym stays online. To come back, sign in with your mobile number and your PIN. If your PIN does not work, or you have no PIN, tap “Forgot your PIN?” on the sign-in page and verify with WhatsApp.');
    return isOwner
      ? t('Your gym stays online. To come back, sign in with your mobile number and your PIN. If your PIN does not work, or you have no PIN, you need a sign-in code from another owner, or from another device where you are signed in. Stuck? Email MettleUp at contact@mettleup.fit.')
      : t('Your gym stays online. To come back, sign in with your mobile number and your PIN. If your PIN does not work, or you have no PIN, ask an owner for a new sign-in code.');
  }
  if (pin.hasPin) return t('Your gym stays online. To come back, sign in with your mobile number and your PIN.');
  if (whatsAppOn) return t('You have no PIN yet. Tap Cancel and set your PIN first. Without a PIN, tap “Forgot your PIN?” on the sign-in page and verify with WhatsApp to come back.');
  return isOwner
    ? t('You have no PIN yet. Tap Cancel and set your PIN first, so that you can come back by yourself. Without a PIN, you need a sign-in code from another owner, or from another device where you are signed in. Stuck? Email MettleUp at contact@mettleup.fit.')
    : t('You have no PIN yet. Tap Cancel and set your PIN first, so that you can come back by yourself. Without a PIN, ask an owner for a new sign-in code.');
}
