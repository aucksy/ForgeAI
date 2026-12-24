import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { GymRecord } from '../../src/crm/data/adapter';
import { CloudCrmData, type CrmCloudApi, type CrmRecord, type PullResult } from '../../src/crm/data/cloud';
import { GYM_PHONE_UNTOUCHED, gymPhoneLanded, gymPhonePatch, gymPhoneSaved, gymPhoneShown, gymPhoneTried } from '../../src/crm/logic/deskPhone';
import { gymBoxesLanded, gymBoxesSaved, gymBoxesTried, gymTexts, gymTextsPatch, ownChanges, planEditPatch, typeInGymBox, type TypedGym } from '../../src/crm/logic/ownChanges';
import { gymDetailsForm, gymFormKey } from '../../src/crm/logic/upiPay';
import type { Plan, PlanDraft } from '../../src/crm/types';

// The code under test can read the real clock, so this file stands on one day (R-1050).
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.parse('2026-12-24T12:00:00+05:30'));
});
afterAll(() => {
  vi.useRealTimers();
});

const SAVED = { name: 'Shakti Gym', phone: '98290 11111', address: 'First street', gstin: '', upiId: 'first@okhdfc' };
const NEWER = { ...SAVED, name: 'Shakti Gym Jaipur', upiId: 'second@okaxis' };

describe('R-1204 Gym details: a box shows the newest saved text until this person changes it', () => {
  it('an untouched box follows another device; a changed box keeps what was typed', () => {
    const typed = typeInGymBox({}, 'address', 'First street', 'New street');
    expect(gymTexts(NEWER, typed)).toEqual({ name: 'Shakti Gym Jaipur', address: 'New street', gstin: '', upiId: 'second@okaxis' });
  });

  it('typed back to the text it had before: not changed, so it follows again', () => {
    const one = typeInGymBox({}, 'upiId', 'first@okhdfc', 'first@okhdfcx');
    expect(one).toEqual({ upiId: { was: 'first@okhdfc', now: 'first@okhdfcx' } });
    const back = typeInGymBox(one, 'upiId', 'first@okhdfcx', 'first@okhdfc');
    expect(back).toEqual({});
    expect(gymTexts(NEWER, back).upiId).toBe('second@okaxis');
  });

  it('sends only what was changed, tidied as before', () => {
    const type = (...boxes: [keyof TypedGym, string][]) => boxes.reduce<TypedGym>((t, [k, v]) => typeInGymBox(t, k, SAVED[k], v), {});
    expect(gymTextsPatch(SAVED, {})).toEqual({});
    expect(gymTextsPatch(SAVED, type(['address', 'New street']))).toEqual({ address: 'New street' });
    // An extra space is no change.
    expect(gymTextsPatch(NEWER, type(['upiId', 'first@okhdfc ']))).toEqual({});
    // A box emptied on purpose is sent as empty.
    expect(gymTextsPatch(SAVED, type(['upiId', ''], ['address', ' ']))).toEqual({ upiId: null, address: null });
    expect(gymTextsPatch(SAVED, type(['name', ' Shakti '], ['gstin', '08aabcu9603r1zn'], ['upiId', 'My Gym@OKSBI']))).toEqual({
      name: 'Shakti',
      gstin: '08AABCU9603R1ZN',
      upiId: 'mygym@oksbi',
    });
  });

  it('after a save the saved boxes follow the gym; a text typed during the save stays', () => {
    const sent = { name: 'Shakti Gym', address: 'New street', gstin: '', upiId: 'mine@oksbi' };
    const typed: TypedGym = { address: { was: 'First street', now: 'New street' }, upiId: { was: 'first@okhdfc', now: 'mine@oksbi2' } };
    expect(gymBoxesSaved(typed, sent)).toEqual({ upiId: { was: 'mine@oksbi', now: 'mine@oksbi2' } });
  });

  it('the first text typed back while the save runs is a change again', () => {
    const typed = typeInGymBox({}, 'upiId', 'a@ok', 'b@ok');
    const sent = { ...gymTexts(SAVED, typed) };
    const back = typeInGymBox(gymBoxesTried(typed, sent), 'upiId', 'b@ok', 'a@ok');
    const after = { ...SAVED, upiId: 'b@ok' };
    // The page can draw the new record before the save says it is done, or after.
    for (const kept of [gymBoxesSaved(gymBoxesLanded(back, after), sent), gymBoxesLanded(gymBoxesSaved(back, sent), after)]) {
      expect(gymTexts(after, kept).upiId).toBe('a@ok');
      expect(gymTextsPatch(after, kept)).toEqual({ upiId: 'a@ok' });
    }
  });

  it('an error, then the first text typed back: the box keeps it, and the next save sends it', () => {
    const before = { ...SAVED, upiId: 'a@ok' };
    const typed = typeInGymBox({}, 'upiId', 'a@ok', 'B@ok');
    const failed = gymBoxesTried(typed, gymTexts(before, typed));
    const back = typeInGymBox(failed, 'upiId', 'B@ok', 'a@ok');
    expect(gymTexts(before, back).upiId).toBe('a@ok');
    // The first save arrives by itself.
    const after = { ...before, upiId: 'b@ok' };
    expect(gymTextsPatch(after, gymBoxesLanded(back, after))).toEqual({ upiId: 'a@ok' });
    // A second tap with a third text, and then the first text typed back: the same.
    const third = typeInGymBox(failed, 'upiId', 'B@ok', 'c@ok');
    const again = typeInGymBox(gymBoxesLanded(gymBoxesTried(third, gymTexts(before, third)), after), 'upiId', 'c@ok', 'a@ok');
    expect(gymTextsPatch(after, again)).toEqual({ upiId: 'a@ok' });
    // Another device saved another text: the box follows the gym.
    expect(gymBoxesLanded(back, { ...before, upiId: 'other@ok' })).toEqual({});
  });

  it('a save with a late answer: the box follows the gym again', () => {
    const typed = typeInGymBox(typeInGymBox({}, 'upiId', 'start@ok', 'First@okhdfc '), 'address', 'First street', 'New street');
    const landed = gymBoxesLanded(typed, SAVED);
    expect(landed).toEqual({ address: { was: 'First street', now: 'New street' } });
    expect(gymTexts(NEWER, landed).upiId).toBe('second@okaxis');
    expect(gymTextsPatch(NEWER, landed)).toEqual({ address: 'New street' });
  });

  it('another branch under the page is another form', () => {
    expect(gymFormKey({ gymId: 'g1', createdAt: 1 })).not.toBe(gymFormKey({ gymId: 'g2', createdAt: 1 }));
  });
});

