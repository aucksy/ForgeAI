/**
 * R-1264: every question that an open panel asks again and again, added up. All gyms share 100,000 free Cloudflare requests a
 * day; one panel once used 727 an hour, because each new look was judged alone (R-1188 added 120 and nobody saw it).
 *
 * The seconds and the questions are READ FROM THE CODE (timersOf.ts), and compared with the list below. So a new timer, a
 * faster one, or one more question in an old one makes this test red. Then:
 *  - it only reads: put the function's name in LOOKS (src/lib/serverAddress.ts), and the timer in this list;
 *  - it saves, signs in, pays or needs our own server: 'ours' follows by itself, and the sums below must still hold;
 *  - it asks no server: QUIET, with the reason.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import { testPollMs } from '../../src/crm/logic/webPush';
import { LOOKS } from '../../src/lib/serverAddress';
import { constantOf, timersOf, type Timer } from './timersOf';

const CRM = join(__dirname, '../../src/crm');
const SLOW = 60_000; // the panel has some hundred files

interface Look {
  file: string;
  /** How often its timer runs, in seconds. */
  s: number;
  asks: string[];
  /** 'today': all the time while Today is in view. 'pays': the same, only in a gym with online payments. */
  when: 'today' | 'pays' | 'other page' | 'short';
  /** Asked less often than the timer runs: the constant with the least time between two questions. */
  gap?: [file: string, name: string];
  /** What the timer can also ask, only when there is something to do (not in the sum). */
  sometimes?: string[];
  /** What the reader cannot follow, and the words in the code that show it. */
  unseen?: { asks: string[]; words: string };
}

const LIST: Look[] = [
  { file: 'store.tsx', s: 15, asks: [], when: 'today', unseen: { asks: ['crm_pull'], words: 'await refresh()' } },
  { file: 'auth/NewPinAsks.tsx', s: 30, asks: ['staff_new_pin_asks'], when: 'today' },
  {
    file: 'ui/NeedsYou.tsx', s: 60, asks: ['owner_alert_list'], when: 'today',
    // The five lists, every LISTS_EVERY_MS or after an alert; owner_alerts on a server before 0098; owner_questions while a
    // trainer's question waits; owner_web_push_on when this device's alerts are of another branch.
    sometimes: ['owner_alert_settings', 'owner_alerts', 'owner_phone_links', 'owner_plan_requests', 'owner_question_count', 'owner_questions', 'owner_talk_count', 'owner_web_push_on'],
  },
  { file: 'shop/ShopProvider.tsx', s: 60, asks: ['owner_orders'], when: 'today' },
  { file: 'ui/TodayNeeds.tsx', s: 60, asks: ['owner_offers'], when: 'today' },
  { file: 'ui/MemberMessageParts.tsx', s: 180, asks: ['owner_talk_count'], when: 'today' },
  { file: 'ui/QuestionParts.tsx', s: 180, asks: ['owner_question_count'], when: 'today' },
  { file: 'assistant/useAssistant.ts', s: 300, asks: ['owner_ai_questions', 'owner_ai_wallet'], when: 'today' },
  { file: 'shop/birthdayAuto.ts', s: 300, asks: ['owner_app_members', 'owner_auto_reminders'], when: 'today' },
  { file: 'shop/messageMarks.ts', s: 300, asks: ['desk_message_marks', 'desk_notice_marks'], when: 'today', sometimes: ['desk_mark_message'] }, // a mark that waits to be saved; F687: 12 more an hour, by the direct address
  { file: 'auth/NewPinWaiting.tsx', s: 5, asks: ['staff_new_pin_state'], when: 'other page' },
  { file: 'shop/AppMembers.tsx', s: 60, asks: ['owner_app_members'], when: 'other page' },
  { file: 'shop/ShopScreen.tsx', s: 60, asks: ['owner_products'], when: 'other page' },
  { file: 'shop/MessagesSection.tsx', s: 120, asks: ['owner_app_members', 'owner_messages'], when: 'other page' },
  { file: 'shop/OffersSection.tsx', s: 120, asks: ['owner_offers'], when: 'other page' },

  { file: 'gympage/pagesOpen.ts', s: 900, asks: ['/api/switches'], when: 'today', gap: ['gympage/pagesOpen.ts', 'CHECK_GAP_MS'] },
  { file: 'logic/panelUpdate.ts', s: 900, asks: [], when: 'today', gap: ['logic/panelUpdate.ts', 'CHECK_GAP_MS'], unseen: { asks: ['/'], words: "askSite('/'," } },
  { file: 'ui/WhatsNew.tsx', s: 900, asks: ['/api/hq-news'], when: 'today' },
  { file: 'ui/useHelpReplies.ts', s: 900, asks: ['/api/help/mine'], when: 'today', sometimes: ['/api/help/replies'] }, // R-1320: our replies, for the bell; R-1323: the second only when the first gets no good answer
  { file: 'ui/PlanRequestsCard.tsx', s: 300, asks: ['/api/pay/renews'], when: 'pays' },
  { file: 'pay/paidOnlineJob.tsx', s: 300, asks: ['/api/pay/paid'], when: 'pays', sometimes: ['/api/pay/check', '/api/pay/claim', '/api/pay/recorded'] }, // a payment without a receipt
  { file: 'ui/JoinedOnlineCard.tsx', s: 120, asks: ['/api/pay/joins'], when: 'pays' }, // with somebody who joined online
  { file: 'ui/screens/Enquiries.tsx', s: 120, asks: ['/api/pay/joins'], when: 'other page' }, // R-1360: the same, on Enquiries
  { file: 'pay/paidOnlineJob.tsx', s: 60, asks: ['/api/pay/settle'], when: 'short' }, // while an open request waits to be closed
  { file: 'pay/paidOnlineJob.tsx', s: 60, asks: ['/api/pay/desk'], when: 'short' }, // the same, and the payment state is not known
  { file: 'pay/CollectOnline.tsx', s: 4, asks: ['/api/pay/check'], when: 'short', sometimes: ['/api/pay/claim', '/api/pay/recorded'] }, // a payment link on the screen
  { file: 'ui/screens/Feedback.tsx', s: 5, asks: ['/api/help/replies'], when: 'short' }, // while an answer is made
  { file: 'move/MoveBanner.tsx', s: 5, asks: ['/api/moved'], when: 'short' }, // only on the old address
];

