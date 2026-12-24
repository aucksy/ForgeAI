/**
 * R-775, family guard for D-66 (tracker T125): "timed work runs only while a screen is open or the
 * app is in front". The cause is a promised job kept in an on-screen timer (a React setTimeout or a
 * page poll) that stops when its screen closes or Android pauses the app. Each sibling now lives
 * where it keeps running: the plank end is a system alert, the quiet install is a native alarm,
 * the watch's rest end is timed by its workout service, the panel's receipt sweep is mounted by the
 * panel shell. This file checks the source so a new sibling of the same cause is caught.
 * Design: docs/designs/R-775.md section 2.
 */
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const MOBILE = path.resolve(__dirname, '..');
const APPS = path.resolve(MOBILE, '..');
const read = (p: string): string => fs.readFileSync(path.join(APPS, p), 'utf8');
const exists = (p: string): boolean => fs.existsSync(path.join(APPS, p));

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

const PHONE = 'mobile/modules/forge-phone/android/src/main';
const WEAR = 'mobile/android/wear/src/main/java/com/forgeai/wear';

describe('D-66 family: no promised job waits in a JS timer for the app to go to the background', () => {
  it('no AppState handler starts a setTimeout when the app goes to the background', () => {
    const hits: string[] = [];
    for (const f of walk(path.join(MOBILE, 'src'))) {
      const s = fs.readFileSync(f, 'utf8');
      if (!s.includes('AppState.addEventListener')) continue;
      for (const m of s.matchAll(/'background'/g)) {
        if (s.slice(m.index!, m.index! + 300).includes('setTimeout(')) hits.push(path.relative(MOBILE, f));
      }
    }
    expect(hits).toEqual([]);
  });

  it('the plank countdown schedules a system alert for its end and cancels its own', () => {
    const s = read('mobile/src/tracker/components/HoldTimerSheet.tsx');
    expect(s).toMatch(/scheduleHoldEnd\(/);
    expect(s).toMatch(/cancelHoldEnd\(/);
    expect(s).toMatch(/holdEndedAt\(/);
    expect(s).toMatch(/holdEndSound\(/);
    // G5 review: away at zero, the alert rings now (or already rang); the save never cancels it.
    expect(s).toMatch(/ringHoldEndNow\(owner, endsAt/);
    // The set and the rest are dated from the real end, not from the moment the app came back.
    const card = read('mobile/src/tracker/components/ExerciseLogCard.tsx');
    expect(card).toMatch(/completeTimedSet\([^)]*endedAt/);
    expect(card).toMatch(/afterTick\([^)]*endedAt/);
  });

  it('the quiet install goes to a native alarm; the JS timer is only for builds without it', () => {
    const prompt = read('mobile/src/components/UpdatePrompt.tsx');
    expect(prompt).toMatch(/armQuietInstall\(/);
    expect(prompt).not.toMatch(/setTimeout\(installDownloadedQuietly/);
    expect(read('mobile/src/tracker/phone/native.ts')).toMatch(/playUpdateQuietInstall\?\(allowed: boolean\): boolean/);
    expect(read(`${PHONE}/java/com/forgeai/phone/ForgePhoneModule.kt`)).toMatch(/Function\("playUpdateQuietInstall"\)/);
    const manifest = read(`${PHONE}/AndroidManifest.xml`);
    expect(manifest).toMatch(/QuietInstallReceiver[\s\S]{0,200}android:exported="false"|android:exported="false"[\s\S]{0,200}QuietInstallReceiver/);
    expect(exists(`${PHONE}/java/com/forgeai/phone/QuietInstall.kt`)).toBe(true);
    expect(exists(`${PHONE}/java/com/forgeai/phone/QuietInstallReceiver.kt`)).toBe(true);
    expect(read(`${PHONE}/java/com/forgeai/phone/QuietInstall.kt`)).toMatch(/DELAY_MS\s*=\s*15\s*\*\s*60\s*\*\s*1000L/);
  });

  it('the watch times a rest inside its workout service when exact alarms are off', () => {
    expect(exists(`${WEAR}/RestOnTime.kt`)).toBe(true);
    expect(read(`${WEAR}/RestOnTime.kt`)).toMatch(/LATE_MS\s*=\s*10_000L/);
    expect(read(`${WEAR}/WorkoutService.kt`)).toMatch(/fun timeRest\(/);
    expect(read(`${WEAR}/RestAlerts.kt`)).toMatch(/WorkoutService\.timeRest\(/);
    // G5 review: a late own alarm stays quiet only while the phone (whose copy buzzed) is connected.
    expect(read(`${WEAR}/RestAlerts.kt`)).toMatch(/RestOnTime\.buzzLate\(phoneConnected = nodes\.isNotEmpty\(\)\)/);
    expect(read(`${WEAR}/Bridging.kt`)).toMatch(/fun excludedTags\(canPost: Boolean, ownOnTime: Boolean/);
  });

  it('the panel receipt sweep is mounted by the panel shell, never only by one page', () => {
    expect(read('dashboard/src/crm/CrmApp.tsx')).toMatch(/<PaidOnlineJob(\s[^>]*)?\s*\/>/); // with or without props (R-1182)
    expect(read('dashboard/src/crm/pay/PaidOnline.tsx')).not.toMatch(/startVisiblePoll\(/);
    expect(read('dashboard/src/crm/pay/paidOnlineJob.tsx')).toMatch(/startVisiblePoll\(/);
  });
});

describe('R-775 quiet install plan (PURE)', () => {
  type Plan = { native: boolean | null; timer: boolean };
  const load = async () =>
    (await import('@/lib/updatePrompt')) as unknown as {
      quietInstallPlan: (st: string, o: { play: boolean; workoutOpen: boolean; native: boolean }) => Plan;
    };

  it('away: the native alarm is armed only for a Play copy with no workout open', async () => {
    const { quietInstallPlan } = await load();
    expect(quietInstallPlan('background', { play: true, workoutOpen: false, native: true })).toEqual({ native: true, timer: false });
    expect(quietInstallPlan('background', { play: true, workoutOpen: true, native: true })).toEqual({ native: false, timer: false });
    expect(quietInstallPlan('background', { play: false, workoutOpen: false, native: true })).toEqual({ native: false, timer: false });
  });

  it('back in front: the native alarm is called off; inactive (a pop-up over the app) changes nothing', async () => {
    const { quietInstallPlan } = await load();
    expect(quietInstallPlan('active', { play: true, workoutOpen: false, native: true })).toEqual({ native: false, timer: false });
    expect(quietInstallPlan('inactive', { play: true, workoutOpen: false, native: true })).toEqual({ native: null, timer: false });
  });

  it('an older build without the native piece keeps the JS timer as before', async () => {
    const { quietInstallPlan } = await load();
    expect(quietInstallPlan('background', { play: true, workoutOpen: false, native: false })).toEqual({ native: null, timer: true });
    expect(quietInstallPlan('background', { play: true, workoutOpen: true, native: false })).toEqual({ native: null, timer: false });
    expect(quietInstallPlan('active', { play: true, workoutOpen: false, native: false })).toEqual({ native: null, timer: false });
  });
});