describe('R-1204 the gym phone and its WhatsApp switch (Settings and the set-up step)', () => {
  const saved = { phone: '98290 11111', whatsApp: true };
  it('nobody changed the number: it shows the newest saved one', () => {
    const shown = gymPhoneShown(GYM_PHONE_UNTOUCHED, saved);
    expect(shown).toEqual({ phone: '98290 11111', was: '98290 11111', whatsApp: true, touched: false });
    expect(gymPhonePatch(shown)).toEqual({});
    expect(gymPhoneShown(shown, { phone: '98290 22222', whatsApp: false })).toMatchObject({ phone: '98290 22222', whatsApp: false });
  });

  it('only the switch was touched: only the switch is sent', () => {
    const d = { ...gymPhoneShown(GYM_PHONE_UNTOUCHED, saved), whatsApp: false, touched: true };
    expect(gymPhonePatch(gymPhoneShown(d, { phone: '98290 22222', whatsApp: true }))).toEqual({ phoneWhatsApp: false });
  });

  it('only the number was changed: the switch stays unset; both changed: both are sent; emptied: sent as none', () => {
    const d = { ...gymPhoneShown(GYM_PHONE_UNTOUCHED, saved), phone: '98290 33333' };
    expect(gymPhonePatch(gymPhoneShown(d, { phone: '98290 22222', whatsApp: true }))).toEqual({ phone: '98290 33333' });
    expect(gymPhonePatch({ ...d, whatsApp: false, touched: true })).toEqual({ phone: '98290 33333', phoneWhatsApp: false });
    expect(gymPhonePatch({ ...d, phone: '' })).toEqual({ phone: null });
  });

  it('after a save the number follows again; a number typed during the save stays and is sent next time', () => {
    const sent = { phone: '98290 33333', was: '98290 11111', whatsApp: false, touched: true };
    expect(gymPhonePatch(gymPhoneSaved(sent, sent))).toEqual({});
    expect(gymPhonePatch(gymPhoneSaved({ ...sent, phone: '98290 44444' }, sent))).toEqual({ phone: '98290 44444' });
    // The first number typed back while the save ran.
    expect(gymPhonePatch(gymPhoneSaved({ ...sent, phone: '98290 11111' }, sent))).toEqual({ phone: '98290 11111' });
  });

  it('a save with a late answer: number and switch follow the gym again', () => {
    const typed = { phone: '98290 33333', was: '98290 11111', whatsApp: true, touched: true };
    const landed = gymPhoneLanded(typed, { phone: '98290 33333', own: true });
    expect(gymPhonePatch(landed)).toEqual({});
    expect(gymPhoneShown(landed, { phone: '98290 22222', whatsApp: false })).toMatchObject({ phone: '98290 22222', whatsApp: false });
    // Another number or another choice is saved: what was typed here stays.
    expect(gymPhoneLanded(typed, { phone: '98290 22222', own: false })).toEqual(typed);
  });

  it('a saved +91 number can be written another way; a newer saved number shows again', () => {
    const d = { phone: '9829011111', was: '+91 98290 11111', whatsApp: false, touched: false };
    expect(gymPhonePatch(d)).toEqual({ phone: '9829011111' });
    expect(gymPhonePatch(gymPhoneLanded(d, { phone: '98290 22222', own: null }))).toEqual({});
    // Another device saved only the switch: what was typed stays.
    expect(gymPhonePatch(gymPhoneLanded(d, { phone: '+91 98290 11111', own: true }))).toEqual({ phone: '9829011111' });
  });

  it('an error, then the first number typed back: the box keeps it, and the next save sends it', () => {
    const typed = { ...gymPhoneShown(GYM_PHONE_UNTOUCHED, saved), phone: '98290 33333' };
    const back = { ...gymPhoneShown(gymPhoneTried(typed, typed), saved), phone: '98290 11111' };
    expect(gymPhoneShown(back, saved).phone).toBe('98290 11111');
    // The first save arrives by itself.
    const after = { phone: '98290 33333', whatsApp: true };
    const shown = gymPhoneShown(gymPhoneLanded(back, { phone: after.phone, own: null }), after);
    expect(gymPhonePatch(shown)).toEqual({ phone: '98290 11111' });
    expect(gymPhonePatch(gymPhoneSaved(shown, shown))).toEqual({});
    // Another device saved another number: the box follows the gym.
    const other = { phone: '98290 22222', whatsApp: true };
    expect(gymPhoneShown(gymPhoneLanded(back, { phone: other.phone, own: null }), other)).toMatchObject({ phone: '98290 22222', was: '98290 22222' });
  });
});

