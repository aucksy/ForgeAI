/**
 * F444 (iphone-gym-alerts, review 24 Dec 2026): an iPhone member who agrees on the terms sheet with "Get news from your
 * gym" on is asked "Allow notifications" after "Continue". Before, the sheet saved the choice and nothing asked.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ plat: { OS: 'ios' as string }, ask: vi.fn(async (_m: string) => true) }));
vi.mock('react-native', () => ({ Platform: h.plat }));
vi.mock('@/db', () => ({ getMeta: vi.fn(async () => null), setMeta: vi.fn(async () => undefined) }));
vi.mock('@/tracker/phone/phonePrefs', () => ({ usePhonePrefs: { getState: () => ({}) } }));
vi.mock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: null }) } }));
vi.mock('@/shop/gymMessagesAsk', () => ({ askGymMessages: h.ask }));

import { setIphoneGymAlertsForTests } from '@/shop/iphoneGymAlerts';
import { setTermsPaused, setUnder18Hold } from '@/shop/termsReask';
import { askAfterTerms } from '@/shop/termsTickRun';

const ON = { trainers: false, machines: false, messages: true };

beforeEach(() => {
  h.plat.OS = 'ios';
  h.ask.mockClear();
  setIphoneGymAlertsForTests(true); // gym pop-ups on iPhone are switched off in a normal build (iphoneGymAlerts.ts)
  setTermsPaused(false);
  setUnder18Hold(false);
});

describe('F444: the ask after the terms sheet', () => {
  it('iPhone, messages on: asks once', async () => {
    await askAfterTerms(ON);
    expect(h.ask).toHaveBeenCalledTimes(1);
    expect(h.ask).toHaveBeenCalledWith('request');
  });

  it('NEGATIVE: messages off, no gym, Android, or sharing still paused: nothing is asked', async () => {
    await askAfterTerms({ ...ON, messages: false });
    await askAfterTerms(null);
    h.plat.OS = 'android';
    await askAfterTerms(ON);
    h.plat.OS = 'ios';
    setUnder18Hold(true);
    await askAfterTerms(ON);
    expect(h.ask).not.toHaveBeenCalled();
  });

  it('the sheet asks only after its "Continue" was saved and the sheet closed', () => {
    const sheet = readFileSync(resolve(__dirname, '../../src/app/terms-changed.tsx'), 'utf8');
    expect(sheet).toMatch(/if \(ok\) \{\s*close\('continue'\);\s*void askAfterTerms\(saved\);/);
    expect(sheet.match(/askAfterTerms\(/g)).toHaveLength(1);
  });
});
