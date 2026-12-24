/**
 * R-995 (R-978 slice 1b): the 10 small differences between the built member step form and the step board the owner
 * approved on 11 Dec 2026. Pure rules only; the pictures are in e2e/r978-uat.spec.mjs.
 *  1 the Saved screen after a save, 3 the reference label per way (none for cash), 4/5 Decline words and order,
 *  6 the "Declined" chip, 10 "Change joining fee" only on a first plan, nit: the request title names the person.
 */
import { describe, expect, it } from 'vitest';

import { DECLINE_WORDS, declinePatch } from '../../src/crm/logic/decline';
import { ENQUIRY_FILTERS, filterCounts, filterEnquiries } from '../../src/crm/logic/enquiries';
import { SAVED_WORDS, savedView, type SavedLine } from '../../src/crm/logic/memberJourney';
import { formTitle, hasRealName, joiningFeeOffered, ONE_FORM_WORDS, referenceLabel } from '../../src/crm/logic/oneForm';
import type { Enquiry } from '../../src/crm/types';
import { firstStep, type FirstStepFacts, type StepKey } from '../../src/crm/ui/forms/MemberSteps';

const TODAY = '2026-12-12';
const say = (l: SavedLine | null): string | null =>
  l ? SAVED_WORDS[l.key].replace(/\{(\w+)\}/g, (_, k: string) => l.values[k] ?? `{${k}}`) : null;

let seq = 0;
function enq(over: Partial<Enquiry> = {}): Enquiry {
  seq += 1;
  return {
    id: `e${seq}`,
    gymId: 'g1',
    name: 'Neha Verma',
    phone: '+919876543210',
    interest: null,
    followUpOn: null,
    status: 'open',
    memberId: null,
    createdAt: seq,
    updatedAt: seq,
    ...over,
  };
}

describe('item 1: the Saved screen after a save', () => {
  const base = { name: 'Riya Sharma', method: 'upi' as const, online: false, dueOn: '2026-12-19', hasPayment: true };
  it('a new member paid in full: "Riya is a member now", the amount, "received, UPI", no due pill', () => {
    const v = savedView({ ...base, kind: 'member', receivedP: 200000, dueP: 0 });
    expect(say(v.title)).toBe('Riya is a member now');
    expect(v.amount).toBe('₹2,000');
    expect(v.tone).toBe('paid');
    expect(say(v.amountLine)).toBe('received, UPI');
    expect(v.duePill).toBeNull();
    expect(say(v.openPage)).toBe('Open Riya’s page');
    expect(v.receipt).toBe(true);
  });
  it('renewed, back and a sale on the page each say so', () => {
    expect(say(savedView({ ...base, kind: 'renewed', receivedP: 1, dueP: 0 }).title)).toBe('Riya’s plan is renewed');
    expect(say(savedView({ ...base, kind: 'back', receivedP: 1, dueP: 0 }).title)).toBe('Riya is back');
    expect(say(savedView({ ...base, kind: 'sold', receivedP: 1, dueP: 0 }).title)).toBe('Riya’s new plan is saved');
  });
  it('paid online says "paid online", never the way', () => {
    expect(say(savedView({ ...base, kind: 'member', online: true, receivedP: 200000, dueP: 0 }).amountLine)).toBe('paid online');
  });
  it('cash says "received, cash"; "Other" says only "received"', () => {
    expect(say(savedView({ ...base, kind: 'member', method: 'cash', receivedP: 50000, dueP: 0 }).amountLine)).toBe('received, cash');
    expect(say(savedView({ ...base, kind: 'member', method: 'other', receivedP: 50000, dueP: 0 }).amountLine)).toBe('received');
  });
  it('part paid: the pill says what is due and by when', () => {
    const v = savedView({ ...base, kind: 'member', receivedP: 100000, dueP: 100000 });
    expect(v.amount).toBe('₹1,000');
    expect(say(v.duePill)).toBe('₹1,000 due by 19 Dec');
  });
  it('nothing paid: the big amount is what they owe, "to pay by <day>", no receipt', () => {
    const v = savedView({ ...base, kind: 'member', receivedP: 0, dueP: 200000, hasPayment: false });
    expect(v.amount).toBe('₹2,000');
    expect(v.tone).toBe('due');
    expect(say(v.amountLine)).toBe('to pay by 19 Dec');
    expect(v.duePill).toBeNull();
    expect(v.receipt).toBe(false);
  });
  it('nothing paid and no pay-by day: "still due", never a blank day', () => {
    expect(say(savedView({ ...base, kind: 'member', receivedP: 0, dueP: 200000, dueOn: null, hasPayment: false }).amountLine)).toBe('still due');
    expect(say(savedView({ ...base, kind: 'member', receivedP: 5000, dueP: 200000, dueOn: null }).duePill)).toBe('₹2,000 still due');
  });
  it('a free plan with nothing owed shows no amount at all', () => {
    const v = savedView({ ...base, kind: 'member', receivedP: 0, dueP: 0, hasPayment: false });
    expect(v.amount).toBeNull();
    expect(v.amountLine).toBeNull();
  });
});

describe('item 3: the reference box names what to type, and cash has none', () => {
  it('per way', () => {
    expect(referenceLabel('upi')).toBe('UPI ref no. (optional)');
    expect(referenceLabel('card')).toBe('Card: last 4 digits (optional)');
    expect(referenceLabel('bank')).toBe('Payment number (optional)');
    expect(referenceLabel('other')).toBe('Payment number (optional)');
    expect(referenceLabel('cash')).toBeNull();
  });
});