const MONTHLY: Plan = {
  id: 'p1', gymId: 'g1', name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150_000, joiningFeeP: 0,
  description: null, active: true, sortOrder: 1, createdAt: 1, updatedAt: 1,
};
/** What the Edit plan form makes of its boxes when only `over` was changed. */
const form = (p: Plan, over: Partial<PlanDraft> = {}): PlanDraft => ({
  name: p.name, durationUnit: p.durationUnit, durationCount: p.durationCount, priceP: p.priceP, joiningFeeP: p.joiningFeeP,
  description: p.description, active: p.active, sortOrder: p.sortOrder, ptSessions: p.ptSessions ?? null, trainer: p.trainer ?? null, ...over,
});

describe('R-1204 Edit plan: only what was changed', () => {
  it('one detail, or none', () => {
    expect(planEditPatch(MONTHLY, form(MONTHLY))).toEqual({});
    expect(planEditPatch(MONTHLY, form(MONTHLY, { description: 'Gym floor only' }))).toEqual({ description: 'Gym floor only' });
    expect(planEditPatch(MONTHLY, form(MONTHLY, { priceP: 160_000 }))).toEqual({ priceP: 160_000 });
    expect(planEditPatch(MONTHLY, form(MONTHLY, { joiningFeeP: 50_000, active: false }))).toEqual({ joiningFeeP: 50_000, active: false });
    // Spaces at the ends of a saved name are no change.
    expect(planEditPatch({ ...MONTHLY, name: 'Monthly ' }, form(MONTHLY))).toEqual({});
  });

  it('an error, then the first price typed back: the next save sends the price that the form shows', () => {
    const failed = Object.keys(planEditPatch(MONTHLY, form(MONTHLY, { priceP: 160_000 }))) as (keyof PlanDraft)[];
    expect(planEditPatch(MONTHLY, form(MONTHLY), failed)).toEqual({ priceP: 150_000 });
    expect(planEditPatch(MONTHLY, form(MONTHLY, { active: false }), failed)).toEqual({ priceP: 150_000, active: false });
  });

  it('the number and the unit of the length go together', () => {
    expect(planEditPatch(MONTHLY, form(MONTHLY, { durationCount: 3 }))).toEqual({ durationCount: 3, durationUnit: 'month' });
    expect(planEditPatch(MONTHLY, form(MONTHLY, { durationUnit: 'day' }))).toEqual({ durationCount: 1, durationUnit: 'day' });
  });

  it('PT switched on or off takes the trainer with it; while it stays on, sessions and trainer are two details', () => {
    const pt: Plan = { ...MONTHLY, ptSessions: 12, trainer: 'Rohit' };
    expect(planEditPatch(pt, form(pt))).toEqual({});
    expect(planEditPatch(pt, form(pt, { ptSessions: null, trainer: null }))).toEqual({ ptSessions: null, trainer: null });
    expect(planEditPatch({ ...pt, trainer: null }, form(pt, { ptSessions: null, trainer: null }))).toEqual({ ptSessions: null, trainer: null });
    expect(planEditPatch(MONTHLY, form(MONTHLY, { ptSessions: 12 }))).toEqual({ ptSessions: 12, trainer: null });
    expect(planEditPatch(pt, form(pt, { trainer: 'Amit' }))).toEqual({ trainer: 'Amit' });
    expect(planEditPatch(pt, form(pt, { ptSessions: 20 }))).toEqual({ ptSessions: 20 });
  });

  it('ownChanges: a group goes as one, the rest by itself', () => {
    expect(ownChanges({ a: 1, b: 1, c: 1 }, { a: 2, b: 1, c: 1 }, [['a', 'b']])).toEqual({ a: 2, b: 1 });
    expect(ownChanges({ a: 1, b: 1, c: 1 }, { a: 1, b: 1, c: 2 }, [['a', 'b']])).toEqual({ c: 2 });
  });
});

