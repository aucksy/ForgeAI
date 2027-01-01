// R-148: "What's new" in the admin app (logic/whatsNew.ts, ui/WhatsNew.tsx).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { canOpen } from '../../src/crm/auth/permissions';
import {
  ADMIN_NEWS,
  ADMIN_NEWS_PENDING,
  SEEN_KEY,
  SHOWN_UPDATES,
  currentNews,
  markNewsSeen,
  newsDay,
  newsToShow,
  readNews,
  type AdminNewsEntry,
  type NewsStore,
} from '../../src/crm/logic/whatsNew';
import { newsGo } from '../../src/crm/ui/WhatsNew';

function store(seed: Record<string, string> = {}): NewsStore & { map: Map<string, string> } {
  const map = new Map(Object.entries(seed));
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

const LOG: AdminNewsEntry[] = [
  { id: '2026-11-05', lines: [{ text: 'C' }] },
  { id: '2026-11-01', lines: [] },
  { id: '2026-10-30', lines: [{ text: 'B' }] },
  { id: '2026-10-20', lines: [{ text: 'A' }] },
  { id: '2026-10-10', lines: [{ text: 'Z' }] },
];

/** The update of one day, wherever it stands in the list (a new deploy on top moves the older ones down). */
const newsOf = (id: string) => {
  const entry = ADMIN_NEWS.find((e) => e.id === id);
  if (!entry) throw new Error(`no update of ${id} in ADMIN_NEWS`);
  return entry;
};

describe('the list itself', () => {
  it('is newest first, one entry per deploy, real days, every line short and in plain words', () => {
    const ids = ADMIN_NEWS.map((e) => e.id);
    expect([...ids].sort().reverse()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of ADMIN_NEWS) {
      expect(e.id).toMatch(/^\d{4}-\d{2}-\d{2}[b-z]?$/); // a letter: a later deploy of the same day
      expect(newsDay(e.id)).not.toBe(e.id);
      for (const l of e.lines) {
        expect(l.text.length).toBeLessThanOrEqual(220);
        // Member words (R-98): none of the inside words.
        expect(l.text).not.toMatch(/\b(volume|PR|session|sync|FCM|D1|Supabase|RPC)\b/);
        // A route may have a hyphen (R-459: /member-messages).
        if (l.go) expect(l.go.path).toMatch(/^\/[a-z/-]+$/);
      }
    }
  });

  it('every button opens a page the app has, and the owner may open all of them', () => {
    for (const e of ADMIN_NEWS) for (const l of e.lines) if (l.go) expect(canOpen('owner', l.go.path)).toBe(true);
  });

  // R-480: the lines waiting for a deploy follow the same rules, so they can move to ADMIN_NEWS as they are.
  it('the waiting lines are ready to move: short, plain, real pages; the AI Assistant says what credits cost', () => {
    for (const e of ADMIN_NEWS_PENDING) {
      expect(e.id).toMatch(/^pending-[a-z-]+$/);
      for (const l of e.lines) {
        expect(l.text.length).toBeLessThanOrEqual(220);
        expect(l.text).not.toMatch(/\b(volume|PR|session|sync|FCM|D1|Supabase|RPC)\b/);
        if (l.go) expect(canOpen('owner', l.go.path)).toBe(true);
      }
    }
    // R-480: the AI Assistant went live on 13 Nov 2026, so its lines now sit in ADMIN_NEWS.
    const ai = ADMIN_NEWS.find((e) => e.id === '2026-11-13')!.lines.map((l) => l.text).join(' ');
    for (const fact of ['question is free', '1 AI credit', 'uses 3', '20 AI credits, once', '50 on Starter, 100 on Pro', 'Monthly plans get none']) expect(ai).toContain(fact);
  });

  it('R-1180: the "Needs you" line and the join alert are out since 0175 is live, in the words of the plan', () => {
    const lines = ADMIN_NEWS.find((e) => e.id === '2026-12-24')!.lines;
    const tap = lines.find((l) => l.text.startsWith('On Today'));
    const joined = lines.find((l) => l.text.startsWith('When someone joins'));
    for (const fact of ['On Today', '"Needs you"', "opens that person's request", 'shows their list']) expect(tap!.text, fact).toContain(fact);
    for (const fact of ['joins your gym in the MettleUp app', 'within about 2 minutes', 'on your member list']) expect(joined!.text, fact).toContain(fact);
    expect(ADMIN_NEWS_PENDING.flatMap((e) => e.lines).some((l) => l.text === tap!.text || l.text === joined!.text)).toBe(false);
  });

  it('R-1189: the form of a request and the tap on an alert are in the deploy of 24 Dec, in the words of the plan', () => {
    const lines = ADMIN_NEWS.find((e) => e.id === '2026-12-24b')!.lines;
    for (const text of [
      'When you open a request to join, the form now starts at the step that needs you.',
      'A tap on an alert about a request now opens that request, also when the admin app was open for days.',
    ]) expect(lines).toContainEqual({ text });
  });

  it('R-1189: the evening deploy says "Next request" and "one alert, not two", in the words of the plan', () => {
    const lines = newsOf('2026-12-24c').lines;
    for (const text of [
      'After you save a new member, a button opens the next request to join of the day.',
      'When a person joins in the app and also asks you to add them, you now get one alert, not two: the alert for their request.',
    ]) expect(lines).toContainEqual({ text });
  });

  // R-555 (the safe panel deploy): what reaches owners and is ON in it, said once each; nothing about what stays off.
  it('the 14 Nov entry names what this deploy switches on, and never join payments or gym web pages (both off)', () => {
    const entry = ADMIN_NEWS.find((e) => e.id === '2026-11-14')!;
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of [
      'Your gym’s join link',
      'Joined online',
      'Make member',
      'Razorpay and Cashfree',
      'Invited again by',
      'Updated 30 s ago',
      'Refresh',
      'Trainer or Other',
      'six ready-made plans, veg and non-veg',
      'grow as you type',
      'line charts',
      '12 months',
      'only you and the front desk',
      'your reply reaches their phone at once',
      'Set your gym timings',
      '10 answers use 1 credit',
    ]) expect(all, fact).toContain(fact);
    // Held or off in this deploy (JOIN_PAY, GYM_PAGES): not a word about them.
    expect(all).not.toMatch(/pay online when|paid online|Approve|web page|join\.mettleup|Take payments/i);
    // Fewer, clearer lines (member-words): one entry stays readable on a phone.
    expect(entry.lines.length).toBeLessThanOrEqual(24);
    expect(entry.lines[0].text).toContain('logo');
    // Complete sentences: each line starts with a capital (or a quoted page name) and ends with a full stop.
    for (const l of entry.lines) {
      expect(l.text, l.text).toMatch(/^["A-Z]/);
      expect(l.text, l.text).toMatch(/\.$/);
    }
  });
});

describe('the 15 Nov 2026 deploy (R-589)', () => {
  it('names what went live and nothing that is still off or waiting for the gym server', () => {
    const entry = ADMIN_NEWS.find((e) => e.id === '2026-11-15')!;
    // Newer on top: 6 Dec, 5 Dec, 4 Dec, 25 Nov, 17 Nov, 16 Nov; this one is seventh.
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of ['10-digit number', 'Share app link', 'day first', 'Let people join your gym online', 'Branding', 'Saved ✓', 'round button', 'Send a test alert']) {
      expect(all, fact).toContain(fact);
    }
    expect(all).not.toMatch(/web page|join\.mettleup|Plus/i);
    for (const l of entry.lines) {
      expect(l.text, l.text).toMatch(/^["A-Z]/);
      expect(l.text, l.text).toMatch(/\.$/);
    }
  });
});

// R-600 (16 Nov 2026): the panel deploy publishes R-593's Today lines. R-586's message recipient ("To: ...") waits for
// member app 0.79.0 in production.
describe('the 16 Nov 2026 deploy (R-600)', () => {
  it('comes right after the 17 Nov bell update: the Today lines moved out of pending; the recipient lines wait, with the real words', () => {
    const entry = ADMIN_NEWS.find((e) => e.id === '2026-11-16')!;
    expect(entry.lines[0].text).toContain('Today now shows only what still needs you');
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of ['See who', 'small phones']) expect(all, fact).toContain(fact);
    // Still off (GYM_PAGES, the Plus lock) or not on Play yet (the recipient picker, 0.79.0): not a word here.
    expect(all).not.toMatch(/web page|join\.mettleup|Plus|lock|Gym admin|To: /i);
    // R-604: the bell's to-do list waits for 0098 and the deploy after it.
    // R-657 / R-658: their two lines wait for the next deploy (0106 goes live first).
    // 4 Dec 2026: R-779, R-658 and R-775 went out with that day's deploy; R-782's Play gym code waits for 0.81.0 on Play.
    expect(ADMIN_NEWS_PENDING.map((e) => e.id)).toEqual([
      // R-1402: Feed; goes out with the deploy of its last live step.
      'pending-gym-feed-members',
      // R-1424, R-1208: waits for app 0.89.0 on Google Play (HQ: "Start the offer") and the panel deploy after it.
      'pending-checkin-by-location',
      // R-1360: waits for JOIN_PAY.
      'pending-paid-or-not-known',
      // F444 (iphone-gym-alerts): owners' replies and offers reach iPhones; waits for the HQ deploy and the iPhone release.
      'pending-iphone-gym-alerts',
      // R-999: the web page shows every plan up to 100; waits for 0154 and the deploy that ships it.
      'pending-plan-lists',
      // R-1212: the Hindi help videos went out of this list with their links (panel of 26 Dec 2026).
      // R-1193: an iPhone gets the app from the gym's link; waits only for its own panel deploy.
      'pending-iphone-link',
      // R-950's phone step went out with the 10 Dec 2026 deploy.
      'pending-new-member-messages',
      'pending-number-is-not-identity',
      'pending-gym-web-pages',
      'pending-plus-lock',
      'pending-play-link-gym-code',
      // R-911: the simpler gym link page waits for the deploy that ships it.
      'pending-simpler-link-page',
      // R-1244 and R-1321 went out of this list with the panel of 26 Dec 2026.
      // R-916 went out with its own deploy on 5 Dec 2026 (in that day's entry).
    ]);
    // The waiting recipient lines use the words the member app (shop/gymMessages.ts TO_WORDS) and the panel
    // (memberMessages.ts) show.
    // 25 Nov 2026: 0.79.0 reached production, so they went out with that day's deploy.
    const waiting = ADMIN_NEWS.find((e) => e.id === '2026-11-25')!.lines.map((l) => l.text).join(' ');
    for (const fact of ['“Gym owner”', '“Gym admin”', 'a trainer by name', 'you and the front desk', '“Member messages”', '“To: Gym owner”']) {
      expect(waiting, fact).toContain(fact);
    }
    // No new dots: e2e/newdots-uat.spec.mjs pins which features light.
    expect(entry.lines.some((l) => l.feature)).toBe(false);
    for (const l of entry.lines) {
      expect(l.text, l.text).toMatch(/^["“A-Z]/);
      expect(l.text, l.text).toMatch(/\.$/);
    }
  });
});

describe('which updates the card shows', () => {
  it('nothing for a browser that never saw an update (remembered, not announced)', () => {
    expect(newsToShow(null, LOG)).toEqual([]);
    const s = store();
    expect(readNews(s, LOG)).toEqual([]);
    expect(s.map.get(SEEN_KEY)).toBe('2026-11-05');
    expect(readNews(s, LOG)).toEqual([]);
  });

  it('the updates newer than the one last seen, empty ones skipped, at most 3', () => {
    expect(newsToShow('2026-10-20', LOG).map((e) => e.id)).toEqual(['2026-11-05', '2026-10-30']);
    expect(newsToShow('2026-11-05', LOG)).toEqual([]);
    expect(newsToShow('2026-01-01', LOG).length).toBe(SHOWN_UPDATES);
  });

  it('R-1393: the notifications count every update since the last look, not only 3', () => {
    const many = ['2026-11-09', '2026-11-08', '2026-11-07', '2026-11-06', '2026-11-05'].map((id) => ({ id, lines: [{ text: id }] }));
    expect(readNews(store({ [SEEN_KEY]: '2026-11-04' }), many).length).toBe(5);
  });

  it('"Got it" hides it until the next update', () => {
    const s = store({ [SEEN_KEY]: '2026-10-20' });
    expect(readNews(s, LOG).length).toBe(2);
    markNewsSeen(s, LOG);
    expect(readNews(s, LOG)).toEqual([]);
    const next = [{ id: '2026-12-01', lines: [{ text: 'D' }] }, ...LOG];
    expect(readNews(s, next).map((e) => e.id)).toEqual(['2026-12-01']);
  });

  it('never throws when storage is blocked', () => {
    const broken: NewsStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readNews(broken, LOG)).toEqual([]);
    expect(() => markNewsSeen(broken, LOG)).not.toThrow();
    expect(readNews(null, LOG)).toEqual([]);
  });

  it('the page is the newest update in the list', () => {
    expect(currentNews(LOG)).toBe('2026-11-05');
    expect(currentNews([])).toBeNull();
    expect(currentNews()).toBe(ADMIN_NEWS[0].id);
  });
});

describe('words and buttons', () => {
  it('shows the day in words', () => {
    expect(newsDay('2026-10-28')).toBe('28 Oct 2026');
    expect(newsDay('2026-01-05')).toBe('5 Jan 2026');
  });

  it('the front desk gets no button to a page it cannot open', () => {
    const line = { text: 'x', go: { label: 'Open Messages & offers', path: '/messages' } };
    expect(newsGo(line, 'owner')).toEqual(line.go);
    expect(newsGo(line, 'staff')).toBeNull();
    expect(newsGo({ text: 'no button' }, 'owner')).toBeNull();
  });
});

it('the updates stand newest first, one per deploy', () => {
  const ids = ADMIN_NEWS.map((e) => e.id);
  expect(ids).toEqual([...new Set(ids)].sort().reverse());
});

describe('R-1402: owners hear that members can share their workouts', () => {
  it('names Feed, the ranking, and the new places of the challenge and the shop, on one list only', () => {
    const entry = [...ADMIN_NEWS_PENDING, ...ADMIN_NEWS].filter((e) => e.lines.some((l) => l.text.startsWith('Members can now share their workouts with each other.')));
    expect(entry).toHaveLength(1);
    const all = entry[0].lines.map((l) => l.text).join(' ');
    for (const fact of ['under Gym, then Feed', 'the ranking with names', 'your monthly challenge is now under Gym, then My gym.', 'Shop is the second tab.']) expect(all, fact).toContain(fact);
  });
});

describe('F444: owners hear beforehand that Apple will carry their messages', () => {
  it('stands in the update of 28 December, with the same date as the data agreement, the privacy notice, the terms sheet and the help pages', () => {
    const entry = newsOf('2026-12-28');
    const line = entry.lines[17].text;
    const date = /after (\d{1,2} [A-Z][a-z]+ \d{4})/i.exec(line)![1];
    for (const fact of ['Apple will carry', 'data agreement', 'do not need to do anything']) expect(line, fact).toContain(fact);
    for (const p of ['docs/legal/data-agreement.body.html', 'docs/legal/privacy.body.html', 'deploy/panel/helpArticles.js', 'apps/mobile/src/shop/termsReask.ts']) {
      expect(readFileSync(resolve(__dirname, '../../../..', p), 'utf8').toLowerCase(), p).toContain(`after ${date}`.toLowerCase());
    }
    // The agreement's own "Last updated" line says that Apple came in; its Version stays (no new "I agree", design R13).
    const agreement = readFileSync(resolve(__dirname, '../../../..', 'docs/legal/data-agreement.body.html'), 'utf8');
    expect(agreement).toMatch(/Last updated: \d{1,2} [A-Z][a-z]{2} 20\d\d\. What changed: .*section 3 now also names Apple/);
    // At least 7 days between the news and the date.
    expect(Date.parse(`${date} UTC`) - Date.parse(entry.id)).toBeGreaterThanOrEqual(7 * 86_400_000);
  });
});

describe('the deploy of 1 Jan 2027 (F673: free days in a challenge; R-1402: the page Gym feed)', () => {
  it('stands on top: six lines about challenges, then the new page, which promises the feed only with the next app version', () => {
    const entry = ADMIN_NEWS[0];
    expect(entry.id).toBe('2027-01-01');
    expect(entry.lines).toHaveLength(7);
    for (const [i, fact] of ['0 to 365 free days', 'Replace this challenge', 'final at 12 noon', 'joins again on a new phone', 'names and results only', 'got days by hand already', 'New page: Gym feed'].entries()) expect(entry.lines[i].text, fact).toContain(fact);
    expect(entry.lines[0].go?.path).toBe('/challenges');
    expect(entry.lines[6].go?.path).toBe('/feed');
    expect(entry.lines[6].text).toContain('opens for members with the next app version');
    const waits = new Set(ADMIN_NEWS_PENDING.flatMap((e) => e.lines.map((l) => l.text)));
    expect(entry.lines.filter((l) => waits.has(l.text))).toEqual([]);
  });
});

describe('the deploy of 31 Dec 2026 (R-1415: the calm Today page and the daily alert)', () => {
  it('the page first, then the alert, the setting and the list', () => {
    const entry = newsOf('2026-12-31');
    expect(entry.lines).toHaveLength(7);
    expect(entry.lines.map((l) => l.text).join(' '), 'R-1424: this panel can be live before app 0.89.0 is public').not.toMatch(/location/i);
    for (const [i, fact] of ['Today is shorter now', 'has the list “Stopped coming”', 'Every part of Today is still there', 'an alert when members stop coming', 'You choose how often', '“Just added”', '1 to 30 extra days'].entries()) expect(entry.lines[i].text, fact).toContain(fact);
    expect(entry.lines[3].go?.path).toBe('/attendance/risk');
    expect(entry.lines[4].go?.path).toBe('/settings');
    const waits = new Set(ADMIN_NEWS_PENDING.flatMap((e) => e.lines.map((l) => l.text)));
    expect(entry.lines.filter((l) => waits.has(l.text))).toEqual([]);
  });
});

describe('the deploy of 30 Dec 2026 (R-1390 to R-1396: small true numbers)', () => {
  it('says each change once, and nothing of the online payments', () => {
    const entry = newsOf('2026-12-30');
    expect(entry.lines).toHaveLength(8);
    for (const [i, fact] of ['Mark as not collected', 'written off', 'last 45 days', 'work on your words', 'the same reminder', '+ New batch', 'after 6 seconds', 'one closed line'].entries()) expect(entry.lines[i].text, fact).toContain(fact);
    expect(entry.lines[0].go?.path).toBe('/shop');
    expect(entry.lines.map((l) => l.text).join(' ')).not.toMatch(/paid online|pay online/i);
    const waits = new Set(ADMIN_NEWS_PENDING.flatMap((e) => e.lines.map((l) => l.text)));
    expect(entry.lines.filter((l) => waits.has(l.text))).toEqual([]);
  });
});

describe('the first deploy after 27 Dec 2026 (R-1329: back late from WhatsApp)', () => {
  it('has its line first, and never says "check" for WhatsApp', () => {
    const entry = newsOf('2026-12-28');
    expect(entry.id).toBe('2026-12-28');
    expect(entry.lines).toHaveLength(18);
    expect(entry.lines[0].text).toContain('verify your number with WhatsApp and come back a few minutes late');
    expect(entry.lines[0].text).not.toMatch(/check/i);
    // R-1373.
    expect(entry.lines[1].text).toContain('from another number, WhatsApp now answers');
  });

  it('then the lines that the deploy of 25 Dec forgot (R-1253, R-1251, R-1250), with their buttons', () => {
    const all = newsOf('2026-12-28').lines;
    const lines = [...all.slice(10, 13), all[14]];
    for (const [i, fact] of ['a WhatsApp button for members without the app', 'first 2 personal messages a day', 'Every challenge winner', 'exactly which looks at your records'].entries()) expect(lines[i].text, fact).toContain(fact);
    expect(lines.map((l) => l.go?.path ?? null)).toEqual(['/messages', null, null, '/feedback']);
  });

  it('and the lines of R-1363 to R-1369 and R-1380: nothing of online payments, and no word of it still waits', () => {
    const entry = newsOf('2026-12-28');
    const lines = [...entry.lines.slice(2, 10), entry.lines[13]];
    for (const [i, fact] of ['each open order', 'Joined online', 'free days by hand', 'taken without internet', 'closed for 3 days', 'can now count visits', 'Undo this import', 'the same name', 'the list now also shows'].entries()) expect(lines[i].text, fact).toContain(fact);
    expect(entry.lines.map((l) => l.text).join(' ')).not.toMatch(/paid online|pay online/i);
    const waits = new Set(ADMIN_NEWS_PENDING.flatMap((e) => e.lines.map((l) => l.text)));
    expect(entry.lines.filter((l) => waits.has(l.text))).toEqual([]);
  });
});

describe('R-1157: the update of 28 December tells what "Kg lifted" counts from app version 0.88.0', () => {
  it('both lines name old and new versions, and no word of it still waits', () => {
    const lines = newsOf('2026-12-28').lines.slice(15, 17);
    expect(lines[0].text).toContain('From app version 0.88.0, "Kg lifted" counts only the added weight');
    expect(lines[0].go?.path).toBe('/challenges');
    expect(lines[1].text).toContain('Older app versions still count body weight');
    expect(ADMIN_NEWS_PENDING.map((e) => e.id)).not.toContain('pending-leaderboard-kg');
  });
});

describe('the deploy of 2026-12-27 (jobs that leave Today, the dues of an import, the price of each branch)', () => {
  it('has 13 lines, says nothing of check-in by location, and no word of it still waits', () => {
    const entry = newsOf('2026-12-27');
    expect(entry.id).toBe('2026-12-27');
    expect(entry.lines).toHaveLength(13);
    for (const [i, fact] of ['“Call later” and “Decline”', '"Change buttons" on Today', '“Needs you” on Today', '“Numbers to confirm”', '“Messages to send”', 'how much they owe', 'does not say who has paid', '"Collected" now counts only', 'the right price for each branch', 'A new branch is free', 'asks before it closes the form', 'alerts now start again', 'small round button'].entries()) expect(entry.lines[i].text, fact).toContain(fact);
    expect(entry.lines.map((l) => l.text).join(' ')).not.toMatch(/location/i);
    const waits = new Set(ADMIN_NEWS_PENDING.flatMap((e) => e.lines.map((l) => l.text)));
    expect(entry.lines.filter((l) => waits.has(l.text))).toEqual([]);
  });
});

describe('the deploy of 26 Dec 2026 (the Hindi videos, the message after a booking, a cancel with no internet, a member under 18, the workout code, fewer pop-ups, the receipt link, our reply on the bell)', () => {
  it('stands under the update of 27 December with one line for each change, and no word of it still waits', () => {
    const entry = newsOf('2026-12-26');
    expect(entry.id).toBe('2026-12-26');
    expect(entry.lines).toHaveLength(14);
    for (const [i, fact] of ['short Hindi videos for new members', 'book or cancel a personal-training class', 'cancel a receipt and the internet stops', 'for a birth date under 18', 'The button “Check workout code” is no longer', 'within 30 minutes, members now get one pop-up', 'put a shop order back', 'Workout report:', 'sheet with enquiries', 'the form now says which one', 'a short message with a private link', 'also pay by UPI from the receipt link', 'The terms and the data agreement for gyms are new', 'a dot on the bell now tells you'].entries()) expect(entry.lines[i].text, fact).toContain(fact);
    expect(entry.lines[0].go).toEqual({ label: 'Open Help and feedback', path: '/feedback' });
    const waits = new Set(ADMIN_NEWS_PENDING.flatMap((e) => e.lines.map((l) => l.text)));
    expect(entry.lines.filter((l) => waits.has(l.text))).toEqual([]);
  });
});

describe('the evening deploy of 25 Dec 2026', () => {
  it('stands next with 10 lines, tells to load the page again once, and no word of it still waits', () => {
    const entry = newsOf('2026-12-25');
    expect(entry.id).toBe('2026-12-25');
    expect(entry.lines).toHaveLength(10);
    expect(entry.lines[2].text).toContain('load the page again once on each computer');
    const waits = new Set(ADMIN_NEWS_PENDING.flatMap((e) => e.lines.map((l) => l.text)));
    expect(entry.lines.filter((l) => waits.has(l.text))).toEqual([]);
  });
});

describe('the evening deploy of 24 Dec 2026 (one alert, the next request, a call when you cannot sign in)', () => {
  it('stands under the safer new PIN, one line for each change, and no word of it still waits', () => {
    // By id, not by place: newer deploys stand on top.
    const ids = ADMIN_NEWS.map((e) => e.id);
    expect(ids.indexOf('2026-12-24c')).toBe(ids.indexOf('2026-12-24d') + 1);
    expect(newsOf('2026-12-24d').lines.map((l) => l.text)).toEqual(['Safer new PIN: if someone asks for a new PIN on a new phone, you see it at once and can stop it.']);
    const entry = newsOf('2026-12-24c');
    expect(entry.id).toBe('2026-12-24c');
    expect(entry.lines).toHaveLength(4);
    for (const [i, fact] of ['opens the next request to join', 'one alert, not two', 'ask us to call you', 'Aadhaar numbers in Hindi digits'].entries()) expect(entry.lines[i].text, fact).toContain(fact);
    const waits = new Set(ADMIN_NEWS_PENDING.flatMap((e) => e.lines.map((l) => l.text)));
    expect(entry.lines.filter((l) => waits.has(l.text))).toEqual([]);
  });
});

describe('the second deploy of 24 Dec 2026 (the desk, money and alerts of the night)', () => {
  it('says each change once, and no word of it still waits', () => {
    const entry = newsOf('2026-12-24b');
    expect(entry.id).toBe('2026-12-24b');
    expect(newsDay(entry.id)).toBe('24 Dec 2026');
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of [
      'renewal request from the app now closes by itself', 'asks you before it adds anything a second time', 'taken without internet could not be saved',
      '"Fees due" no longer counts a plan that has not started', '"Booked, not started"', '“View receipt”', '“Invite & QR poster”', 'tap the X on that line',
      'MettleUp confirms the payment', 'opens your records in an emergency',
    ]) expect(all, fact).toContain(fact);
    const waits = new Set(ADMIN_NEWS_PENDING.flatMap((e) => e.lines.map((l) => l.text)));
    expect(entry.lines.filter((l) => waits.has(l.text))).toEqual([]);
    // Not proven on a real iPhone yet, so it is not said.
    expect(all).not.toMatch(/iPhone|TestFlight/);
  });

  it('a browser that saw the update of that morning shows this one too', () => {
    expect(newsToShow('2026-12-24').map((e) => e.id)).toEqual(['2027-01-01', '2026-12-31', '2026-12-30']);
    expect(newsToShow('2026-12-24b').map((e) => e.id)).toEqual(['2027-01-01', '2026-12-31', '2026-12-30']);
  });
});

describe('the 24 Dec 2026 deploy (R-1220, F480: the gym QR works on every phone)', () => {
  it('the poster line first, with a button to Invite members', () => {
    const entry = newsOf('2026-12-24');
    expect(entry.id).toBe('2026-12-24');
    expect(entry.lines).toHaveLength(3);
    for (const fact of ['Invite members', 'QR poster', 'Google Play', 'Android phones', 'computer pages']) expect(entry.lines[0].text, fact).toContain(fact);
    expect(entry.lines[0].go).toEqual({ label: 'Open Invite members', path: '/settings/invite' });
  });
});

describe('the 23 Dec 2026 deploys (R-1082 the desk ask, R-1103 Add member; R-1125 the receipt)', () => {
  it('members can ask from the app, and Add member shows the price once a plan is picked', () => {
    const entry = newsOf('2026-12-23');
    expect(entry.id).toBe('2026-12-23');
    expect(entry.lines).toHaveLength(5);
    for (const fact of ['not on your list', 'ask you from the app', '“Today”']) expect(entry.lines[0].text, fact).toContain(fact);
    for (const fact of ['Add member', 'once you pick a plan', 'name step']) expect(entry.lines[1].text, fact).toContain(fact);
  });

  it('R-1125: then the receipt with two cards, the card number box, and the plan in the WhatsApp receipt', () => {
    const [, , page, box, wa] = newsOf('2026-12-23').lines;
    for (const fact of ['two cards', 'still due', 'the membership and its dates', '"Branding"']) expect(page.text, fact).toContain(fact);
    for (const fact of ['"Collect payment"', 'cash has no box', 'last 4 digits']) expect(box.text, fact).toContain(fact);
    for (const fact of ['WhatsApp receipt', 'plan', 'still due']) expect(wa.text, fact).toContain(fact);
  });
});

describe('the 22 Dec 2026 deploys (R-1123, help questions per person; R-1124, "See request")', () => {
  it('each person sees only their own questions, with a button to the page', () => {
    const entry = newsOf('2026-12-22');
    expect(entry.id).toBe('2026-12-22');
    expect(entry.lines).toHaveLength(3);
    for (const fact of ['shared computer', 'only their own questions', 'signing out clears them']) expect(entry.lines[0].text, fact).toContain(fact);
    expect(entry.lines[0].go).toEqual({ label: 'Open Help and feedback', path: '/feedback' });
  });

  it('R-1124: then "See request" and the "Needs you" list, named as the panel shows them', () => {
    const [, tap, list] = newsOf('2026-12-22').lines;
    for (const fact of ['"See request"', 'bell', 'Today']) expect(tap.text, fact).toContain(fact);
    for (const fact of ['"Needs you"', 'Today', 'join online']) expect(list.text, fact).toContain(fact);
  });
});

describe('the 14 Dec 2026 deploy (R-1007; owner "Okay do it", 13 Dec 2026)', () => {
  it('comes next: the bell in three groups with one button per job, and the one bell number', () => {
    const entry = newsOf('2026-12-14');
    expect(entry.id).toBe('2026-12-14');
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of ['"Do now"', '"Do today"', '"For your info"', 'one button', 'News from MettleUp shows as a dot']) expect(all, fact).toContain(fact);
    for (const l of entry.lines) {
      expect(l.text, l.text).toMatch(/^[A-Z]/);
      expect(l.text, l.text).toMatch(/\.$/);
    }
  });
});

describe('the 12 Dec 2026 deploy (R-861; owner "Do it, I approve the wording")', () => {
  it('comes right after 14 Dec: the birthday line and the data agreement re-ask; nothing about the hidden filter', () => {
    const entry = newsOf('2026-12-12');
    expect(entry.id).toBe('2026-12-12');
    expect(entry.lines[0].text).toBe('Birthday wishes now skip members who already get the automatic wish.');
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of ['data agreement', 'AI company', '"I agree"', 'Your staff are not asked']) expect(all, fact).toContain(fact);
    expect(entry.lines.some((l) => l.feature)).toBe(false);
  });
});

