/**
 * R-715 (30 Nov 2026): Google sign-in and the Google Drive restore are not on iPhone (no iOS sign-in client, and
 * App Review rule 4.8 would then need Sign in with Apple beside it). Every Google button and the Drive link ask this
 * one question, so the iPhone shows none of them; phone-number sign-in is unchanged. Android: always yes. PURE with
 * an argument; the default reads the phone.
 */
import { onIphone } from '@/lib/onIphone';

export function googleSignInHere(iphone: boolean = onIphone()): boolean {
  return !iphone;
}
