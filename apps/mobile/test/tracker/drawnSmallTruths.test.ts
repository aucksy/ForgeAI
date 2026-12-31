/**
 * R-1277 (D-47): two parts drawn for real (test/helpers/draw.ts); before, only their words were tested. The share sheet
 * of a routine names the pages where the other member opens the file, in a line that no limit cuts. The rest alerts row
 * of a phone that holds MettleUp back says what to do, and its tap opens that page. The phone's answers are made up.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  shared: [] as string[],
  restricted: false as boolean | null,
  opened: [] as string[],
  /** The phone opens its own page for the app. */
  appPage: true,
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui/Icon', () => ({ Icon: () => null }));
vi.mock('@/components/ui/PageFill', () => ({ NoPageFill: (p: { children: never }) => p.children }));
vi.mock('@/components/ui/useCountsAsSheet', () => ({ useCountsAsSheet: () => undefined }));
vi.mock('@/components/ui/useReduceMotion', () => ({ useReduceMotion: () => true }));
vi.mock('@/components/KeyboardRoom', () => ({ useKeyboardFrame: () => null }));
vi.mock('@/lib/keyboardRoom', () => ({ keyboardRoom: () => 0 }));
vi.mock('@/lib/tell', () => ({ tell: async () => undefined }));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => false }));
vi.mock('@/tracker/components/DoneSheet', () => ({ DoneSheet: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/services/routineShare', () => ({
  shareRoutinesAsText: async () => void h.shared.push('text'),
  shareRoutinesAsFile: async () => (h.shared.push('file'), true),
}));
vi.mock('@/components/settings/SettingRow', async () => {
  const { createElement: el } = await import('react');
  return { SettingRow: (p: { title: string; caption?: string }) => el('View', null, el('Text', null, p.title), el('Text', null, p.caption)) };
});
vi.mock('@/tracker/services/workoutAlerts', () => ({ iphoneAlertPermission: async () => null, notificationsGranted: async () => true }));
vi.mock('@/tracker/services/restCard', () => ({
  nativeNotificationsEnabled: () => true,
  canScheduleExact: () => true,
  alertChannelState: () => 'ok',
  backgroundRestricted: () => h.restricted,
  openAppSettings: () => (h.opened.push('the page of the app'), h.appPage),
  openAlertChannelSettings: () => (h.opened.push('the page of the alert'), true),
  openExactAlarmSettings: () => (h.opened.push('"Alarms & reminders"'), true),
  openNotificationSettings: () => (h.opened.push('notifications'), true),
}));

import { RestAlertsStatusRow } from '@/tracker/components/RestAlertsStatusRow';
import { ShareRoutineSheet } from '@/tracker/components/ShareRoutineSheet';

import { draw, phone, type Drawn } from '../helpers/draw';

let page: Drawn | null = null;
beforeEach(() => {
  phone.reset();
  Object.assign(h, { shared: [], restricted: false, opened: [], appPage: true });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('the share sheet of a routine', () => {
  const closed = vi.fn();
  const sheet = (folder: string | null): Drawn => {
    closed.mockClear();
    page = draw(createElement(ShareRoutineSheet, { visible: true, folder, routines: [{ name: 'Push day' }] as never, onClose: closed }));
    return page;
  };

  it('says where the other member opens the file, in a line of its own that is never cut', () => {
    const p = sheet(null);
    expect(p.words()).toEqual([
      'Share Push day',
      'Text that anyone can read, or a file for another MettleUp member.',
      'Send as text',
      'Send as a file',
      'To open the file, the other member taps “Find a plan” in MettleUp, then “Import a routine file”.',
    ]);
    expect(p.byId('share-routine-how').numberOfLines).toBeUndefined();
  });

  it.each([
    ['Send as text', 'text'],
    ['Send as a file', 'file'],
  ])('still works: "%s" of a folder', async (label, what) => {
    const p = sheet('My plan');
    expect(p.words()[0]).toBe('Share My plan');
    await p.tap(label);
    expect([closed.mock.calls.length, h.shared]).toEqual([1, [what]]);
  });
});

describe('the rest alerts row', () => {
  const row = async (): Promise<Drawn> => {
    page = draw(createElement(RestAlertsStatusRow, {}));
    await page.settle();
    return page;
  };

  it('the phone holds MettleUp back: the row says what to do, and the tap opens the page of the app', async () => {
    h.restricted = true;
    const p = await row();
    expect(p.words()).toEqual([
      'Rest alerts: May be late — tap to fix',
      'Your phone stops MettleUp in the background. Tap here, open "Battery" and let MettleUp run in the background.',
    ]);
    await p.tap('rest-alerts-status-row-open-fix-for');
    expect([h.opened, phone.opened]).toEqual([['the page of the app'], []]);
  });

  it('that page does not open: the tap opens the settings of the app the other way', async () => {
    Object.assign(h, { restricted: true, appPage: false });
    await (await row()).tap('rest-alerts-status-row-open-fix-for');
    expect(phone.opened).toEqual(['settings']);
  });

  it('the member let MettleUp run and came back: the row goes', async () => {
    h.restricted = true;
    const p = await row();
    h.restricted = false;
    phone.front('active');
    await p.settle();
    expect(p.words()).toEqual([]);
  });

  it('a phone that holds nothing back: no row', async () => {
    expect((await row()).words()).toEqual([]);
  });
});
