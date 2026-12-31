/** other-forms-own-fields (R-1205): a save puts only this person's changes on top of the newest record. */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HOURS_PRESETS } from '@forgeai/theme';
import { defaultReminderSettings } from '../../src/crm/logic/autoReminders';
import type { BodyMeasure } from '../../src/crm/logic/bodyMeasures';
import { draftOfMeasure, measurePayload } from '../../src/crm/logic/bodyMeasures';
import { draftFrom as machineDraft, type MachineSetup, type SavedMachine } from '../../src/crm/logic/busyMachines';
import { challengePayload, draftFromChallenge, type Challenge } from '../../src/crm/logic/challenges';
import { dietPayload, dietWithMember, dietWithoutMember, draftOfDiet, type DietPlan } from '../../src/crm/logic/dietPlans';
import { withDay } from '../../src/crm/logic/gymTimings';
import { wodDraftOf, wodPayload, type GymWod } from '../../src/crm/logic/gymWod';
import { ownAlertTimes, ownBrand, ownChallenge, ownDiet, ownMachines, ownMeasure, ownReminders, ownTimings, ownTrainerPage, ownWod } from '../../src/crm/logic/ownForms';
import { draftFromBrand } from '../../src/crm/brand/brandLogic';
import { draftFrom, ownPageOverNewest, savePayload, type PageDraft, type SavedPage } from '../../src/crm/gympage/logic';
import { ownListOverNewest, ownMapOverNewest, ownOverNewest } from '../../src/crm/logic/ownOverNewest';

// The code under test reads the clock in places. Only the date is set, so timers and promises run as always (TF-097).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-24T12:00:00+05:30') });
});

