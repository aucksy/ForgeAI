/**
 * F444 (iphone-gym-alerts, review 24 Dec 2026): the address an iPhone sends with a help question, for "the team replied".
 * With "Messages from my gym" off the iPhone takes no pop-ups, so it sends no address; with it on, it registers again.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ sent: [] as Record<string, unknown>[], switchOn: true, sync: vi.fn(async () => undefined) }));
const APPLE = '0f'.repeat(32);

vi.mock('@/lib/fetchTimeout', () => ({
  fetchWithTimeout: async (_url: string, init: { body: string }) => {
    h.sent.push(JSON.parse(init.body) as Record<string, unknown>);
    return new Response(JSON.stringify({ ok: true, id: 4, answer: 'From the help pages.', ai: false }), { status: 201 });
  },
}));
vi.mock('@/lib/helpHistoryStore', () => ({ useHelpHistory: { getState: () => ({ add: async () => undefined, settle: async () => undefined }) } }));
vi.mock('@/db', () => ({ getMeta: async () => 'install-12345678', setMeta: async () => undefined }));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: async (fn: () => Promise<void>) => fn() }));
vi.mock('@/shop/noticeAlertsRun', () => ({ gymPopupsLine: async () => '' }));
vi.mock('@/shop/pushToken', () => ({ syncPushToken: h.sync }));
vi.mock('@/tracker/phone/phonePrefs', () => ({ usePhonePrefs: { getState: () => ({ gymMessagesOn: h.switchOn }) } }));
// react-native and async-storage are both the one native stub here (vitest.config.ts), so one mock serves both.
vi.mock('react-native', () => ({
  Platform: { OS: 'ios', constants: {} },
  default: { getItem: async () => JSON.stringify({ memberKey: 'k1', token: '0f'.repeat(32), savedAt: 1 }) },
}));

import { sendFeedback } from '@/lib/feedback';
import { setIphoneGymAlertsForTests } from '@/shop/iphoneGymAlerts';

beforeEach(() => {
  h.sent.length = 0;
  h.sync.mockClear();
  setIphoneGymAlertsForTests(true); // gym pop-ups on iPhone are switched off in a normal build (iphoneGymAlerts.ts)
});

describe('F444: a help question from an iPhone', () => {
  it('switch on: the address goes with the question, and the iPhone registers again', async () => {
    h.switchOn = true;
    await sendFeedback('How do I join my gym?', {});
    expect(h.sent[0]!.pushTo).toBe(APPLE);
    await vi.waitFor(() => expect(h.sync).toHaveBeenCalledTimes(1));
  });

  it('NEGATIVE: switch off: no address goes, and the iPhone does not register', async () => {
    h.switchOn = false;
    await sendFeedback('How do I leave my gym?', {});
    expect(h.sent[0]!.pushTo).toBe('');
    expect(h.sync).not.toHaveBeenCalled();
  });
});