/** Timers that ask no server: file, seconds (null: the caller decides), reason. */
const QUIET: [file: string, s: number | null, why: string][] = [
  ['store.tsx', 60, 'is it still the same day?'],
  ['assistant/voice.ts', 0.066, 'the sound meter'],
  ['assistant/ui/VoiceSheet.tsx', 0.25, 'the seconds of a recording'],
  ['auth/WhatsAppVerify.tsx', 1, 'the clock of the code'],
  ['logic/renewLooks.ts', null, 'the helper itself; its users are in the list'],
  ['shop/ShopProvider.tsx', null, 'usePoll itself; its users are in the list'],
  ['shop/ShopProvider.tsx', 30, 'the clock of the orders'],
  ['ui/RefreshButton.tsx', 5, 'the words "2 minutes ago"'],
  ['ui/screens/EntryMachines.tsx', null, 'the clock of "last seen"'],
  ['ui/screens/Trainers.tsx', 60, 'the clock of the day plan'],
];

const line = (file: string, s: number | null, asks: string[]) => `${file} | ${s === null ? 'caller' : `${s} s`} | ${[...asks].sort().join(', ') || 'nothing'}`;
const inCode = (t: Timer[]) => t.map((x) => line(x.file, x.everyMs === null ? null : x.everyMs / 1000, x.asks)).sort();
const inList = [...LIST.map((l) => line(l.file, l.s, [...l.asks, ...(l.sometimes ?? [])])), ...QUIET.map(([f, s]) => line(f, s, []))].sort();

const isOurs = (q: string) => !LOOKS.has(q);
const always = (l: Look) => [...l.asks, ...(l.unseen?.asks ?? [])];
const perHour = (when: Look['when'][]) =>
  LIST.filter((l) => when.includes(l.when)).reduce((n, l) => {
    const seconds = l.gap ? Math.max(l.s, constantOf(CRM, l.gap[0], l.gap[1]) / 1000) : l.s;
    return n + (always(l).filter(isOurs).length * 3600) / seconds;
  }, 0);

describe('R-1264: every repeated question of an open panel is counted', () => {
  let timers: Timer[] = [];
  beforeAll(() => {
    timers = timersOf(CRM);
  }, SLOW);

  it('the timers in the code, their seconds and their questions are exactly the ones of the list', () => {
    expect(inCode(timers), 'a timer is new, faster or asks more: see the head of this test').toEqual(inList);
  });

  it('what the reader of the code cannot follow is still there', () => {
    for (const l of LIST) if (l.unseen) expect(readFileSync(join(CRM, l.file), 'utf8'), l.file).toContain(l.unseen.words);
  });

  it('each repeated question to the gym server goes the direct way, and LOOKS holds no name that nothing repeats', () => {
    const asked = new Set(LIST.flatMap((l) => [...always(l), ...(l.sometimes ?? [])]).filter((q) => !q.startsWith('/')));
    asked.delete('desk_mark_message'); // a save
    expect([...asked].sort()).toEqual([...LOOKS].sort());
  });

  it('our server gets at most 10 requests an hour from Today, and at most 65 in a gym with online payments', () => {
    expect(perHour(['today'])).toBe(10);
    expect(perHour(['today', 'pays'])).toBeLessThanOrEqual(65);
  });

  it('the two chains of setTimeout: a sign-in with WhatsApp, and the test alert', () => {
    expect(constantOf(CRM, 'auth/WhatsAppVerify.tsx', 'POLL_MS')).toBe(2_500);
    expect(testPollMs('waiting', 0)).toBe(5_000);
  });

  it('it sees a faster timer, a new question and a new timer', () => {
    const diff = (change: (file: string, text: string) => string) => inCode(timersOf(CRM, change)).filter((x) => !inList.includes(x));
    const swap = (file: string, a: string, b: string) => (f: string, text: string) => {
      if (f !== file) return text;
      expect(text, `${file}: ${a}`).toContain(a);
      return text.replace(a, b);
    };
    expect(diff((_f, text) => text)).toEqual([]);
    expect(diff(swap('store.tsx', 'const REFRESH_MS = 15_000;', 'const REFRESH_MS = 1_000;'))).toEqual(['store.tsx | 1 s | nothing']);
    expect(diff(swap('ui/MemberMessageParts.tsx', 'await api.getTalkCount(key);', 'await api.getTalkCount(key); await api.getTalkList(key);'))[0]).toContain('owner_talk_list');
    expect(diff(swap('ui/screens/Trainers.tsx', '60_000);', "60_000); window.setInterval(() => void fetch('/api/new'), 9_000);"))).toEqual(['ui/screens/Trainers.tsx | 9 s | /api/new']);
  }, SLOW);
});
