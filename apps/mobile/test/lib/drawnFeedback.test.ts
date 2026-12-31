/**
 * R-1301, row 10 and the help message of row 13: the page "Help and feedback" and the sheet of the round button, drawn
 * for real (test/helpers/draw.ts) with a typed message and an answer of the server. Before, only the words were tested:
 * no test drew the box after an error, so nothing showed that the typed message stays or that the line is on the page.
 * Stand-ins: the server's answer, the database, the microphone, the watch log and the native parts.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ status: 503, body: null as unknown, sent: [] as { url: string; text: string }[], meta: new Map<string, string>() }));

vi.mock('react-native', async () => {
  const none = (): void => undefined;
  class Value {
    interpolate = (): number => 0;
    setValue = none;
    getTranslateTransform = (): object[] => [];
  }
  return (await import('../helpers/draw')).nativePart({
    Animated: { View: 'View', Value, ValueXY: Value, timing: () => ({ start: none, stop: none }), spring: () => ({ start: none, stop: none }) },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    // expo-audio is the same stand-in file as react-native (vitest.config.ts).
    useAudioRecorder: () => null,
    useAudioRecorderState: () => ({ isRecording: false, durationMillis: 0 }),
  });
});
vi.mock('@react-native-community/netinfo', async () => (await import('../helpers/draw')).netInfoPart());
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('expo-router', () => ({ usePathname: () => '/session/active', useLocalSearchParams: () => ({}) }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0.0' } } }));
vi.mock('@/lib/fetchTimeout', () => ({
  fetchWithTimeout: async (url: string, init: { body: string }) => {
    // The question for new replies of the team, when the app opens: not a message.
    if (url.endsWith('/replies')) return new Response('{}', { status: 200 });
    h.sent.push({ url, text: (JSON.parse(init.body) as { text: string }).text });
    return new Response(h.body === null ? 'error' : JSON.stringify(h.body), { status: h.status });
  },
}));
vi.mock('@/lib/feedbackVoice', async () => ({
  CLIP_OPTIONS: {},
  MAX_CLIP_MS: 120_000,
  MIN_CLIP_MS: 700,
  VOICE_WORDS: { speak: 'Speak', speakLabel: 'Speak', privacy: 'About your voice' },
  clipClock: () => '0:00',
  deleteClip: () => undefined,
  levelFromMetering: () => 0,
  mergeHeard: (a: string) => a,
  transcribe: async () => ({ ok: false, words: '' }),
}));
vi.mock('@/db', () => ({ getMeta: async (k: string) => h.meta.get(k) ?? null, setMeta: async (k: string, v: string) => void h.meta.set(k, v) }));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: async (run: () => Promise<unknown>) => run() }));
vi.mock('@/shop/noticeAlertsRun', () => ({ gymPopupsLine: async () => '' }));
vi.mock('@/shop/gymStore', async () => ({ useGymShop: await (await import('../helpers/draw')).storePart({ link: null }) }));
vi.mock('@/lib/watchDiag', () => ({ sendWatchLog: async () => 'none', WATCH_LOG_WORDS: {} }));
vi.mock('@/lib/feedbackButtonStore', async () => ({
  useFeedbackButton: await (await import('../helpers/draw')).storePart({
    loaded: true,
    enabled: true,
    spot: { side: 'right', y: 0.5 },
    sheetFor: 'session/active',
    tabBarHeight: null,
    aside: false,
    setAside: () => undefined,
    load: async () => undefined,
    close: () => undefined,
  }),
}));
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui/useReduceMotion', () => ({ useReduceMotion: () => true }));
vi.mock('@/components/KeyboardRoom', () => ({ useKeyboardFrame: () => null }));
vi.mock('@/components/HelpVideoRow', () => ({ HelpVideosSection: () => null }));
vi.mock('@/components/settings/SettingRow', () => ({ ToggleRow: () => null }));
vi.mock('@/components/settings/SettingsPage', async () => ({ SettingsPage: (await import('../helpers/draw')).kitPart().Screen }));
vi.mock('@/components/feedback/HelpQuestions', () => ({ HelpQuestions: () => null }));
vi.mock('@/components/feedback/HelpConversation', () => ({ HelpConversation: () => null }));
vi.mock('@/components/feedback/WatchLogSwitch', () => ({
  useWatchLog: () => ({ available: false, on: false, setOn: () => undefined }),
  WatchLogSwitch: () => null,
}));

import FeedbackPage from '@/app/settings/feedback';
import { FeedbackButtonHost } from '@/components/feedback/FeedbackButton';

import { draw, phone, type Drawn } from '../helpers/draw';

const BOX = 'Your feedback';
const TYPED = 'The timer does not ring.';
const TROUBLE = 'MettleUp has a problem right now. Your message is still here. Try again in a few minutes, or write to contact@mettleup.fit.';
const THANKS = 'Thanks! We read every message. When we reply, you see it under "Your questions".';
const REASON = 'You sent many messages today. Please try again tomorrow.';

let page: Drawn | null = null;
beforeEach(() => {
  phone.reset();
  h.meta.clear();
  h.sent = [];
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.restoreAllMocks();
});

describe.each([
  { name: 'Settings, "Help and feedback"', part: FeedbackPage, send: 'feedback-send' },
  { name: 'the sheet of the round button', part: FeedbackButtonHost, send: 'feedback-button-send' },
])('R-1301: $name', ({ part, send }) => {
  /** Types the message, sends it, and waits until Send is no longer busy. */
  const typeAndSend = async (status: number, body: unknown): Promise<Drawn> => {
    Object.assign(h, { status, body });
    const p = draw(createElement(part));
    page = p;
    await p.settle();
    await p.type(BOX, TYPED);
    await p.tap(send);
    await p.until(() => h.sent.length > 0 && !p.words().includes('Sending. The answer usually takes a few seconds.'));
    expect(h.sent[0]).toEqual({ url: 'https://app.mettleup.fit/api/help', text: TYPED });
    return p;
  };

  it('row 10: our server answers 503: the line gives the mail address, the message stays, and Send works again', async () => {
    const p = await typeAndSend(503, null);
    expect(p.live()).toContain(TROUBLE);
    expect(p.value(BOX)).toBe(TYPED);
    const before = h.sent.length;
    Object.assign(h, { status: 201, body: {} });
    await p.tap(send);
    await p.until(() => p.words().includes(THANKS));
    expect(h.sent[before].text).toBe(TYPED);
    expect(p.words()).not.toContain(TROUBLE);
  });

  it('row 13: a good answer says thanks and empties the box', async () => {
    const p = await typeAndSend(201, {});
    expect(p.live()).toContain(THANKS);
    expect(p.value(BOX)).toBe('');
    expect(p.words()).not.toContain(TROUBLE);
  });

  it('row 13: a refusal with a reason shows that reason, and the message stays', async () => {
    const p = await typeAndSend(429, { error: REASON });
    expect(p.live()).toContain(REASON);
    expect(p.value(BOX)).toBe(TYPED);
    expect(p.words()).not.toContain(TROUBLE);
  });
});