/** crm_pull / crm_push: one version for each push, STALE when the desk has not read the newest one. */
class Server implements CrmCloudApi {
  version = 0;
  rows = new Map<string, { r: CrmRecord; ver: number }>();
  pushes = 0;
  refused = 0;
  gym = { gymId: 'g1', name: 'Shakti Gym', joinCode: 'ABC123', createdAt: 1 };
  async pull(_key: string, since: number): Promise<PullResult> {
    const records = [...this.rows.values()].filter((x) => x.ver > since).map((x) => JSON.parse(JSON.stringify(x.r)) as CrmRecord);
    return { version: this.version, gym: { ...this.gym }, records };
  }
  async push(_key: string, base: number, records: CrmRecord[]): Promise<number> {
    if (base !== this.version) {
      this.refused += 1;
      throw new Error('STALE');
    }
    this.version += 1;
    this.pushes += 1;
    for (const r of records) {
      this.rows.set(`${r.k}:${r.id}`, { r: JSON.parse(JSON.stringify(r)) as CrmRecord, ver: this.version });
      // The server copies the gym's name to the name the member app shows.
      if (r.k === 'gym') this.gym.name = (r.d as { name: string }).name;
    }
    return this.version;
  }
  one = <T>(key: string) => this.rows.get(key)!.r.d as T;
}
const device = (server: Server, key: string) => new CloudCrmData(key, server, { now: () => 10_000, today: () => '2026-10-24', wait: async () => undefined });