describe('R-1205 a record, a set of values and a list', () => {
  it('a record: each detail by itself, and details that belong together as one', () => {
    const opened = { on: true, days: [7, 3], note: 'a' };
    expect(ownOverNewest(opened, { ...opened, days: [5] }, { on: false, days: [7, 3], note: 'b' })).toEqual({ on: false, days: [5], note: 'b' });
    // Equal days in a new list are no change.
    expect(ownOverNewest(opened, { ...opened, days: [7, 3] }, { on: true, days: [1], note: 'a' })).toEqual({ on: true, days: [1], note: 'a' });
    expect(ownOverNewest(opened, { ...opened, days: [5] }, { on: false, days: [7, 3], note: 'b' }, { together: [['on', 'days']] })).toEqual({ on: true, days: [5], note: 'b' });
  });

  it('a record: the same detail on both sides is the later save; an extra space is no change', () => {
    const tidy = (x: { name: string }) => ({ name: x.name.trim() });
    expect(ownOverNewest({ name: 'A' }, { name: 'B' }, { name: 'C' })).toEqual({ name: 'B' });
    expect(ownOverNewest({ name: 'A' }, { name: 'A ' }, { name: 'C' }, { tidy })).toEqual({ name: 'C' });
    expect(ownOverNewest({ name: 'A' }, { name: '' }, { name: 'C' }, { tidy })).toEqual({ name: '' });
  });

  it('a set of values: changed, emptied and untouched ones', () => {
    expect(ownMapOverNewest({ waist: 90, arm: 30, leg: 50 }, { waist: 88, leg: 50 }, { waist: 90, arm: 30, leg: 52, chest: 100 }, 0)).toEqual({ waist: 88, leg: 52, chest: 100 });
    expect(ownMapOverNewest({}, {}, {}, 0)).toEqual({});
  });

  it('a list: added, changed, moved and removed here; the rest as it is now', () => {
    const i = (id: string, v = 1) => ({ id, v });
    const ids = (l: { id: string }[]) => l.map((x) => x.id).join('');
    const idOf = (x: { id: string }) => x.id;
    const opened = [i('a'), i('b'), i('c')];
    // Untouched here: the newest list, in its order.
    expect(ownListOverNewest(opened, [i('a'), i('b'), i('c')], [i('c'), i('a', 2)], idOf)).toEqual([i('c'), i('a', 2)]);
    // b removed here, d added here; c removed there, e added there.
    expect(ids(ownListOverNewest(opened, [i('a'), i('c'), i('d')], [i('a'), i('b'), i('e')], idOf))).toBe('ade');
    // Moved here: this order, with the newest item inside.
    expect(ownListOverNewest(opened, [i('b'), i('a'), i('c')], [i('a', 5), i('b'), i('c')], idOf)).toEqual([i('b'), i('a', 5), i('c')]);
    // Changed here and removed there: it stays removed.
    expect(ownListOverNewest(opened, [i('a', 9), i('b'), i('c')], [i('b'), i('c')], idOf)).toEqual([i('b'), i('c')]);
    // The same new item on both sides is there once.
    expect(ownListOverNewest(opened, [...opened, i('d', 1)], [...opened, i('d', 2)], idOf)).toEqual([...opened, i('d', 1)]);
  });

  it('a save without an answer that did reach the gym: an undo is a change, and the rest stays as it is now', () => {
    const opened = { on: false, city: 'Jaipur' };
    const tried = [{ on: true, city: 'Jaipur' }];
    // The first save took "Ajmer" from the newest record along; it was not typed here, so it stays.
    expect(ownOverNewest(opened, opened, { on: true, city: 'Ajmer' }, { tried })).toEqual({ on: false, city: 'Ajmer' });
    // Tapped again without an undo; and a save that never reached the gym.
    expect(ownOverNewest(opened, tried[0]!, { on: true, city: 'Ajmer' }, { tried })).toEqual({ on: true, city: 'Ajmer' });
    expect(ownOverNewest(opened, opened, { on: false, city: 'Ajmer' }, { tried })).toEqual({ on: false, city: 'Ajmer' });
    // A value that another device added in between and this person emptied; one added here and emptied again.
    expect(ownMapOverNewest<number>({ waist: 90 }, { waist: 90 }, { waist: 88, arm: 30, leg: 50 }, 0, [{ waist: 88, arm: 30 }])).toEqual({ waist: 90, leg: 50 });
    const i = (id: string, v = 1) => ({ id, v });
    const idOf = (x: { id: string }) => x.id;
    const list = [i('a'), i('b')];
    // Added and taken off again; removed and put back; changed and put back. "e" was added on another device.
    expect(ownListOverNewest(list, list, [i('a'), i('b'), i('d'), i('e')], idOf, [[...list, i('d')]])).toEqual([i('a'), i('b'), i('e')]);
    expect(ownListOverNewest(list, list, [i('a'), i('e')], idOf, [[i('a')]])).toEqual([i('a'), i('b'), i('e')]);
    expect(ownListOverNewest(list, list, [i('a', 5), i('b'), i('e')], idOf, [[i('a', 5), i('b')]])).toEqual([i('a'), i('b'), i('e')]);
    // Moved and moved back.
    expect(ownListOverNewest(list, list, [i('b'), i('a')], idOf, [[i('b'), i('a')]])).toEqual(list);
  });
});

const GYM = '11111111-2222-4333-8444-555555555555';
const photo = (n: number, alt = '') => ({ url: `https://join.mettleup.fit/p/${GYM}/${String(n).padStart(32, 'a')}.webp`, alt });
const PAGE: SavedPage = {
  slug: 'shakti-gym', published: false, indexable: false, hiddenByHq: false, hqNote: null, area: 'Sector 12', city: 'Jaipur',
  about: 'A friendly gym.', highlights: ['ac', 'trainers'], photos: [photo(1, 'Weights'), photo(2)], mapsUrl: '', lat: 26.9, lng: 75.8,
  showPhone: true, whatsapp: true, aiHelper: true, termsAt: null, updatedAt: 1,
};
const opened = draftFrom(PAGE, { name: 'Shakti Gym' });
/** What is sent when this form has `mine` changed and the newest page has `there` changed. */
const send = (mine: Partial<PageDraft>, there: Partial<SavedPage>) => {
  const newest = { ...PAGE, ...there };
  return savePayload(ownPageOverNewest(opened, { ...opened, ...mine }, newest), newest);
};

