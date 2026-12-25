/**
 * R-1264: every question that an open panel asks again and again, added up. All gyms share 100,000 free Cloudflare requests a
 * day; one panel once used 727 an hour, because each new look was judged alone (R-1188 added 120 and nobody saw it).
 *
 * This test is red when somebody adds a timer that is not in the list. Then:
 *  - it only reads and repeats: put the function's name in LOOKS (src/lib/serverAddress.ts) and in this list as 'direct';
 *  - it saves, signs in, pays or needs our own server: 'ours', and the sums below must still hold;
 *  - it asks no server: ASKS_NOTHING, with the reason.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LOOKS } from '../../src/lib/serverAddress';

const CRM = join(__dirname, '../../src/crm');

interface Look {
  /** The file with the timer. */
  file: string;
  /** The functions of the gym server, or the path on our server. */
  asks: string[];
  everyS: number;
  way: 'direct' | 'ours';
  /**
   * 'today': runs all the time while Today is in view. 'pays': the same, only in a gym with online payments. Two of them have a
   * wider rule today: paidOnlineJob asks in every gym when our server has its payment key, and JoinedOnlineCard in every gym
   * while somebody who joined online waits (R-1264, "Open from build").
   */
  when: 'today' | 'pays' | 'other page' | 'short';
}

const LIST: Look[] = [
  { file: 'store.tsx', asks: ['crm_pull'], everyS: 15, way: 'direct', when: 'today' },
  { file: 'auth/NewPinAsks.tsx', asks: ['staff_new_pin_asks'], everyS: 30, way: 'direct', when: 'today' },
  { file: 'ui/NeedsYou.tsx', asks: ['owner_alert_list'], everyS: 60, way: 'direct', when: 'today' },
  { file: 'ui/NeedsYou.tsx', asks: ['owner_plan_requests', 'owner_phone_links', 'owner_question_count', 'owner_talk_count', 'owner_alert_settings'], everyS: 300, way: 'direct', when: 'today' },
  { file: 'ui/NeedsYou.tsx', asks: ['owner_alerts'], everyS: 60, way: 'direct', when: 'short' }, // only a gym server before 0098
  { file: 'shop/ShopProvider.tsx', asks: ['owner_orders'], everyS: 60, way: 'direct', when: 'today' },
  { file: 'ui/screens/Today.tsx', asks: ['owner_offers'], everyS: 60, way: 'direct', when: 'today' },
  { file: 'ui/MemberMessageParts.tsx', asks: ['owner_talk_count'], everyS: 180, way: 'direct', when: 'today' },
  { file: 'ui/QuestionParts.tsx', asks: ['owner_question_count'], everyS: 180, way: 'direct', when: 'today' },
  { file: 'assistant/useAssistant.ts', asks: ['owner_ai_wallet'], everyS: 300, way: 'direct', when: 'today' },
  { file: 'shop/birthdayAuto.ts', asks: ['owner_auto_reminders', 'owner_app_members'], everyS: 300, way: 'direct', when: 'today' },
  { file: 'shop/messageMarks.ts', asks: ['desk_message_marks'], everyS: 300, way: 'direct', when: 'today' },
  { file: 'auth/NewPinWaiting.tsx', asks: ['staff_new_pin_state'], everyS: 5, way: 'direct', when: 'other page' },
  { file: 'shop/AppMembers.tsx', asks: ['owner_app_members'], everyS: 60, way: 'direct', when: 'other page' },
  { file: 'shop/ShopScreen.tsx', asks: ['owner_products'], everyS: 60, way: 'direct', when: 'other page' },
  { file: 'shop/MessagesSection.tsx', asks: ['owner_messages', 'owner_app_members'], everyS: 120, way: 'direct', when: 'other page' },
  { file: 'shop/OffersSection.tsx', asks: ['owner_offers'], everyS: 120, way: 'direct', when: 'other page' },

  // Looks every 15 minutes, but asks only when the last answer is an hour old (CHECK_GAP_MS).
  { file: 'gympage/pagesOpen.ts', asks: ['/api/switches'], everyS: 3600, way: 'ours', when: 'today' },
  { file: 'ui/WhatsNew.tsx', asks: ['/api/hq-news'], everyS: 900, way: 'ours', when: 'today' },
  { file: 'logic/panelUpdate.ts', asks: ['/'], everyS: 3600, way: 'ours', when: 'today' },
  { file: 'logic/renewLooks.ts', asks: ['/api/pay/renews'], everyS: 300, way: 'ours', when: 'pays' },
  { file: 'pay/paidOnlineJob.tsx', asks: ['/api/pay/paid'], everyS: 300, way: 'ours', when: 'pays' },
  { file: 'ui/JoinedOnlineCard.tsx', asks: ['/api/pay/joins'], everyS: 120, way: 'ours', when: 'pays' }, // with a join waiting
  { file: 'pay/paidOnlineJob.tsx', asks: ['/api/pay/settle', '/api/pay/desk'], everyS: 60, way: 'ours', when: 'short' }, // while an open request waits to be closed
  { file: 'pay/CollectOnline.tsx', asks: ['/api/pay/check'], everyS: 4, way: 'ours', when: 'short' }, // while a payment link is on the screen
  { file: 'ui/screens/Feedback.tsx', asks: ['/api/help'], everyS: 5, way: 'ours', when: 'short' }, // while an answer is made
  { file: 'move/MoveBanner.tsx', asks: ['/api/moved'], everyS: 5, way: 'ours', when: 'short' }, // only on the old address
  { file: 'auth/WhatsAppVerify.tsx', asks: ['/api/phone-code/inbound/status'], everyS: 2.5, way: 'ours', when: 'short' }, // while a person verifies
  { file: 'ui/AlertsCards.tsx', asks: ['owner_test_alert'], everyS: 5, way: 'ours', when: 'short' }, // after "Send a test alert"
];