/** Two devices of one gym: A opens its forms, B saves, then A saves. `reads`: A reads the gym again before its save. */
async function twoDevices(reads: boolean) {
  const server = new Server();
  const a = device(server, 'a');
  const b = device(server, 'b');
  await a.updateGym({ phone: '98290 11111', address: 'First street', upiId: 'first@okhdfc' });
  await a.createPlan(form(MONTHLY));
  const opened = await a.load();
  await b.load();
  const plan = opened.plans[0]!;
  await b.updateGym({ upiId: 'second@okaxis', phone: '98290 22222', name: 'Shakti Gym Jaipur' });
  await b.updatePlan(plan.id, { priceP: 200_000, joiningFeeP: 50_000 });
  if (reads) await a.refresh();
  const now = await a.load();
  return { server, a, plan, now, gym: () => server.one<GymRecord>('gym:gym'), saved: () => server.one<Plan>(`plan:${plan.id}`) };
}

describe.each([['with a read in between', true], ['with no read in between', false]])('R-1204 two devices save one after the other, %s', (_when, reads) => {
  it('Gym details: the record has what each device changed', async () => {
    const { server, a, now, gym } = await twoDevices(reads);
    const texts = gymDetailsForm(now.gym);
    const typed = typeInGymBox({}, 'address', texts.address, 'New street');
    const phone = gymPhoneShown(GYM_PHONE_UNTOUCHED, { phone: texts.phone, whatsApp: false });
    await a.updateGym({ ...gymTextsPatch(texts, typed), ...gymPhonePatch(phone) });
    expect(gym()).toMatchObject({ upiId: 'second@okaxis', phone: '98290 22222', name: 'Shakti Gym Jaipur', address: 'New street' });
    expect(server.refused).toBe(reads ? 0 : 1);
  });

  it('Edit plan: the plan has what each device changed', async () => {
    const { a, plan, saved } = await twoDevices(reads);
    await a.updatePlan(plan.id, planEditPatch(plan, form(plan, { description: 'Gym floor only' })));
    expect(saved()).toMatchObject({ priceP: 200_000, joiningFeeP: 50_000, description: 'Gym floor only', name: 'Monthly' });
  });

  it('the same box on both: the newer save counts', async () => {
    const { a, now, plan, gym, saved } = await twoDevices(reads);
    const texts = gymDetailsForm(now.gym);
    await a.updateGym(gymTextsPatch(texts, typeInGymBox({}, 'upiId', texts.upiId, 'mine@oksbi')));
    await a.updatePlan(plan.id, planEditPatch(plan, form(plan, { priceP: 160_000 })));
    expect(gym()).toMatchObject({ upiId: 'mine@oksbi', phone: '98290 22222' });
    expect(saved()).toMatchObject({ priceP: 160_000, joiningFeeP: 50_000 });
  });

  it('nothing changed: nothing is sent', async () => {
    const { server, a, now, plan } = await twoDevices(reads);
    const before = server.pushes;
    await a.updateGym(gymTextsPatch(gymDetailsForm(now.gym), {}));
    expect(planEditPatch(plan, form(plan))).toEqual({});
    expect(server.pushes).toBe(before);
  });
});

it('R-1204 the number, then the switch: the record is whole and has both', async () => {
  const { a, gym } = await twoDevices(true);
  const before = gym();
  await a.updateGym({ phone: '98290 55555' });
  await a.updateGym({ phoneWhatsApp: true });
  expect(gym()).toEqual({ ...before, phone: '98290 55555', phoneWhatsApp: true });
  expect(gym()).toMatchObject({ name: 'Shakti Gym Jaipur', address: 'First street', upiId: 'second@okaxis' });
});

it('R-1204 a wrong price alone is still refused', async () => {
  const { a, plan } = await twoDevices(true);
  await expect(a.updatePlan(plan.id, { priceP: -1 })).rejects.toThrow('The price must be zero or more');
});
