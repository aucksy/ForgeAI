/**
 * R-339: on the iPhone build, Settings leaves out the rows that are not built there yet (reminders,
 * watch, Health, widgets) and says so in one plain line, never an Android page that does nothing.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { gymMessagesLine, NOT_ON_IPHONE_YET, notificationsLine, settingsGroups } from '@/components/settings/settingsLines';
import { setIphoneGymAlertsForTests } from '@/shop/iphoneGymAlerts';

const BASE = { gymName: null, canAddGymLogo: false, hasHealth: true, coach: false, watch: true };

afterEach(() => setIphoneGymAlertsForTests(null));

describe('Settings on iPhone', () => {
  it('Android keeps every row and no note', () => {
    const g = settingsGroups(BASE);
    const keys = g.flatMap((x) => x.rows.map((r) => r.key));
    expect(keys).toEqual(expect.arrayContaining(['reminders', 'watch', 'health', 'widgets']));
    expect(g.some((x) => x.note)).toBe(false);
  });

  it('F444 R1, the switch on: Reminders shows on iPhone (for "Messages from my gym"); watch, Health and widgets do not', () => {
    setIphoneGymAlertsForTests(true);
    const keys = settingsGroups({ ...BASE, iphone: true }).flatMap((x) => x.rows.map((r) => r.key));
    for (const k of ['watch', 'health', 'widgets']) expect(keys).not.toContain(k);
    expect(keys).toContain('reminders');
  });

  it('iPhone leaves out reminders, watch, Health and widgets and says so', () => {
    const g = settingsGroups({ ...BASE, iphone: true });
    const keys = g.flatMap((x) => x.rows.map((r) => r.key));
    for (const k of ['reminders', 'watch', 'health', 'widgets']) expect(keys).not.toContain(k);
    const phone = g.find((x) => x.title === 'Phone and watch');
    expect(phone?.rows).toEqual([]);
    expect(phone?.note).toBe(NOT_ON_IPHONE_YET);
    expect(keys).toEqual(expect.arrayContaining(['profile', 'units', 'backup', 'erase', 'about']));
  });

  it('the note uses plain member words', () => {
    expect(NOT_ON_IPHONE_YET).toMatch(/^Not on iPhone yet: /);
    expect(NOT_ON_IPHONE_YET).not.toMatch(/\b(volume|PR|session)\b/i);
  });
});

describe('F444: the Reminders row line on iPhone (try-out 1, 21 Dec 2026)', () => {
  it('says whether gym messages are on, never "Reminders off" (reminders are not on iPhone yet)', () => {
    expect(gymMessagesLine(true)).toBe('Gym messages on');
    expect(gymMessagesLine(false)).toBe('Gym messages off');
  });
  it('still works: Android keeps the reminders line', () => {
    expect(notificationsLine(false, '7:00 am')).toBe('Reminders off');
    expect(notificationsLine(true, '6:00 pm')).toBe('Reminders on, 6:00 pm');
  });
  it('the Settings page picks the gym line on iPhone only', () => {
    const src = readFileSync(resolve(__dirname, '../../src/app/settings/index.tsx'), 'utf8');
    expect(src).toMatch(/Platform\.OS === 'ios'\s*\?\s*gymMessagesLine\(gymMessagesOn\)\s*:\s*notificationsLine\(remindersOn/);
  });
});
