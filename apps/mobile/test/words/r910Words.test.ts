/**
 * R-910 (owner, 5 Dec 2026: "Yes to fixing 13 serious word problems"; the 12 privacy lines approved word for word
 * ~12:45 IST, "Yes, approve all"). Design note docs/designs/R-910.md.
 *
 * Member-facing privacy and deletion lines were absolute promises ("only on this phone", "we never message you",
 * "everything is deleted") that later features made untrue. Each new line is held here word for word, and the
 * family guard scans every source file for the old promises so none comes back. The rest card's "Done" (phone and
 * watch) logs the next set; it is renamed "Complete set", and the Kotlin sources are scanned for a "Done" action.
 *
 * Tests-first commit: every case was it.fails (each failed on main); the build turned them into plain tests.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.81.0', extra: {} } } }));

import { ACCOUNT_WORDS } from '@/cloud/accountWords';
import { PHONE_ACCOUNT_WORDS } from '@/cloud/phoneAccount';
import { VOICE_WORDS } from '@/lib/feedbackVoice';
import { SAFEKEEP_WORDS } from '@/lib/safekeepNudge';
import { ERASE_WORDS } from '@/onboarding/eraseWords';
import { SIGN_IN } from '@/onboarding/phoneSignIn';
import * as welcomeGym from '@/onboarding/welcomeGym';
import { accountLineShown, START_WORDS } from '@/onboarding/welcomeStart';
import { BOARD_WORDS } from '@/shop/boardWords';
import { leaveQuestion } from '@/shop/gym';
import { whyText } from '@/tracker/lib/kgTarget';
import { LATE_DONE_TEXT } from '@/tracker/services/restDoneRun';
import * as switcher from '@/tracker/services/switcher';

const MOBILE = resolve(__dirname, '../..');
const kg = (n: number): string => `${n} kg`;

describe('R-910 privacy lines, word for word (owner approved 5 Dec 2026)', () => {
  it('row 1: the keep-safe card says the workouts are not in an account yet', () => {
    expect(SAFEKEEP_WORDS.body).toBe(
      'Your workouts are not saved in a MettleUp account yet, so you could lose them with this phone. Confirm your phone number once, and MettleUp keeps a copy in your account.',
    );
  });

  it('row 2: the Hevy and Strong card says the same true line whatever the account state', () => {
    const line = 'Bring your workouts, records and routines into MettleUp.';
    expect(switcher.switcherLine({ later: false, selected: null, signedIn: false })).toBe(line);
    expect(switcher.switcherLine({ later: false, selected: null, signedIn: true })).toBe(line);
    expect('SWITCHER_LOCAL_LINE' in switcher).toBe(false);
  });

  it('row 3: What my gym can see has one true paragraph', () => {
    expect(BOARD_WORDS.seesIntro).toBe(
      "Your gym's staff always see your name, join date, check-ins, when you last opened the app, and how many workouts and kg you log each day. Other members see your name and workouts only if you share with gym mates. The gym's team then sees your posts and photo too. Your body weight and progress photos are never sent to your gym. Your gym gets your notes only in a workout report you agree to send.",
    );
    expect('seesIntroMachines' in BOARD_WORDS).toBe(false);
  });

  it('row 4: the leave sheet says what MettleUp deletes and what the gym keeps', () => {
    const base =
      'Your workouts stay in the app. We delete your daily numbers, trainer summary, machine use, shared workouts and messages at this gym when you leave, or as soon as your phone is back online. Your gym keeps your membership, payment and check-in records. You can join again with the gym code.';
    expect(leaveQuestion({ gymName: 'Iron Den', branded: false, orders: [] }).body).toBe(base);
    expect(leaveQuestion({ gymName: 'Iron Den', branded: true, orders: [] }).body).toBe(`The app goes back to MettleUp's colours. ${base}`);
  });

  it('row 4 sibling: the line under Leave in Settings > Your gym', () => {
    expect(BOARD_WORDS.leaveSub).toBe(
      'Your workouts stay in the app. We delete your workout numbers and messages at your gym when you leave, or as soon as your phone is back online. Your gym keeps your membership, payment and check-in records.',
    );
  });

  it('row 5: the phone sign-in line says the message makes an account', () => {
    expect(SIGN_IN.privacy).toBe(
      'Sending the WhatsApp message makes your MettleUp account. Your account saves your workouts, routines, body weight and measurements, and keeps only a scrambled code of your phone number. If you join the gym we find, we save your number with that gym.',
    );
  });

  it('row 6: the WhatsApp line says MettleUp may reply, in both places', () => {
    const how = "WhatsApp opens with a message ready. Send it, then come back here. This verification costs nothing, and MettleUp's WhatsApp number may reply to say if it worked.";
    expect(SIGN_IN.how).toBe(how);
    expect(PHONE_ACCOUNT_WORDS.how).toBe(how);
  });

  it('row 8: the delete message names the hidden copy, the way back and the backup', () => {
    expect(ACCOUNT_WORDS.deleted).toBe(
      'We deleted your MettleUp account. We keep a hidden copy of your saved data for 7 days. To get it back, write to contact@mettleup.fit within those 7 days. After that we delete it for good, and our nightly backup can keep it for up to 7 more days. Your workouts stay on this phone. If you joined a gym, that gym keeps its own records about you.',
    );
    expect(ACCOUNT_WORDS.deletedKeptSignIn).toBe(
      'We deleted your saved data on MettleUp, and we keep a hidden copy for 7 days. To get it back, write to contact@mettleup.fit within those 7 days. After that we delete it for good, and our nightly backup can keep it for up to 7 more days. Your Google sign-in stays because your gym uses it. Your workouts stay on this phone, and your gym keeps its own records about you.',
    );
  });

  it('row 8 sibling: the Erase screen line under Delete my account', () => {
    expect(ERASE_WORDS.deleteAccountSub).toBe(
      'This choice deletes your MettleUp account and clears this phone. You can get your saved data back within 7 days if you write to us.',
    );
  });

  it('row 9: the voice feedback line names the 30-day log', () => {
    expect(VOICE_WORDS.privacy).toBe(
      'When you tap "Stop", your recording goes through our server to an AI service in the USA that turns it into text. We do not keep the recording. That service may keep a log for up to 30 days to fix a fault or stop misuse. The text reaches us only if you tap "Send".',
    );
  });

  it('row 10: the welcome line, shown only under a button that signs in to an account', () => {
    expect(START_WORDS.accountLine).toBe(
      'Signing in makes a MettleUp account that saves your workouts, routines, body weight and measurements. They come back when you sign in on a new phone.',
    );
    const shown = accountLineShown;
    expect(shown(['phone', 'otherWays'] as const, false)).toBe(true);
    expect(shown(['google', 'joinGym', 'bringWorkouts', 'useWithoutLink', 'demo'] as const, true)).toBe(true);
    // A Google button that only restores a Drive backup makes no account: no line.
    expect(shown(['google', 'joinGym', 'bringWorkouts', 'useWithoutLink', 'demo'] as const, false)).toBe(false);
    // A build that cannot sign in.
    expect(shown(['useWithout', 'joinGym', 'bringWorkouts', 'demo'] as const, true)).toBe(false);
  });

  it('the unused welcome gym line is gone (audit row 29)', () => {
    expect('WELCOME_GYM_WHY' in welcomeGym).toBe(false);
  });
});

describe('R-910 between-set lines', () => {
  it('row 31: the target box says why in a full short sentence', () => {
    expect(whyText({ kind: 'heavier', lower: true }, kg)).toBe('The weight is heavier, so the target total is lower.');
    expect(whyText({ kind: 'heavier' }, kg)).toBe('The weight is heavier, so some sets aim for fewer reps.');
    const prog = readFileSync(join(MOBILE, 'src/tracker/engine/progression.ts'), 'utf8');
    expect(prog).not.toContain('Heavier weight, so');
    expect(prog).toContain('The weight is heavier, so each set aims for fewer reps');
  });

  it('row 44: the late-tap note names the renamed button', () => {
    expect(LATE_DONE_TEXT).toBe('The app opened more than 10 minutes after you tapped "Complete set", so this set was not saved. Tick it to save it.');
  });

  it('row 44: no rest card on the phone or the watch has a "Done" button', () => {
    const phone = readFileSync(join(MOBILE, 'modules/forge-rest/android/src/main/java/com/forgeai/rest/RestCard.kt'), 'utf8');
    const watch = readFileSync(join(MOBILE, 'android/wear/src/main/java/com/forgeai/wear/RestAlerts.kt'), 'utf8');
    expect(phone).not.toMatch(/Builder\([^)]*\), "Done",/);
    expect(watch).not.toMatch(/addAction\([^,]+, "Done",/);
    // Owner decision 5 Dec 2026: the phone card has no set button at all now (test/tracker/phoneCardsNoSave.test.ts).
    expect(phone).not.toContain('COMPLETE_SET');
    expect(watch).toContain('RestText.COMPLETE_SET');
  });
});

/** Every .ts/.tsx under src, with comments taken out (a comment may quote an old line on purpose). */
function sourceTexts(): { file: string; text: string }[] {
  const out: { file: string; text: string }[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name)) {
        const raw = readFileSync(p, 'utf8');
        const text = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
        out.push({ file: p.slice(MOBILE.length + 1).split('\\').join('/'), text });
      }
    }
  };
  walk(join(MOBILE, 'src'));
  return out;
}

/** The family guard: absolute promises the code and the privacy notice (4 Dec 2026) do not keep. */
const BANNED = [
  'we never message you',
  'is not kept for this',
  'Neither we nor that service keep it',
  'MettleUp never sends',
  'Everything stays on this phone',
  'only on this phone. Confirm',
  'everything saved on MettleUp are deleted',
  'everything saved in it. It also clears',
  'deletes everything it keeps about you',
  'Your gym gives you a code to check in and order from its shop',
] as const;

// Held lines that stay until their own card (docs/designs/R-910.md section 6): the under-18 pop-up (row 7, server
// deletes not applied yet) and the join screen (InviteScreen.tsx, the later join card).
const HELD: Record<string, readonly string[]> = {
  'src/cloud/ageRule.ts': ['deletes everything it keeps about you'],
};

describe('R-910 family guard: no untrue promise comes back', () => {
  it('no source file carries a banned promise', () => {
    const hits: string[] = [];
    for (const { file, text } of sourceTexts()) {
      for (const b of BANNED) {
        if (text.includes(b) && !(HELD[file] ?? []).includes(b)) hits.push(`${file}: "${b}"`);
      }
    }
    expect(hits).toEqual([]);
  });
});