describe('R-1205 Your web page', () => {
  it('sends what was changed here on top of the newest page, with the newest map pin', () => {
    expect(send({ about: 'New words.' }, { showPhone: false, whatsapp: false, city: 'Ajmer', published: true, termsAt: 5, lat: 1, lng: 2 })).toEqual({
      ...savePayload(opened, PAGE), about: 'New words.', showPhone: false, whatsapp: false, city: 'Ajmer', published: true, lat: 1, lng: 2,
    });
  });

  it('WhatsApp needs the phone, and an extra space is no change', () => {
    const was = { ...opened, whatsapp: false };
    expect(ownPageOverNewest(was, { ...was, whatsapp: true, city: 'Jaipur ' }, { ...PAGE, showPhone: false, whatsapp: false, city: 'Ajmer' })).toMatchObject({ showPhone: false, whatsapp: false, city: 'Ajmer' });
  });

  it('each photo and each tick by itself, never more than the page allows', () => {
    const sent = send({ photos: [photo(2), photo(1, 'Weights'), photo(3)], highlights: ['ac'] }, { photos: [photo(2), photo(4)], highlights: ['ac', 'trainers', 'women'] });
    expect(sent.photos).toEqual([photo(2), photo(3), photo(4)]);
    expect(sent.highlights).toEqual(['ac', 'women']);
    const six = [1, 2, 3, 4, 5, 6].map((n) => photo(n));
    expect(send({ photos: six }, { photos: [photo(1, 'Weights'), photo(2), photo(7)] }).photos).toHaveLength(6);
  });

  it('photos: the newest list says which are there, and the words typed here go with them', () => {
    const newest = { photos: [photo(2)] };
    expect(send({ photos: [photo(1, 'New words'), photo(2)] }, newest).photos).toEqual([photo(2)]);
    expect(send({ photos: [photo(1, 'Weights '), photo(2), photo(3)] }, newest).photos).toEqual([photo(2), photo(3)]);
  });

  it('switched back after a save without an answer: what the switch shows is saved', () => {
    const was = { ...opened, showPhone: false, whatsapp: false };
    const tried = [{ ...was, showPhone: true, about: 'New words.' }];
    const newest = { ...PAGE, showPhone: true, whatsapp: false, about: 'New words.', city: 'Ajmer' };
    expect(ownPageOverNewest(was, { ...was, about: 'New words.' }, newest, tried)).toMatchObject({ showPhone: false, about: 'New words.', city: 'Ajmer' });
  });

  it('a locked address is always the newest one', () => {
    expect(send({ slug: 'my-own' }, { slug: 'shakti-2' }).slug).toBe('my-own');
    expect(send({ slug: 'my-own' }, { slug: 'shakti-2', published: true, termsAt: 5 }).slug).toBe('shakti-2');
  });

  it('no page there yet: the form as it is; a first page made on two devices: what was typed here stays', () => {
    const first = draftFrom(null, { name: 'Shakti Gym' });
    const mine = { ...first, area: 'Sector 12', about: 'Typed here.' };
    expect(ownPageOverNewest(first, mine, null)).toBe(mine);
    expect(ownPageOverNewest(first, mine, { ...PAGE, published: true, termsAt: 5 })).toMatchObject({ about: 'Typed here.', city: 'Jaipur', showPhone: true, slug: 'shakti-gym', published: true });
  });
});

// In each case `opened` is the form as it opened, `newest` is what another device saved meanwhile.
const TODAY = '2026-12-01';