describe('items 4 and 5: Decline words follow the board', () => {
  it('the button is "Yes, decline"; the tick names the person', () => {
    expect(DECLINE_WORDS.decline).toBe('Yes, decline');
    expect(DECLINE_WORDS.tick).toBe('I gave {amount} back to {name}');
    expect(DECLINE_WORDS.tick).not.toContain('the member');
    expect(DECLINE_WORDS.body).toBe('{name} gets a kind message. Your reason and note stay inside your team.');
  });
  it('the after-Decline screen: title, pill, the quote line and "Tell {name} on WhatsApp"', () => {
    expect(DECLINE_WORDS.doneTitle).toBe('{name}’s request is declined');
    expect(DECLINE_WORDS.gaveBackPill).toBe('{amount} given back');
    expect(DECLINE_WORDS.seesOnly).toBe('{name} sees only this:');
    expect(DECLINE_WORDS.whatsApp).toBe('Tell {name} on WhatsApp');
    expect(DECLINE_WORDS.backToRequests).toBe('Back to requests');
  });
});

describe('item 6: a declined request has its own "Declined" chip', () => {
  const declined = (): Partial<Enquiry> => declinePatch({ reason: 'Not a real request', note: null, at: 1, byName: 'Asha' });
  // The open one has a follow-up today, so it is on "Due" (an open enquiry with no follow-up date sits on "Later").
  const list = [enq({ followUpOn: TODAY }),enq({ status: 'lost' }), enq(declined()), enq(declined()), enq({ status: 'joined' })];
  it('the chip comes after "Not interested" and before "All"', () => {
    expect(ENQUIRY_FILTERS).toEqual(['due', 'later', 'joined', 'lost', 'declined', 'all']);
  });
  it('counts: Not interested keeps only people who said no themselves; All still counts everyone', () => {
    expect(filterCounts(list, TODAY)).toEqual({ due: 1, later: 0, joined: 1, lost: 1, declined: 2, all: 5 });
  });
  it('each chip lists its own people', () => {
    expect(filterEnquiries(list, 'declined', TODAY).map((e) => e.id)).toEqual([list[3].id, list[2].id]);
    expect(filterEnquiries(list, 'lost', TODAY).map((e) => e.id)).toEqual([list[1].id]);
    expect(filterEnquiries(list, 'all', TODAY)).toHaveLength(5);
  });
});

describe('item 2, owner decision 12 Dec: "Yes, this is {name}" asks once more before linking', () => {
  it('the confirm names the person and the account; the buttons say what they do', () => {
    expect(ONE_FORM_WORDS.confirmTitle).toBe('Add a plan to {name}’s account?');
    expect(ONE_FORM_WORDS.confirmBody).toBe('The plan and payment you add next go on {name}’s account ({phone}). No new member is made.');
    expect(ONE_FORM_WORDS.confirmYes).toBe('Add plan to {name}');
    expect(ONE_FORM_WORDS.confirmBack).toBe('Go back');
  });
});

describe('item 10: "Change joining fee" only on a first plan', () => {
  it('first plan yes, a renewal no', () => {
    expect(joiningFeeOffered(0)).toBe(true);
    expect(joiningFeeOffered(1)).toBe(false);
    expect(joiningFeeOffered(3)).toBe(false);
  });
});

describe('nit: a request names the person in its title', () => {
  it('"Riya’s membership request"; still a "membership request" for the older pictures', () => {
    expect(formTitle('request', 'Riya Sharma')).toBe('Riya’s membership request');
    expect(formTitle('request', '  ')).toBe('Membership request');
    expect(formTitle('add', 'Riya Sharma')).toBe('Add member');
    expect(formTitle('enquiry')).toBe('Add member');
  });
});

// R-1189 (F583, owner, 23 Dec 2026): a request opens at the first step that is not known yet.
describe('R-1189: the step a request opens at', () => {
  /** A request to pay at the desk: a verified number of nobody on the list, a name, and a plan that is sold. */
  const clean: FirstStepFacts = { request: true, verified: true, numberOk: true, nameOk: true, onList: false, locked: false, sells: true, planPicked: true };
  const cases: [string, Partial<FirstStepFacts>, StepKey][] = [
    ['pay at the desk, the plan is picked', {}, 'payment'],
    ['a new member by hand', { request: false, verified: false, numberOk: false, nameOk: false, planPicked: false }, 'number'],
    ['by hand, also when every box is known', { request: false }, 'number'],
    ['an enquiry with no verified number', { verified: false }, 'number'],
    ['a number that is not valid', { numberOk: false }, 'number'],
    ['somebody on the list has the number', { onList: true }, 'number'],
    ['somebody on the list has the number, and it is paid online', { onList: true, locked: true }, 'number'],
    ['no name', { nameOk: false }, 'name'],
    ['no name, and it is paid online', { nameOk: false, locked: true }, 'name'],
    ['paid online: the desk sees the money before it can approve', { locked: true }, 'plan'],
    ['paid online, also when the gym sells no plans', { locked: true, sells: false, planPicked: false }, 'plan'],
    ['the gym sells no plans', { sells: false, planPicked: false }, 'check'],
    ['no plan is picked, or the picked one is not sold any more', { planPicked: false }, 'plan'],
  ];
  it.each(cases)('%s', (_what, over, step) => {
    expect(firstStep({ ...clean, ...over })).toBe(step);
  });
  it('"App member", which the server writes for a person with no name, is no name', () => {
    for (const none of ['App member', ' app  member ', '', '  ', null, undefined]) expect(hasRealName(none), String(none)).toBe(false);
    for (const name of ['Asha', 'Asha Rao', 'App Membery']) expect(hasRealName(name), name).toBe(true);
    expect(firstStep({ ...clean, nameOk: hasRealName('App member') })).toBe('name');
  });
});
