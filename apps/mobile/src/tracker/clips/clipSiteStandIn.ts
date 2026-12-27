/**
 * R-1295, QA builds only: the 'clipSite' stand-in that qa-device.yml and ios.yml write into app.json. With it,
 * mettleup://qa-clips?site=1 takes the exercise clips from a small made-up site on the test machine
 * (scripts/ci/clips_test_site.py) until the app is closed. Store, GitHub and Preview builds have no stand-in.
 */
import Constants from 'expo-constants';

/** The test machine, as an Android emulator and as an iPhone simulator see it. */
export const QA_CLIP_SITE = { android: 'http://10.0.2.2:8791/', ios: 'http://localhost:8791/' } as const;

export function hasClipSiteStandIn(): boolean {
  const list = (Constants.expoConfig?.extra as { qaStandIns?: unknown } | undefined)?.qaStandIns;
  return Array.isArray(list) && list.includes('clipSite');
}

/** The address that the link asks for, or null: another build, or another value. */
export function qaClipSite(site: string | undefined, os: string): string | null {
  if (!hasClipSiteStandIn() || site !== '1') return null;
  return os === 'ios' ? QA_CLIP_SITE.ios : QA_CLIP_SITE.android;
}
