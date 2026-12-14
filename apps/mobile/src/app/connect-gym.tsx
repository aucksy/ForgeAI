/**
 * R-1060 (approved onboarding prototype; ledger G46, G49; decisions D16, D24): the "Connect your gym" page is gone.
 * A member with no gym lands on the Gym tab door instead, which has the same ways in (Verify with my phone number,
 * Scan the QR code at your gym, Type a gym code). This route stays only so an old link or a saved place in the app
 * lands on that door, never on a dead end. Removal commit: revert it to bring the R-782 / R-891 page back.
 */
import { Redirect } from 'expo-router';

export default function ConnectGym() {
  return <Redirect href="/shop" />;
}