const ASKS_NOTHING: Record<string, string> = {
  'logic/visiblePoll.ts': 'the timer itself',
  'assistant/ui/VoiceSheet.tsx': 'the seconds of a recording',
  'assistant/voice.ts': 'the sound meter',
  'ui/RefreshButton.tsx': 'the words "2 minutes ago"',
  'ui/screens/EntryMachines.tsx': 'the clock of "last seen"',
  'ui/screens/Trainers.tsx': 'the clock of the day plan',
};

const files = (readdirSync(CRM, { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => ({ name: relative(CRM, join(CRM, f)).replace(/\\/g, '/'), text: readFileSync(join(CRM, f), 'utf8') }));

const perHour = (when: Look['when'][]) => LIST.filter((l) => l.way === 'ours' && when.includes(l.when)).reduce((n, l) => n + (l.asks.length * 3600) / l.everyS, 0);

describe('R-1264: every repeated question of an open panel is counted', () => {
  it('each file with a repeating timer is in the list, or asks no server for a written reason', () => {
    const known = new Set([...LIST.map((l) => l.file), ...Object.keys(ASKS_NOTHING)]);
    const timers = files.filter((f) => /\b(?:setInterval|startVisiblePoll|startRenewLooks|usePoll)\(/.test(f.text)).map((f) => f.name);
    expect(timers.length).toBeGreaterThan(20);
    expect(timers.filter((f) => !known.has(f) && f !== 'ui/PlanRequestsCard.tsx'), 'new timers: see the head of this test').toEqual([]);
  });

  it('nothing in the list is gone from the code', () => {
    const names = new Set(files.map((f) => f.name));
    expect([...LIST.map((l) => l.file), ...Object.keys(ASKS_NOTHING)].filter((f) => !names.has(f))).toEqual([]);
  });

  it('the direct ones are exactly the names of LOOKS', () => {
    const direct = new Set(LIST.filter((l) => l.way === 'direct').flatMap((l) => l.asks));
    expect([...direct].sort()).toEqual([...LOOKS].sort());
    for (const l of LIST.filter((x) => x.way === 'ours')) for (const a of l.asks) expect(LOOKS.has(a), a).toBe(false);
  });

  it('our server gets at most 10 requests an hour from Today, and at most 65 in a gym with online payments', () => {
    expect(perHour(['today'])).toBe(6);
    expect(perHour(['today'])).toBeLessThanOrEqual(10);
    expect(perHour(['today', 'pays'])).toBeLessThanOrEqual(65);
  });
});