describe('R-1205 the other forms', () => {
  it('automatic reminders: a switch here, the days and another switch there', () => {
    const opened = defaultReminderSettings();
    const mine = { ...opened, welcome: { ...opened.welcome, on: false }, plan_ended: { ...opened.plan_ended, days: [5] } };
    const newest = { ...opened, birthday: { ...opened.birthday, on: false }, plan_ended: { ...opened.plan_ended, on: false } };
    expect(ownReminders(opened, mine, newest)).toEqual({ ...newest, welcome: mine.welcome, plan_ended: { on: false, days: [5] } });
  });

  it('gym timings: each weekday, each special day and the note', () => {
    const closed = { kind: 'closed' as const, ranges: [] };
    const day = (date: string) => ({ date, ...closed, note: null });
    const opened = { ...HOURS_PRESETS[0]!.hours(), special: [day('2026-12-25')], note: 'Ladies batch' };
    const mine = withDay(opened, 'tue', closed);
    const newest = { ...withDay(opened, 'sun', closed), special: [day('2026-12-25'), day('2027-01-01')], note: null };
    const sent = ownTimings(opened, mine, newest, TODAY).payload!;
    expect([sent.week.tue.kind, sent.week.sun.kind, sent.note]).toEqual(['closed', 'closed', null]);
    expect(sent.week.wed).toEqual(newest.week.wed);
    expect(sent.special.map((d) => d.date)).toEqual(['2026-12-25', '2027-01-01']);
    // Nothing saved yet as it opened, or removed there: the form as it is.
    expect(ownTimings(null, mine, newest, TODAY).payload).toBe(mine);
    expect(ownTimings(opened, mine, null, TODAY).payload).toBe(mine);
  });

  it('a diet plan: a box here, a member there; one member sent or stopped', () => {
    const plan: DietPlan = {
      id: 'd1', title: 'Fat loss veg', goal: null, kcal: 1800, proteinG: 90, meals: [{ name: 'Breakfast', time: null, items: ['Poha'] }], notes: null,
      assign: { memberIds: ['asha', 'ravi'], planIds: [] }, withdrawn: false, byName: null, createdAt: 1, updatedAt: 1,
    };
    const newest: DietPlan = { ...plan, kcal: 1600, assign: { memberIds: ['asha', 'meena'], planIds: ['monthly'] } };
    const opened = draftOfDiet(plan);
    const edited = ownDiet(opened, dietPayload({ ...opened, notes: 'Drink water' }).payload!, newest);
    expect(edited).toMatchObject({ id: 'd1', kcal: 1600, notes: 'Drink water', assign: { memberIds: ['asha', 'meena'], planIds: ['monthly'] } });
    expect(ownDiet(opened, dietPayload(dietWithMember(plan, 'sunil')).payload!, newest)).toMatchObject({ kcal: 1600, assign: { memberIds: ['asha', 'sunil', 'meena'] } });
    expect(ownDiet(opened, dietPayload(dietWithoutMember(plan, 'asha')).payload!, newest).assign.memberIds).toEqual(['meena']);
    const mine = dietPayload(opened).payload!;
    expect(ownDiet(opened, mine, { ...newest, withdrawn: true })).toBe(mine);
    expect(ownDiet(opened, mine, undefined)).toBe(mine);
  });

  it('a challenge: the name here, the free days there; the goal and the days are one', () => {
    const c: Challenge = {
      id: 'c1', title: 'December', measure: 'workouts', goal: 12, startsOn: '2026-12-05', endsOn: '2026-12-31', prizeDays: 7,
      createdByName: null, createdAt: 1, cancelledAt: null, status: 'upcoming', entrants: 0, hitters: [],
    };
    const opened = draftFromChallenge(c);
    const newest = { ...c, prizeDays: 3, endsOn: '2026-12-28' };
    const send = (over: object) => ownChallenge(opened, challengePayload({ ...opened, ...over }, TODAY).payload!, newest, TODAY);
    expect(send({ title: 'New year' })).toEqual({ id: 'c1', title: 'New year', measure: 'workouts', goal: 12, startsOn: '2026-12-05', endsOn: '2026-12-28', prizeDays: 3 });
    expect(send({ goal: '10' })).toMatchObject({ goal: 10, endsOn: '2026-12-31', prizeDays: 3 });
  });

  it('branding: the heading here, the logo there; the two colours are one', () => {
    const was = { accent: '#1D4ED8', bg: null, logoUrl: 'https://x/a.png', heading: 'normal' as const, updatedAt: null };
    const now = { ...was, logoUrl: 'https://x/b.png', bg: '#101820' };
    expect(ownBrand(was, { ...draftFromBrand(was), heading: 'bold' as never }, now)).toMatchObject({ p_logo_url: 'https://x/b.png', p_heading: 'bold', p_bg: now.bg });
    expect(ownBrand(was, { ...draftFromBrand(was), accent: '#15803D' }, now)).toMatchObject({ p_logo_url: 'https://x/b.png', p_accent: '#15803D', p_bg: null });
  });

  it('busy machines: a count here, a machine and the switch there', () => {
    const own = (id: string, name: string, units = 1): SavedMachine => ({ id, name, units, ex: [], own: true, counted: false, check: null });
    const setup = (enabled: boolean, machines: SavedMachine[]): MachineSetup => ({ enabled, machines, canEdit: true, membersSending: null, updatedAt: null, updatedByName: null });
    const opened = setup(false, [own('own_1', 'Sled')]);
    const add = (name: string) => ({ ...machineDraft(opened), own: [...machineDraft(opened).own, { id: 'own_2', name, units: '2', ex: [] }] });
    const newest = setup(true, [own('own_1', 'Sled', 3), own('own_2', 'Rope')]);
    const short = (r: ReturnType<typeof ownMachines>) => r.payload?.map((m) => `${m.id} ${m.name} ${m.units}`);
    // The same new id for two different machines: both stay. The same new name: one machine.
    const two = ownMachines(opened, add('Tyre'), newest);
    expect([two.enabled, short(two)]).toEqual([true, ['own_1 Sled 3', 'own_3 Tyre 2', 'own_2 Rope 1']]);
    expect(short(ownMachines(opened, add('rope'), newest))).toEqual(['own_1 Sled 3', 'own_2 rope 2']);
    expect(ownMachines(opened, { ...machineDraft(opened), enabled: true }, setup(false, [])).enabled).toBe(true);
    // "Sled" gets the name of a machine that was added there: the form shows both, with the words that exist.
    const renamed = ownMachines(opened, { ...machineDraft(opened), own: [{ id: 'own_1', name: 'Rope', units: '1', ex: [] }] }, newest);
    expect(renamed).toMatchObject({ payload: null, problem: 'Rope is on the list twice.' });
    expect(renamed.form.own.map((m) => `${m.id} ${m.name}`)).toEqual(['own_1 Rope', 'own_2 Rope']);
  });

  it('busy machines: the count of a ready-made and of an added machine here, other counts, a machine and the switch there', () => {
    const m = (id: string, name: string, units: number, own = false): SavedMachine => ({ id, name, units, ex: [], own, counted: false, check: null });
    const setup = (enabled: boolean, machines: SavedMachine[]): MachineSetup => ({ enabled, machines, canEdit: true, membersSending: null, updatedAt: null, updatedByName: null });
    const opened = setup(false, [m('leg_press', 'Leg press', 2), m('own_1', 'Sled', 1, true), m('own_2', 'Rope', 1, true)]);
    const newest = setup(true, [m('leg_press', 'Leg press', 2), m('lat_pulldown', 'Lat pulldown', 1), m('own_1', 'Sled', 1, true), m('own_2', 'Rope', 4, true)]);
    const form = machineDraft(opened);
    const send = (legPress: string) => ownMachines(opened, { ...form, counts: { leg_press: legPress }, own: form.own.map((o) => (o.id === 'own_1' ? { ...o, units: '5' } : o)) }, newest);
    const counts = (r: ReturnType<typeof ownMachines>) => r.payload?.map((x) => `${x.name} ${x.units}`);
    expect(send('3').enabled).toBe(true);
    expect(counts(send('3'))).toEqual(['Leg press 3', 'Lat pulldown 1', 'Sled 5', 'Rope 4']);
    // Emptied here: the gym has none, and the other device's machine stays.
    expect(counts(send(''))).toEqual(['Lat pulldown 1', 'Sled 5', 'Rope 4']);
  });

  it('a trainer page: what they teach here, the hours there; hours that differ by day are always the form’s', () => {
    const opened = { teaches: 'Yoga', hours: { 1: [[360, 600]], 2: [[360, 600]] } as const };
    const newest = { teaches: 'Yoga', hours: { 1: [[420, 660]] } as const };
    expect(ownTrainerPage(opened, { teaches: 'Yoga, strength', hours: opened.hours }, newest)).toEqual({ teaches: 'Yoga, strength', hours: newest.hours });
    const differ = { teaches: null, hours: { 1: [[360, 600]], 2: [[420, 660]] } as const };
    const form = { teaches: '', hours: { 1: [[360, 600]], 2: [[360, 600]] } as const };
    expect(ownTrainerPage(differ, form, newest)).toEqual({ teaches: 'Yoga', hours: form.hours });
  });

  it('a measurement: the waist here, the weight and the chest there', () => {
    const m: BodyMeasure = { id: 'm1', memberId: 'asha', date: '2026-11-20', weightKg: 70, bodyFat: null, tape: { waist: 90, chest: 100 }, note: null, byName: null, updatedAt: 1 };
    const opened = draftOfMeasure(m);
    const mine = measurePayload({ ...opened, tape: { ...opened.tape, waist: '88' } }, TODAY).payload!;
    expect(ownMeasure(opened, mine, { ...m, weightKg: 69, tape: { waist: 90, chest: 98, arm: 30 } }, TODAY)).toMatchObject({ id: 'm1', weightKg: 69, tape: { waist: 88, chest: 98, arm: 30 } });
    expect(ownMeasure(opened, mine, undefined, TODAY)).toBe(mine);
  });

  it('the workout of a day: the note here, the workout there; another day is sent as it is', () => {
    const w: GymWod = { day: TODAY, name: 'Leg day', dayType: 'legs', exercises: [{ name: 'Squat', catalogKey: null, logType: 'weight_reps', sets: 3, repMin: 8, repMax: 10, primary: ['Quads'], restSec: null, note: null }] as never, note: null, byName: null, updatedAt: 1 };
    const opened = wodDraftOf(w);
    const mine = wodPayload({ ...opened, note: 'Go slow' }).payload!;
    expect(ownWod(opened, mine, { ...w, name: 'Heavy legs' })).toMatchObject({ name: 'Heavy legs', note: 'Go slow' });
    const moved = { ...mine, day: '2026-12-02' };
    expect(ownWod(opened, moved, { ...w, day: '2026-12-02', name: 'Push' })).toBe(moved);
  });

  it('alert times: the time here, how often there', () => {
    const was = { mode: 'daily' as const, minute: 660, weekday: 1 };
    expect(ownAlertTimes(was, { ...was, minute: 540 }, { ...was, mode: 'weekly' })).toEqual({ mode: 'weekly', minute: 540, weekday: 1 });
  });
});

