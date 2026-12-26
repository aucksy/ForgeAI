/**
 * expo-router's hook for every link the phone hands the app (not a screen).
 *
 * 12 Nov 2026 (UAT UK5): a fresh app screen made by an app-icon shortcut could open the PREVIOUS
 * link (the member tapped "Log body weight" and got "Start Push Day A?"). The first link of a new
 * screen is taken from expo-linking's own record of this launch when it has one; see
 * `lib/launchLink.ts` for the race. After every link the record is cleared, so a later launch
 * without a link never reopens it.
 *
 * R-1140 (F348): while "We've updated our terms" is open, a gym's link and a check-in poster open nothing: their code
 * waits, and app/_layout.tsx opens the page once the terms page has closed. Expo Router opens nothing for ''.
 */
import * as Linking from 'expo-linking';

import { launchLinkPath, linkForLog } from '@/lib/launchLink';
import { checkInCodeFromUrl } from '@/shop/checkIn';
import { inviteCodeFromUrl, setPendingCheckIn, setPendingInvite } from '@/shop/pendingInvite';
import { termsPageUp } from '@/shop/termsFirst';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  let chosen = path;
  try {
    if (initial) {
      chosen = launchLinkPath({ path, launchRecord: Linking.getLinkingURL() });
      if (chosen !== path) {
        console.log('[link] launch link taken from this launch, not the last screen:', linkForLog(path), '->', linkForLog(chosen));
      }
    }
  } catch (e) {
    console.warn('[ForgeErr] launch link: could not read this launch\'s link', e);
    chosen = path;
  }
  try {
    Linking.clearInitialURL();
  } catch (e) {
    console.warn('[ForgeErr] launch link: could not clear the launch record', e);
  }
  try {
    if (!initial && termsPageUp()) {
      const code = inviteCodeFromUrl(chosen);
      if (code) {
        setPendingInvite(code, 'link');
        return '';
      }
      const checkIn = checkInCodeFromUrl(chosen);
      if (checkIn) {
        setPendingCheckIn(checkIn);
        return '';
      }
    }
  } catch (e) {
    console.warn('[ForgeErr] launch link: could not keep a gym link for after the terms page', e);
  }
  return chosen;
}
