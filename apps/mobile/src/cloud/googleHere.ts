/**
 * R-1057 (design note docs/designs/R-1057.md 7.2): the R-715 gate is split in two.
 * - googleSignInHere: Google sign-in works on BOTH phones now (iPhone has its own iOS client id; Sign in with Apple
 *   sits beside it there, App Review 4.8).
 * - driveRestoreHere: the Google Drive restore stays Android only. The iPhone keeps its backup-FILE restore
 *   (phoneSignIn backupFileLinkShown asks driveRestoreHere).
 * PURE with an argument; the default reads the phone.
 */
import { onIphone } from '@/lib/onIphone';

export function googleSignInHere(_iphone: boolean = onIphone()): boolean {
  return true;
}

export function driveRestoreHere(iphone: boolean = onIphone()): boolean {
  return !iphone;
}