describe('R-1205 each form: put back after a save without an answer, it is saved as the form shows it', () => {
  it('reminders, timings, diet plan, challenge and branding', () => {
    const rem = defaultReminderSettings();
    const remOff = { ...rem, welcome: { ...rem.welcome, on: false } };
    const birthdayOff = { ...rem.birthday, on: false };
    expect(ownReminders(rem, rem, { ...remOff, birthday: birthdayOff }, [remOff])).toEqual({ ...rem, birthday: birthdayOff });

    const closed = { kind: 'closed' as const, ranges: [] };
    const week = { ...HOURS_PRESETS[0]!.hours(), special: [], note: null };
    const tue = withDay(week, 'tue', closed);
    const times = ownTimings(week, week, withDay(tue, 'sun', closed), TODAY, [tue]).payload!;
    expect([times.week.tue, times.week.sun.kind]).toEqual([week.week.tue, 'closed']);

    const plan: DietPlan = {
      id: 'd1', title: 'Veg', goal: null, kcal: 1800, proteinG: null, meals: [{ name: 'Lunch', time: null, items: ['Dal'] }], notes: null,
      assign: { memberIds: ['asha'], planIds: [] }, withdrawn: false, byName: null, createdAt: 1, updatedAt: 1,
    };
    const diet = dietPayload(draftOfDiet(plan)).payload!;
    const sentDiet = { ...diet, kcal: 1500, assign: { memberIds: ['asha', 'ravi'], planIds: [] } };
    const nowDiet = { ...plan, kcal: 1500, notes: 'Water', assign: { memberIds: ['asha', 'ravi', 'meena'], planIds: [] } };
    expect(ownDiet(draftOfDiet(plan), diet, nowDiet, [sentDiet])).toMatchObject({ kcal: 1800, notes: 'Water', assign: { memberIds: ['asha', 'meena'] } });

    const c: Challenge = {
      id: 'c1', title: 'December', measure: 'workouts', goal: 12, startsOn: '2026-12-05', endsOn: '2026-12-31', prizeDays: 7,
      createdByName: null, createdAt: 1, cancelledAt: null, status: 'upcoming', entrants: 0, hitters: [],
    };
    const mine = challengePayload(draftFromChallenge(c), TODAY).payload!;
    expect(ownChallenge(draftFromChallenge(c), mine, { ...c, prizeDays: 0, title: 'New' }, TODAY, [{ ...mine, prizeDays: 0 }])).toEqual({ ...mine, title: 'New' });
    // F673: 100 free days, and a first day that a replace moved far ahead: with the limits of 0237 the newest one still counts.
    const limits = { pastDays: 21, prizeMax: 365, goalMax: 366 };
    const far: Challenge = { ...c, startsOn: '2027-03-20', endsOn: '2027-04-10', prizeDays: 100 };
    const farMine = { ...challengePayload(draftFromChallenge(far), TODAY, { limits, savedStart: far.startsOn }).payload!, goal: 9 };
    expect(ownChallenge(draftFromChallenge(far), farMine, { ...far, title: 'New' }, TODAY, [], limits)).toEqual({ ...farMine, title: 'New' });

    const look = { accent: '#1D4ED8', bg: null, logoUrl: null, heading: 'normal' as const, updatedAt: null };
    const form = draftFromBrand(look);
    expect(ownBrand(look, form, { ...look, accent: '#15803D', logoUrl: 'https://x/b.png' }, [{ ...form, accent: '#15803D' }])).toMatchObject({ p_accent: '#1D4ED8', p_logo_url: 'https://x/b.png' });
  });

  it('machines, trainer page, measurement, workout of the day and alert times', () => {
    const own = (id: string, name: string): SavedMachine => ({ id, name, units: 1, ex: [], own: true, counted: false, check: null });
    const setup = (enabled: boolean, machines: SavedMachine[]): MachineSetup => ({ enabled, machines, canEdit: true, membersSending: null, updatedAt: null, updatedByName: null });
    const before = setup(false, [own('own_1', 'Sled')]);
    // "Tyre" was sent from here as own_2 and saved as own_3, because "Rope" had that id already; then it was taken off here.
    const sent = { ...machineDraft(before), enabled: true, own: [...machineDraft(before).own, { id: 'own_2', name: 'Tyre', units: '1', ex: [] }] };
    const back = ownMachines(before, machineDraft(before), setup(true, [own('own_1', 'Sled'), own('own_2', 'Rope'), own('own_3', 'Tyre')]), [sent]);
    expect([back.enabled, back.payload!.map((m) => m.name)]).toEqual([false, ['Sled', 'Rope']]);

    const hours = { 1: [[360, 600]] } as const;
    expect(ownTrainerPage({ teaches: 'Yoga', hours }, { teaches: 'Yoga', hours }, { teaches: 'Boxing', hours: {} }, [{ teaches: 'Boxing', hours }])).toEqual({ teaches: 'Yoga', hours: {} });

    const m: BodyMeasure = { id: 'm1', memberId: 'asha', date: '2026-11-20', weightKg: 70, bodyFat: null, tape: { waist: 90 }, note: null, byName: null, updatedAt: 1 };
    const entry = measurePayload(draftOfMeasure(m), TODAY).payload!;
    const saved = { ...m, weightKg: 60, bodyFat: 20, tape: { waist: 80 } };
    expect(ownMeasure(draftOfMeasure(m), entry, saved, TODAY, [{ ...entry, weightKg: 60, tape: { waist: 80 } }])).toMatchObject({ weightKg: 70, bodyFat: 20, tape: { waist: 90 } });

    const w: GymWod = { day: TODAY, name: 'Leg day', dayType: 'legs', exercises: [{ name: 'Squat', catalogKey: null, logType: 'weight_reps', sets: 3, repMin: 8, repMax: 10, primary: ['Quads'], restSec: null, note: null }] as never, note: null, byName: null, updatedAt: 1 };
    const day = wodPayload(wodDraftOf(w)).payload!;
    expect(ownWod(wodDraftOf(w), day, { ...w, note: 'Go slow' }, [{ ...day, note: 'Go slow' }]).note).toBeNull();

    const at = { mode: 'daily' as const, minute: 660, weekday: 1 };
    expect(ownAlertTimes(at, at, { ...at, mode: 'weekly', minute: 540 }, [{ ...at, minute: 540 }])).toEqual({ ...at, mode: 'weekly' });
  });
});

