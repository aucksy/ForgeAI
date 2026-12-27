/**
 * R-1277 (A-26): "Include photos in my backup" was taken off the pages in November 2026, but it kept running for who had
 * it on. "Backup and restore" shows its card to them, and to nobody else. The page is drawn for real (test/helpers/draw.ts).
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const photos = vi.hoisted(() => ({ on: false, asked: [] as boolean[] }));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useRouter: () => ({ push: () => undefined }), useFocusEffect: (fn: () => (() => void) | undefined) => useEffect(fn, [fn]) };
});
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/settings/SettingsPage', async () => {
  const { createElement: el } = await import('react');
  return { SettingsPage: (p: { title: string; children: never }) => el('View', null, el('Text', null, p.title), p.children) };
});
vi.mock('@/components/settings/SettingRow', async () => {
  const { createElement: el } = await import('react');
  return {
    ToggleRow: (p: { title: string; value: boolean; onChange: (v: boolean) => void }) =>
      el('Pressable', { testID: p.title, onPress: () => p.onChange(!p.value) } as object, el('Text', null, `${p.title}: ${p.value ? 'on' : 'off'}`)),
  };
});
vi.mock('@/components/settings/AccountCard', async () => {
  const { createElement: el } = await import('react');
  return { AccountCard: () => el('Text', null, 'the account') };
});
vi.mock('@/components/stats/parts', async () => {
  const { createElement: el } = await import('react');
  return { LinkRow: (p: { title: string }) => el('Text', null, p.title) };
});
vi.mock('@/cloud/drive', () => ({ isDriveConfigured: () => true }));
vi.mock('@/cloud/googleHere', () => ({ driveRestoreHere: () => true }));
vi.mock('@/tracker/services/photoBackup', () => ({
  isPhotoBackupOn: async () => photos.on,
  syncPhotoBackup: async () => ({ kept: 2, total: 2, bytes: 2_000_000 }),
  togglePhotoBackup: async (next: boolean) => {
    photos.asked.push(next);
    photos.on = next;
    return { on: next, state: null, failed: false };
  },
}));

import BackupPage from '@/app/settings/backup';

import { draw, phone, type Drawn } from '../helpers/draw';

const SWITCH = 'Include photos in my backup';
/** The page of a member who never had the photo copy: the same as before. */
const PLAIN = ['Backup and restore', 'the account', 'Download my data', 'Restore from a backup', 'Bring back a Google Drive backup'];

let page: Drawn | null = null;
async function open(): Promise<Drawn> {
  page = draw(createElement(BackupPage as () => null));
  await page.settle();
  return page;
}
beforeEach(() => {
  phone.reset();
  Object.assign(photos, { on: false, asked: [] });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('the photo copy is on', () => {
  it('the card shows; switched off, the copies go and the card stays until the page is left', async () => {
    photos.on = true;
    const p = await open();
    await p.until(() => p.words().includes(`${SWITCH}: on`));
    await p.tap(SWITCH);
    await p.settle();
    expect(photos.asked).toEqual([false]);
    expect(p.words()).toContain(`${SWITCH}: off`);
    p.unmount();
    expect((await open()).words()).toEqual(PLAIN);
  });

  it('on an iPhone (the setting came with a restored file) there is no card: its words are about Android', async () => {
    photos.on = true;
    phone.os = 'ios';
    expect((await open()).words()).toEqual(PLAIN);
  });
});

it('the photo copy is off: one backup, as before', async () => {
  expect((await open()).words()).toEqual(PLAIN);
});
