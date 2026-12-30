/**
 * R-1277 (D-47): a tap opens what its words say, and a line names what the member can really do. Read as text: the parts
 * themselves are native, or drawn by the phone.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { statusText } from '@/tracker/services/restAlertAccess';

const src = (f: string): string => readFileSync(resolve(__dirname, '../../src', f), 'utf8');
const native = (f: string): string => readFileSync(resolve(__dirname, '../../modules/forge-phone/android/src/main', f), 'utf8').replace(/\r\n/g, '\n');

describe('the gym widget', () => {
  const kt = native('java/com/forgeai/phone/Widgets.kt');
  const gym = kt.slice(kt.indexOf('fun gym(ctx: Context)'), kt.indexOf('private val DAY_IDS'));

  it('the whole widget opens what its words say (the rule: GymTap.kt, tested by GymTapTest)', () => {
    expect(gym).toContain('v.setOnClickPendingIntent(R.id.forge_gym_root, open(ctx, tap, 23))');
    expect(gym).toContain('val tap = GymTap.path(word, at, now, GYM_FRESH_MS)');
  });

  it('"Check in" always opens the camera', () => {
    expect(gym).toContain('v.setOnClickPendingIntent(R.id.forge_gym_action, open(ctx, "scan", 25))');
  });

  it('with no gym, the words "Join your gym" and "Open" open the Gym tab: no old tap stays on them', () => {
    expect(gym.split('v.setOnClickPendingIntent(R.id.forge_gym_action, open(ctx, "shop", 25))')).toHaveLength(3);
  });

  it('the spoken text says what the tap does', () => {
    expect(gym).toContain('if (tap == "scan") "Tap to check in" else "Tap to open the Gym tab"');
  });

  it('"Check in" is easy to hit: the space around the words belongs to them', () => {
    const xml = native('res/layout/forge_widget_gym.xml');
    const action = xml.slice(xml.indexOf('@+id/forge_gym_action'));
    for (const pad of ['android:paddingStart="24dp"', 'android:paddingTop="8dp"', 'android:paddingBottom="16dp"']) expect(action, pad).toContain(pad);
  });
});

it('"Open Profile" on the note about the setup answers opens the page that has them', () => {
  const card = src('onboarding/components/StraightInNoteCard.tsx');
  expect(card).toContain("router.push('/edit-profile' as Href)");
  expect(card).not.toContain("'/profile'");
});

it('the phone holds MettleUp back: the line says what to do on the page that opens', () => {
  expect(statusText('held-back').caption).toBe('Your phone stops MettleUp in the background. Tap here, open "Battery" and let MettleUp run in the background.');
});

it('sharing a routine: the sheet says where the other member opens the file', () => {
  const sheet = src('tracker/components/ShareRoutineSheet.tsx');
  expect(sheet).toContain('Send text that anyone can read, or a file for another MettleUp member. They open the file in MettleUp with "Find a plan", then "Import a routine file".');
});

it('those two names are the names that the app shows', () => {
  const page = src('app/programs/index.tsx');
  expect(page).toContain('title="Find a plan"');
  expect(page).toContain('title="Import a routine file"');
});
