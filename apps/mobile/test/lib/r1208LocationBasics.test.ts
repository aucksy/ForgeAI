/**
 * R-1208 (F221) task 3.1: the location package asks for the location only while the app is open. Reads the settings that
 * make both apps; the built apps are checked in the cloud by scripts/ci/release_checks.py and scripts/ci/apple_basics.py.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const MOBILE = join(__dirname, '..', '..');
const REPO = join(MOBILE, '..', '..');
const text = (...p: string[]): string => readFileSync(join(...p), 'utf8');

const expo = (JSON.parse(text(MOBILE, 'app.json')) as { expo: { plugins: (string | [string, Record<string, unknown>])[]; ios: { infoPlist: Record<string, unknown> }; android: { permissions: string[] } } }).expo;
const options = (): Record<string, unknown> => {
  const p = expo.plugins.find((x) => Array.isArray(x) && x[0] === 'expo-location');
  return Array.isArray(p) ? p[1] : {};
};
const manifest = text(MOBILE, 'android', 'app', 'src', 'main', 'AndroidManifest.xml').replace(/<!--[\s\S]*?-->/g, '');
const approved = text(REPO, 'scripts', 'ci', 'approved-permissions.txt').split(/\r?\n/).filter((l) => l && !l.startsWith('#'));

describe('R-1208 the phone is asked only for "while using the app"', () => {
  it('iPhone: the when-in-use text, word for word', () => {
    expect(options().locationWhenInUsePermission).toBe(
      'MettleUp looks if you are at your gym during a workout, so your visit is saved with it. Your position stays on this phone.',
    );
  });

  it('iPhone: no "always" text and no motion text; the package writes its own default line when one is left out', () => {
    expect(options().locationAlwaysPermission).toBe(false);
    expect(options().locationAlwaysAndWhenInUsePermission).toBe(false);
    expect(options().motionUsagePermission).toBe(false);
  });

  it('never in the background, on both phones', () => {
    expect(options().isIosBackgroundLocationEnabled).toBe(false);
    expect(options().isAndroidBackgroundLocationEnabled).toBe(false);
    expect(expo.ios.infoPlist.UIBackgroundModes).toBeUndefined();
    for (const p of ['ACCESS_BACKGROUND_LOCATION', 'FOREGROUND_SERVICE_LOCATION', 'FOREGROUND_SERVICE']) {
      expect(manifest, p).toMatch(new RegExp(`<uses-permission android:name="android\\.permission\\.${p}" tools:node="remove"/>`));
      expect(approved).not.toContain(`android.permission.${p}`);
      expect(expo.android.permissions).not.toContain(`android.permission.${p}`);
    }
    expect(manifest).toMatch(/<service android:name="expo\.modules\.location\.services\.LocationTaskService" tools:node="remove"\/>/);
  });

  it('the two location permissions are on the approved list', () => {
    expect(approved).toContain('android.permission.ACCESS_COARSE_LOCATION');
    expect(approved).toContain('android.permission.ACCESS_FINE_LOCATION');
  });

  it('a phone without a location part can still install the app from Google Play', () => {
    expect(manifest).toMatch(/<uses-feature android:name="android\.hardware\.location" android:required="false"\/>/);
  });

  it('the package is in package.json and in the lock file, in the version of Expo 56', () => {
    const want = (JSON.parse(text(MOBILE, 'package.json')) as { dependencies: Record<string, string> }).dependencies['expo-location'];
    expect(want).toBe('~56.0.26');
    const lock = JSON.parse(text(REPO, 'package-lock.json')) as { packages: Record<string, { version?: string; dependencies?: Record<string, string> }> };
    expect(lock.packages['apps/mobile'].dependencies?.['expo-location']).toBe(want);
    expect(lock.packages['node_modules/expo-location'].version).toMatch(/^56\.0\./);
  });

  it('a unit test gets the stand-in for the package, not the real one', () => {
    expect(text(MOBILE, 'vitest.config.ts')).toContain("{ find: 'expo-location', replacement: nativeStub }");
  });
});