/** Every place that saves a whole record through an api file, how many calls it has, and how each keeps the rest of the record. */
const KNOWN: Record<string, string> = {
  'assistant/execute.ts saveDiet x1': 'a new record',
  'assistant/ui/CreditsSheet.tsx saveMemberAi x1': 'looked at in R-1205',
  'auth/PeopleScreen.tsx setPersonJob x2': 'one setting',
  'auth/PeopleScreen.tsx setTrainer x1': 'one setting',
  'auth/PinForms.tsx setMyPin x1': 'one setting',
  'brand/BrandingScreen.tsx setBrand x2': 'own changes; "Use MettleUp\'s look" clears all on purpose',
  'pay/PaymentsScreen.tsx saveSwitches x1': 'sends one switch',
  'shop/AutoRemindersSection.tsx saveAutoReminders x1': 'own changes',
  'shop/OffersSection.tsx saveOffer x2': 'a new record, or one setting',
  'shop/ProductSheet.tsx saveProduct x1': 'the server refuses an older version',
  'shop/ShopProvider.tsx setOrderStatus x1': 'one setting',
  'shop/ShopProvider.tsx setProductActive x1': 'one setting (closing the shop takes each product off sale)',
  'shop/ShopScreen.tsx setProductActive x1': 'one setting',
  'shop/ShopScreen.tsx setProductPhoto x1': 'one setting',
  'ui/AlertsCards.tsx saveAlertSettings x1': 'own changes',
  'ui/AlertsCards.tsx saveStoppedAlert x1': 'one setting',
  'ui/CheckinSpotCard.tsx saveCheckinSpot x1': 'a new spot takes the place of the old one, after a yes',
  'ui/CheckinSpotCard.tsx setCheckinSpotOn x2': 'one setting',
  'ui/EntryMachineJob.tsx setMachineNumbers x1': 'one setting for each member',
  'ui/GetStartedCard.tsx saveSetupState x1': 'the server puts both together',
  'ui/TrainerParts.tsx setTrainer x1': 'one setting',
  'ui/forms/MemberFormSheet.tsx saveMemberPhoto x1': 'one setting',
  'ui/screens/BusyMachines.tsx saveMachineSetup x1': 'own changes',
  'ui/screens/Challenges.tsx saveChallenge x2': 'own changes; a ready-made one is a new record',
  'ui/screens/DietPlans.tsx saveDiet x1': 'own changes',
  'ui/screens/EntryMachines.tsx setMachineNumbers x1': 'one setting for each member',
  'ui/screens/GymTimings.tsx saveTimings x2': 'own changes; Remove clears all on purpose',
  'ui/screens/MemberDetail.tsx saveMemberPhoto x1': 'one setting',
  'ui/screens/MemberMeasurements.tsx saveMeasure x1': 'own changes',
  'ui/screens/MemberMessages.tsx setTalkDone x1': 'one setting',
  'ui/screens/OnlineJourney.tsx savePage x1': 'own changes',
  'ui/screens/PlusLock.tsx savePlusLock x1': 'one setting',
  'ui/screens/Trainers.tsx saveTrainerProfile x1': 'own changes',
  'ui/screens/WebPage.tsx savePage x1': 'own changes',
  'ui/screens/WorkoutOfTheDay.tsx saveWod x1': 'own changes',
};

