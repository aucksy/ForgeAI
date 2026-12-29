/**
 * Messages & offers step 1 (22 Oct 2026): the ready messages, their boxes, English · हिन्दी · Both,
 * and the server's letter limits (60 / 300, 0008_gym_messages.sql) with the boxes filled in.
 */
import { describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('../../src/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('../../src/lib/demoLock', () => ({ isDemoLocked: () => false }));
// call() times out with window.setTimeout; this lane runs in Node.
vi.stubGlobal('window', globalThis);

import { startingAudience } from '../../src/crm/logic/audience';
import { sendMessage } from '../../src/crm/shop/api';
import {
  BROADCAST_TEMPLATES,
  FESTIVALS,
  PERSONAL_TEMPLATES,
  TEMPLATE_GROUPS,
  bothTitle,
  composeWords,
  fillWords,
  missingSlots,
  readyTemplateById,
  readyTemplates,
  savingProblem,
  slotWords,
  templateById,
  templatesIn,
  whatsAppWords,
  type BroadcastTemplate,
  type Slot,
} from '../../src/crm/logic/messageTemplates';
import type { Plan } from '../../src/crm/types';
import { dayMonth, formatDayHi, lengthState, lengthWords, letterCount, timeWords, weekdayDayMonth } from '../../src/crm/logic/messageWords';
import { BODY_MAX, MESSAGE_KINDS, TITLE_MAX, draftProblem } from '../../src/crm/shop/messages';

/** The longest realistic thing each box can hold. */
function longest(t: BroadcastTemplate): Record<string, string> {
  const v: Record<string, string> = {};
  for (const s of t.slots) {
    switch (s.kind) {
      case 'day':
      case 'date':
        v[s.key] = '2026-09-30'; // Wednesday, September: the longest names in both languages
        break;
      case 'time':
        v[s.key] = '18:30';
        break;
      case 'choice': {
        // The option with the longest words in either language.
        const best = [...(s.options ?? [])].sort((a, b) => Math.max(letterCount(b.en), letterCount(b.hi)) - Math.max(letterCount(a.en), letterCount(a.hi)))[0]!;
        v[s.key] = best.id;
        break;
      }
      case 'amount':
        v[s.key] = '12500';
        break;
      case 'discount':
        v[s.key] = '1500';
        v[`${s.key}.unit`] = '₹';
        break;
      case 'days':
        v[s.key] = '15';
        break;
      case 'number':
        v[s.key] = '12';
        break;
      case 'plan':
        v[s.key] = 'Half-yearly';
        break;
      case 'text':
        v[s.key] = 'Ladies strength batch'; // 21 letters: a name, a machine, an event
        break;
    }
  }
  return v;
}

describe('the ready messages', () => {
  it('come in the four groups, every one with English and Hindi words', () => {
    expect(TEMPLATE_GROUPS.map((g) => g.label)).toEqual(['Gym news', 'Offers', 'Events', 'Personal']);
    expect(templatesIn('news').map((t) => t.label)).toEqual([
      'Closed for a festival',
      'Closed today',
      'New timings',
      'Festival timings',
      'Machine under repair',
      'New batch',
      'New trainer',
      'A request to everyone',
    ]);
    expect(templatesIn('offers')).toHaveLength(6);
    expect(templatesIn('events')).toHaveLength(2);
    expect(PERSONAL_TEMPLATES.map((t) => t.waKind)).toEqual(['ending', 'ended', 'birthday', 'away']);
    for (const t of BROADCAST_TEMPLATES) {
      for (const w of [t.en.title, t.en.body, t.hi.title, t.hi.body]) expect(w.trim(), t.id).not.toBe('');
      // Every {box} in the words is a box of the template, in both languages.
      const keys = new Set(t.slots.map((s) => s.key));
      for (const w of [t.en.title, t.en.body, t.hi.title, t.hi.body]) {
        for (const m of w.matchAll(/\{(\w+)\}/g)) expect(keys.has(m[1]!), `${t.id}: {${m[1]}}`).toBe(true);
      }
      // The Hindi is Devanagari, not Hinglish.
      expect(t.hi.body, t.id).toMatch(/[ऀ-ॿ]/);
    }
  });

  it('the message "Couple and family" is hidden until a sale can give the discount', () => {
    const offers = readyTemplates('offers', false).map((t) => t.id);
    expect(offers).toHaveLength(5);
    expect(offers).not.toContain('family');
    expect(readyTemplates('offers', true)).toHaveLength(6);
    for (const group of ['news', 'events', 'personal'] as const) expect(readyTemplates(group, false)).toEqual(templatesIn(group));
    expect(readyTemplateById('family', false)).toBeNull();
    expect(readyTemplateById('family', true)?.id).toBe('family');
    for (const id of ['birthday', 'festival-offer']) expect(readyTemplateById(id, false)?.id).toBe(id);
    for (const id of [null, undefined, 'nothing']) expect(readyTemplateById(id, false)).toBeNull();
  });

  it('a planned message is given to the server as finished words with its time, so hiding "Couple and family" changes none', async () => {
    const family = templateById('family') as BroadcastTemplate;
    const words = composeWords(family, { discount: '10', till: '2026-11-30' }, 'en');
    expect(words).toEqual({
      title: 'Couple and family offer',
      body: 'Join together and save: 10% off each for 2 or more family members, any plan. Till 30 Nov.',
    });
    const sendAt = '2026-11-15T03:30:00.000Z';
    rpc.mockResolvedValueOnce({
      data: { id: 'msg-1', kind: 'offer', ...words, createdAt: '2026-11-12T09:00:00+05:30', recipients: 1, seen: 0, withdrawn: false, sendAt, toGroup: false, quiet: false },
      error: null,
    });
    await sendMessage('key', { kind: family.kind, ...words }, { sendAt });
    // Nothing names the ready message: the server keeps the words alone.
    expect(rpc).toHaveBeenLastCalledWith('owner_send_message', { p_key: 'key', p_kind: 'offer', p_title: words.title, p_body: words.body, p_send_at: sendAt });
  });

  it('offers and events are the capped kinds; gym news never is', () => {
    for (const t of templatesIn('offers')) expect((t as BroadcastTemplate).kind).toBe('offer');
    for (const t of templatesIn('events')) expect((t as BroadcastTemplate).kind).toBe('event');
    for (const t of templatesIn('news')) expect(['closed', 'timing', 'announcement']).toContain((t as BroadcastTemplate).kind);
  });

  it('every title fits 60 letters and every message 300, in English, Hindi and Both, filled with long words', () => {
    for (const t of BROADCAST_TEMPLATES) {
      const v = longest(t);
      expect(missingSlots(t, v), t.id).toEqual([]);
      for (const lang of ['en', 'hi', 'both'] as const) {
        const w = composeWords(t, v, lang);
        expect(letterCount(w.title), `${t.id} ${lang} title: ${w.title}`).toBeLessThanOrEqual(TITLE_MAX);
        expect(letterCount(w.body), `${t.id} ${lang} body: ${w.body}`).toBeLessThanOrEqual(BODY_MAX);
        expect(draftProblem({ kind: t.kind, ...w }), `${t.id} ${lang}`).toBeNull();
      }
    }
  });
});

describe('filling the boxes', () => {
  const closed = templateById('closed-festival') as BroadcastTemplate;
  const filled = { closedOn: '2026-11-08', festival: 'diwali', openOn: '2026-11-09', openAt: '06:00' };

  it('says a day with its weekday, a time the way members say it, the festival in each language', () => {
    expect(composeWords(closed, filled, 'en')).toEqual({
      title: 'Gym closed on Sunday 8 Nov',
      body: 'The gym is closed on Sunday 8 Nov for Diwali. We open again on Monday 9 Nov at 6 am. Happy Diwali!',
    });
    expect(composeWords(closed, filled, 'hi')).toEqual({
      title: 'रविवार 8 नवंबर को जिम बंद रहेगा',
      body: 'दिवाली के कारण रविवार 8 नवंबर को जिम बंद रहेगा। सोमवार 9 नवंबर को सुबह 6 बजे से फिर खुलेगा। दिवाली की शुभकामनाएँ!',
    });
  });

  it('"Both" puts the Hindi under the English; the title carries both only when they fit', () => {
    const both = composeWords(closed, filled, 'both');
    expect(both.body).toBe(`${composeWords(closed, filled, 'en').body}\n\n${composeWords(closed, filled, 'hi').body}`);
    // "Gym closed on Sunday 8 Nov / रविवार 8 नवंबर को जिम बंद रहेगा" is exactly 60 letters: it fits.
    expect(both.title).toBe('Gym closed on Sunday 8 Nov / रविवार 8 नवंबर को जिम बंद रहेगा');
    expect(letterCount(both.title)).toBe(60);
    // A Wednesday is longer: the title falls back to the English, the Hindi is in the message.
    const wed = composeWords(closed, { ...filled, closedOn: '2026-11-11' }, 'both');
    expect(wed.title).toBe('Gym closed on Wednesday 11 Nov');
    expect(wed.body).toContain('बुधवार 11 नवंबर को जिम बंद रहेगा।');
    expect(bothTitle('x'.repeat(40), 'य'.repeat(20))).toBe('x'.repeat(40));
    expect(bothTitle('Short', 'छोटा')).toBe('Short / छोटा');
  });

  it('a box left empty stays as [its label] and is named in "Fill in"', () => {
    const half = { closedOn: '2026-11-08' };
    expect(composeWords(closed, half, 'en').body).toBe(
      'The gym is closed on Sunday 8 Nov for [Festival]. We open again on [Open again on] at [Open again at]. Happy [Festival]!',
    );
    expect(missingSlots(closed, half).map((s) => s.label)).toEqual(['Festival', 'Open again on', 'Open again at']);
    expect(draftProblem({ kind: 'closed', ...composeWords(closed, half, 'en') })).toMatch(/brackets/);
  });

  it('an optional sentence goes when its boxes are empty (Sunday timings)', () => {
    const t = templateById('new-timings') as BroadcastTemplate;
    const week = { from: '2026-11-01', opens: '05:00', closes: '22:00' };
    expect(missingSlots(t, week)).toEqual([]);
    expect(composeWords(t, week, 'en').body).toBe('From 1 Nov the gym is open 5 am to 10 pm.');
    expect(composeWords(t, week, 'hi').body).toBe('1 नवंबर से जिम सुबह 5 बजे से रात 10 बजे तक खुलेगा।');
    const sunday = { ...week, sunOpens: '07:00', sunCloses: '12:00' };
    expect(composeWords(t, sunday, 'en').body).toBe('From 1 Nov the gym is open 5 am to 10 pm. Sunday: 7 am to 12 noon.');
    expect(composeWords(t, sunday, 'hi').body).toBe('1 नवंबर से जिम सुबह 5 बजे से रात 10 बजे तक खुलेगा। रविवार: सुबह 7 बजे से दोपहर 12 बजे तक।');
  });

  it('an English title starts with a capital; the owner\'s own words are used as typed', () => {
    const t = templateById('repair') as BroadcastTemplate;
    const w = composeWords(t, { machine: '  treadmill  ', till: '2026-10-30' }, 'en');
    expect(w.title).toBe('Treadmill under repair');
    expect(w.body).toBe('The treadmill is under repair till 30 Oct. Sorry for the trouble. Ask a trainer for another exercise.');
  });

  it('a list box takes "Other" with the owner\'s words, in every language', () => {
    const slot: Slot = { key: 'festival', label: 'Festival', kind: 'choice', options: FESTIVALS };
    expect(slotWords(slot, { festival: 'new-year' }, 'hi')).toBe('नए साल');
    expect(slotWords(slot, { festival: 'other', 'festival.other': ' Guru Purab ' }, 'en')).toBe('Guru Purab');
    expect(slotWords(slot, { festival: 'other', 'festival.other': ' Guru Purab ' }, 'hi')).toBe('Guru Purab');
    expect(slotWords(slot, { festival: 'other' }, 'en')).toBeNull();
    expect(slotWords(slot, { festival: 'nonsense' }, 'en')).toBeNull();
  });

  it('money, discounts, days and plans', () => {
    const offer = templateById('festival-offer') as BroadcastTemplate;
    const v = { festival: 'holi', discount: '20', by: '2026-03-10', plan: 'Quarterly Plan' };
    expect(composeWords(offer, v, 'en')).toEqual({
      title: 'Holi offer: 20% off',
      body: 'Join or renew by 10 Mar and get 20% off the Quarterly plan. Ask at the desk.',
    });
    expect(composeWords(offer, { ...v, 'discount.unit': '₹', discount: '1500' }, 'hi').title).toBe('होली ऑफ़र: ₹1,500 की छूट');
    const pct: Slot = { key: 'd', label: 'Discount', kind: 'discount' };
    expect(slotWords(pct, { d: '150' }, 'en')).toBeNull(); // over 100%
    expect(slotWords(pct, { d: '0' }, 'en')).toBeNull();
    const renew = templateById('renew-early') as BroadcastTemplate;
    expect(composeWords(renew, { days: '1', till: '2026-11-15' }, 'en').title).toBe('Renew early, get 1 day free');
    expect(composeWords(renew, { days: '5', till: '2026-11-15' }, 'hi').title).toBe('जल्दी रिन्यू करें, 5 दिन मुफ़्त');
    const amount: Slot = { key: 'p', label: 'Price', kind: 'amount' };
    expect(slotWords(amount, { p: '999' }, 'hi')).toBe('₹999');
    // R-1201 (D5): paise are read now. Before, 12.5 was no amount.
    expect(slotWords(amount, { p: '12.5' }, 'en')).toBe('₹12.50');
  });

  describe('R-1399: "Longer plan saves money" says a true saving', () => {
    const longer = templateById('longer-plan') as BroadcastTemplate;
    const plan = (id: string, name: string, priceP: number, more: Partial<Plan> = {}) =>
      ({ id, name, priceP, durationUnit: 'month', durationCount: 1, joiningFeeP: 50_000, active: true, sortOrder: 0, ptSessions: null, ...more }) as Plan;
    const plans = [plan('m', 'Monthly', 150_000), plan('q', 'Quarterly', 400_000, { durationCount: 3 })];
    const v = (saving: string, more: Record<string, string> = {}) => ({ months: '3', price: '4000', saving, till: '2026-11-15', ...more });
    const line = (values: Record<string, string>, list: Plan[] = plans, planId: string | null = 'm', lang: 'en' | 'hi' | 'both' = 'en') =>
      savingProblem(longer, values, list, planId, composeWords(longer, values, lang));

    it('S1: too high is held, with the right sum, in each language', () => {
      const words = '3 months of “Monthly” cost ₹4,500. For ₹4,000 a member saves ₹500, not ₹900. Change the saving.';
      expect(line(v('900'))).toBe(words);
      expect(line(v('900'), plans, 'm', 'hi')).toBe(words);
      expect(line(v('900'), plans, 'm', 'both')).toBe(words);
      expect(line(v('500.50'))).toMatch(/saves ₹500, not ₹500\.50/);
    });

    it('S2: the right saving or a lower one goes', () => {
      for (const ok of ['500', '500.00', '400', '1']) expect(line(v(ok)), ok).toBeNull();
    });

    it('S3: an offer that saves nothing says so', () => {
      expect(line(v('100', { price: '4500' }))).toBe('3 months of “Monthly” cost ₹4,500, so a price of ₹4,500 saves nothing. Change the price or the months.');
      expect(line(v('100', { price: '5000' }))).toMatch(/so a price of ₹5,000 saves nothing/);
      expect(line(v('100', { months: '1' }))).toBe('1 month of “Monthly” costs ₹1,500, so a price of ₹4,000 saves nothing. Change the price or the months.');
    });

    it('S4: nothing to compare with: nothing is said', () => {
      expect(line(v('900'), [plans[1]!])).toBeNull();
      expect(line(v('900'), [plan('m', 'Monthly', 150_000, { active: false })])).toBeNull();
      expect(line(v('900'), [plan('pt', 'PT', 150_000, { ptSessions: 12 })])).toBeNull();
      expect(line(v('900'), [])).toBeNull();
    });

    it('two one-month plans: the one in "Who gets it"; another group: the dearest, so no true number is held', () => {
      const two = [plan('m', 'Monthly', 150_000), plan('g', 'Gold', 200_000)];
      expect(line(v('900'), two, 'm')).toBe('3 months of “Monthly” cost ₹4,500. For ₹4,000 a member saves ₹500, not ₹900. Change the saving. If the offer is for “Gold”, pick that plan under “Who gets it”.');
      expect(line(v('900', { price: '5000' }), two, 'm')).toMatch(/saves nothing\. Change the price or the months\. If the offer is for “Gold”, pick that plan under “Who gets it”\.$/);
      expect(line(v('2100'), two, 'm')).not.toMatch(/Gold/);
      expect(line(v('900'), two, 'g')).toBeNull();
      expect(line(v('900'), two, null)).toBeNull();
      expect(line(v('2100'), two, null)).toMatch(/“Gold” cost ₹6,000\. For ₹4,000 a member saves ₹2,000/);
    });

    it('S5: words changed by hand: checked while the number stands in them', () => {
      const by = (body: string, values = v('900'), list = plans) => savingProblem(longer, values, list, 'm', { title: 'Hi', body }, true);
      const offer = 'Take 3 months for ₹4,000';
      expect(by(`${offer} and save ₹900!`)).toMatch(/not ₹900\. Change it in the message\.$/);
      expect(by(`${offer}: ₹900 less!`)).toMatch(/not ₹900/);
      expect(by(`${offer} and save ₹500!`)).toBeNull();
      expect(by(`${offer}!`)).toBeNull();
      // A saving that he wrote in the message, with a true or an empty box.
      for (const said of ['save ₹900', 'Save Rs 900', 'saves ₹ 900', 'a saving of ₹900', '₹900 की बचत', 'save ₹1,900, today only']) {
        expect(by(`${offer}, ${said}`, v('500')), said).toMatch(/not ₹1?,?900/);
        expect(by(`${offer}, ${said}`, v('')), said).toMatch(/not ₹1?,?900/);
      }
      // Other months or another price in his words: the sum is made with his words, also when the boxes are empty.
      expect(by('Take 6 months for ₹4,000 and save ₹900!')).toBeNull();
      expect(by('Take 3 months for ₹3,500 and save ₹900!')).toBeNull();
      const none = { months: '', price: '', saving: '', till: '' };
      expect(by('Take the 3-month plan for ₹4,000 and save ₹900 over paying monthly.', none)).toMatch(/^3 months of “Monthly” cost ₹4,500\. For ₹4,000 a member saves ₹500, not ₹900/);
      expect(by('Take the 3-month plan for ₹4,000 and save ₹500 over paying monthly.', none)).toBeNull();
      expect(by('3 महीने का प्लान ₹4,000 में लें। ₹900 की बचत।', none)).toMatch(/saves ₹500, not ₹900/);
      expect(by('Take 3 months for ₹3,500 and save ₹1,200!')).toMatch(/For ₹3,500 a member saves ₹1,000, not ₹1,200/);
      // Two offers, or no price: nothing to work with, so nothing is held.
      expect(by(`${offer} and save ₹500, or 6 months for ₹7,500 and save ₹1,500!`, v('500'))).toBeNull();
      expect(by('Take 3 months and save ₹900!', none)).toBeNull();
      expect(by('Take the yearly plan for ₹12,000 and save ₹6,000. Till 3 Jan.')).toBeNull();
      // A wrong box, made right in the message: the new number counts, not the old one.
      expect(by(`${offer} and save ₹500 over paying ₹1,500 each month.`, v('1500'))).toBeNull();
      // The price and the box saving are the same number: the price in the words is not a promise.
      expect(by('Take 3 months for ₹2,000!', v('2000', { price: '2000' }), [plan('m', 'Monthly', 100_000)])).toBeNull();
    });

    it('₹5,000 in the words is not a saving of ₹5', () => {
      expect(savingProblem(longer, v('5', { price: '5000' }), plans, 'm', { title: 'Hi', body: 'Take 3 months for ₹5,000' })).toBeNull();
    });

    it('a free plan is nothing to compare with; 30 days count as a month', () => {
      const free = plan('f', 'Free', 0, { sortOrder: -1 });
      expect(startingAudience('plan', [free, ...plans])).toEqual({ type: 'plan', planId: 'm' });
      expect(line(v('900'), [free, ...plans], 'f')).toMatch(/“Monthly” cost ₹4,500/);
      expect(line(v('900'), [plan('d', '30 days', 150_000, { durationUnit: 'day', durationCount: 30 })], 'd')).toMatch(/“30 days” cost ₹4,500/);
      expect(line(v('900'), [plan('w', 'Week', 150_000, { durationUnit: 'day', durationCount: 7 })], 'w')).toBeNull();
    });

    it('a box that is empty or not read: "Fill in" speaks, not this line; other messages never', () => {
      expect(line(v(''))).toBeNull();
      expect(line(v('900', { price: '' }))).toBeNull();
      const student = templateById('student') as BroadcastTemplate;
      expect(savingProblem(student, { plan: 'Monthly', price: '9000' }, plans, 'm', { title: 'x', body: '₹9,000' })).toBeNull();
      const others = BROADCAST_TEMPLATES.filter((t) => t.id !== 'longer-plan');
      expect(others.length).toBeGreaterThan(5);
      for (const t of others) expect(savingProblem(t, v('900'), plans, 'm', { title: 'x', body: '3 months for ₹4,000, save ₹900' }, true), t.id).toBeNull();
    });
  });

  // R-1201 (D5): the ready offers read an amount with the panel's reader of typed rupees.
  describe('ready offers never multiply a price', () => {
    const amount: Slot = { key: 'p', label: 'Price', kind: 'amount' };
    const discount: Slot = { key: 'd', label: 'Discount', kind: 'discount' };
    const pct = (d: string, lang: 'en' | 'hi' = 'en') => slotWords(discount, { d }, lang);
    const off = (d: string, lang: 'en' | 'hi' = 'en') => slotWords(discount, { d, 'd.unit': '₹' }, lang);

    it('a price with .00: 1499.00 is ₹1,499 in the English and the Hindi message', () => {
      const longer = templateById('longer-plan') as BroadcastTemplate;
      const v = { months: '12', price: '1499.00', saving: 'Rs. 500', till: '2026-11-15' };
      expect(missingSlots(longer, v)).toEqual([]);
      expect(composeWords(longer, v, 'en').body).toBe('Take the 12-month plan for ₹1,499 and save ₹500 over paying monthly. Till 15 Nov.');
      expect(composeWords(longer, v, 'hi').body).toContain('12 महीने का प्लान ₹1,499 में लें।');
      expect(slotWords(amount, { p: '1499.50' }, 'en')).toBe('₹1,499.50');
    });

    it('a discount in percent: 10.0 and "10%" are 10%; 10.5, 150 and "₹10" are not read', () => {
      for (const ok of ['10', '10.0', '10%', '10 %', '१०']) {
        expect(pct(ok), ok).toBe('10%');
        expect(pct(ok, 'hi'), ok).toBe('10%');
      }
      expect(pct('100')).toBe('100%');
      for (const bad of ['10.5', '150', '0', '₹10', 'Rs 10', '10 rs', 'INR 10', '0.01k', '10%%', '%', '']) expect(pct(bad), bad).toBeNull();
      // Words that only money has: refused with %, read with ₹.
      for (const money of ['10 rupees', '1 Rupee', '10 only', '10/-', '10/=', '10/- only', '१० rupees']) expect(pct(money), money).toBeNull();
      expect(off('10 rupees')).toBe('₹10');
      expect(off('10/- only')).toBe('₹10');
    });

    it('a discount in ₹', () => {
      expect(off('1499.00')).toBe('₹1,499');
      expect(off('1,500', 'hi')).toBe('₹1,500');
      expect(off('10%')).toBeNull();
    });

    it('a price that cannot be read, or above ₹10,00,000, keeps the box empty in the words', () => {
      for (const bad of ['abc', '1499.', '15,00', '0', '0.50', '1000001', '10,00,000.50']) {
        expect(slotWords(amount, { p: bad }, 'en'), bad).toBeNull();
        expect(off(bad), bad).toBeNull();
      }
      expect(slotWords(amount, { p: '10,00,000' }, 'en')).toBe('₹10,00,000');
      expect(slotWords(amount, { p: '1' }, 'en')).toBe('₹1');
    });

    it('still works: whole rupees', () => {
      expect(slotWords(amount, { p: '1500' }, 'en')).toBe('₹1,500');
      expect(slotWords(amount, { p: '1500' }, 'hi')).toBe('₹1,500');
    });
  });

  it('a WhatsApp copy: bold title, the message, the gym signs it', () => {
    expect(whatsAppWords({ title: 'Gym closed today', body: 'Sorry.' }, '– Iron Temple')).toBe('*Gym closed today*\nSorry.\n– Iron Temple');
    // A {name} with no box is never sent as is: it reads as a blank to fill.
    expect(fillWords('{x} and {y}', [{ key: 'x', label: 'X', kind: 'text' }], { x: 'a' }, 'en')).toBe('a and [y]');
  });

  it('the "Write my own" starting words are kept, and still need their [brackets] filled', () => {
    expect(MESSAGE_KINDS.map((k) => k.kind)).toEqual(['announcement', 'closed', 'timing', 'offer', 'event', 'reminder']);
  });
});

describe('dates, times and letters', () => {
  it('days, dates and times in English and Hindi', () => {
    expect(weekdayDayMonth('2026-11-08', 'en')).toBe('Sunday 8 Nov');
    expect(weekdayDayMonth('2026-11-08', 'hi')).toBe('रविवार 8 नवंबर');
    expect(dayMonth('2026-02-01', 'hi')).toBe('1 फ़रवरी');
    expect(dayMonth('2026-02-30', 'en')).toBeNull();
    expect(formatDayHi('2026-07-26')).toBe('26 जुलाई 2026');
    expect(timeWords('06:00', 'en')).toBe('6 am');
    expect(timeWords('18:30', 'en')).toBe('6:30 pm');
    expect(timeWords('12:00', 'en')).toBe('12 noon');
    expect(timeWords('00:00', 'en')).toBe('12 midnight');
    expect(timeWords('06:00', 'hi')).toBe('सुबह 6 बजे');
    expect(timeWords('13:15', 'hi')).toBe('दोपहर 1:15 बजे');
    expect(timeWords('18:30', 'hi')).toBe('शाम 6:30 बजे');
    expect(timeWords('22:00', 'hi')).toBe('रात 10 बजे');
    expect(timeWords('25:00', 'en')).toBeNull();
  });

  it('counts letters the way the server does, and warns before the limit', () => {
    expect(letterCount('  नमस्ते  ')).toBe(6);
    expect(letterCount('💪 Go')).toBe(4); // the browser's .length says 5
    expect(lengthState(53, 60)).toBe('ok');
    expect(lengthState(54, 60)).toBe('near');
    expect(lengthState(60, 60)).toBe('near');
    expect(lengthState(61, 60)).toBe('over');
    expect(lengthState(270, 300)).toBe('near');
    expect(lengthWords(54, 60)).toBe('54 of 60 letters · 6 left');
    expect(lengthWords(64, 60)).toBe('64 of 60 letters · 4 too many');
  });

  it('a title of exactly 60 Hindi letters goes; 61 does not', () => {
    expect(draftProblem({ kind: 'announcement', title: 'क'.repeat(60), body: '' })).toBeNull();
    expect(draftProblem({ kind: 'announcement', title: 'क'.repeat(61), body: '' })).toMatch(/60/);
  });
});