describe('the 10 Dec 2026 deploy (R-950, R-946, R-945; owner "Yes I approve all 4 live changes")', () => {
  it('comes right after 12 Dec: the gym phone step, the Enquiries pay line, saves once, messages kept, paid online; no R-914 line', () => {
    const entry = newsOf('2026-12-10');
    expect(entry.id).toBe('2026-12-10');
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of ['“Add your gym’s phone number”', 'WhatsApp switch', 'next MettleUp app update', 'Enquiries', '“Says they paid by UPI”', 'never saves it twice', '180 days', '45 days']) {
      expect(all, fact).toContain(fact);
    }
    // R-914's What's new line is not approved; R-947 is switched off.
    expect(all).not.toMatch(/duplicate|nearly full|reinstall/i);
    expect(entry.lines.some((l) => l.feature)).toBe(false);
    for (const l of entry.lines) expect(l.text, l.text).toMatch(/^["“A-Z]/);
  });
});

describe('the 6 Dec 2026 deploy (R-921, R-788; owner "Yes, do all three")', () => {
  it('comes right after 10 Dec: the quick-buttons arrows and the Hindi/Hinglish exercise words; nothing switched off', () => {
    const entry = newsOf('2026-12-06');
    expect(entry.id).toBe('2026-12-06');
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of ['“Change buttons”', '“Quick buttons”', '“Done”', 'Workout plans', 'Hinglish', '“kamar”', '“leg day”']) {
      expect(all, fact).toContain(fact);
    }
    // R-795's AI fences show nothing and the member coach stays off; R-917's invite text waits behind INVITE_GYM_FIRST.
    expect(all).not.toMatch(/coach|\bAI\b|verify|link page|Google Play/i);
    expect(entry.lines.some((l) => l.feature)).toBe(false);
    for (const l of entry.lines) {
      expect(l.text, l.text).toMatch(/^["“A-Z]/);
      expect(l.text, l.text).toMatch(/\.$/);
    }
  });
});

describe('the 5 Dec 2026 deploy (R-893, R-894; owner "A")', () => {
  it('comes right after 6 Dec: discount with a reason, pay-by day, the bell card, joining fee once, "1 member"; nothing still waiting', () => {
    const entry = newsOf('2026-12-05');
    expect(entry.id).toBe('2026-12-05');
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of ['“Discount (optional)”', 'reason', '“Pay the rest by”', '“Change pay-by day”', '“Due amount reminders”', 'joining fee', '“1 member”', 'joined in the phone app without confirming their number']) {
      expect(all, fact).toContain(fact);
    }
    // R-915 shows only on the owner's test gym; R-911's link page waits for its own deploy.
    expect(all).not.toMatch(/Remove test member|link page|Google Play|member app/i);
    expect(entry.lines.some((l) => l.feature)).toBe(false);
    for (const l of entry.lines) {
      expect(l.text, l.text).toMatch(/^["“A-Z]/);
      expect(l.text, l.text).toMatch(/\.$/);
    }
  });
});

describe('the 4 Dec 2026 deploy (with the 0.81.0 test build)', () => {
  it('comes right after 5 Dec: the lines that waited for this deploy and the new panel changes; nothing still waiting', () => {
    const entry = newsOf('2026-12-04');
    expect(entry.id).toBe('2026-12-04');
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of [
      '“Only in the app”',
      '“App” column',
      'Dues tab',
      '“History”',
      '“Numbers to confirm”',
      '“Book personal training”',
      '“Quick buttons”',
      'body areas',
      'the app is free',
      '“Checking your number…”',
      'payment link',
      'Claude, an AI from Anthropic',
    ]) expect(all, fact).toContain(fact);
    // Still waiting (0106 and 0120-0123 not live, gym pages and the Plus lock off, the Play gym code needs 0.81.0 on Play).
    expect(all).not.toMatch(/web page|join\.mettleup|Plus|lock|Which gym|Change number|Number not confirmed|7 days before|Google Play/i);
    expect(entry.lines.some((l) => l.feature)).toBe(false);
    for (const l of entry.lines) {
      expect(l.text, l.text).toMatch(/^["“A-Z]/);
      expect(l.text, l.text).toMatch(/\.$/);
    }
  });
});

describe('the 25 Nov 2026 deploy', () => {
  it('comes right after 4 Dec: the store link from "Share app link", and the message recipient lines', () => {
    const entry = newsOf('2026-11-25');
    expect(entry.id).toBe('2026-11-25');
    const all = entry.lines.map((l) => l.text).join(' ');
    for (const fact of ['“Share app link”', 'Google Play', 'phone number', '“To: Gym owner”']) expect(all, fact).toContain(fact);
    expect(all).not.toMatch(/web page|join\.mettleup|Plus|lock/i);
    for (const l of entry.lines) {
      expect(l.text, l.text).toMatch(/^["“A-Z]/);
      expect(l.text, l.text).toMatch(/\.$/);
    }
  });
});