describe('R-1205 a new save of a whole record is noticed', () => {
  it('every one is on the list', () => {
    const root = fileURLToPath(new URL('../../src/crm/', import.meta.url));
    const read = (f: string) => readFileSync(`${root}${f}`, 'utf8');
    const files = (readdirSync(root, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, '/')).filter((f) => /\.tsx?$/.test(f));
    const isApi = (f: string) => /(^|\/)(api|\w+Api)\.ts$/.test(f);
    const names = new Set(files.filter(isApi).flatMap((f) => [...read(f).matchAll(/^export async function ((?:save|set)[A-Z]\w*)\(\s*key\b/gm)].map((m) => m[1]!)));
    expect(names.size).toBeGreaterThan(20);
    const found: string[] = [];
    for (const f of files.filter((x) => !isApi(x) && !x.startsWith('demo/'))) {
      const text = read(f);
      // A useState setter with the same name is not a save.
      const setters = new Set([...text.matchAll(/\[\s*\w+,\s*(set\w+)\s*\]\s*=\s*useState/g)].map((m) => m[1]!));
      const calls = [...text.matchAll(/\b((?:save|set)[A-Z]\w*)\(\s*(?:\w+\.)?(?:key|k|\w+Key)\b/g)].map((m) => m[1]!).filter((n) => names.has(n) && !setters.has(n));
      for (const n of new Set(calls)) found.push(`${f} ${n} x${calls.filter((c) => c === n).length}`);
    }
    expect(found.sort(), 'A form that saves a whole record puts only its own changes on the newest record (logic/ownOverNewest.ts). Add it to KNOWN with its reason.').toEqual(Object.keys(KNOWN).sort());
  }, 30_000);
});
