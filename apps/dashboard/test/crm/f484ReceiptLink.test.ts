/**
 * F484 (openspec/changes/receipt-link-on-whatsapp): "Send on WhatsApp" sends a short message with a private link to the
 * receipt. (a) the message, one case per scenario of specs/receipt-message with the whole text; (c) the six states of the
 * desk's button (design D11) and when the hook asks; (d) the desk's 4 lines in Hinglish. Part (b), the page's own logic,
 * comes with the page (task 3.5).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { translate } from '../../src/crm/lang/lang';
import { journeyDone } from '../../src/crm/logic/memberJourney';
import { receiptLinkMessage, receiptMessage } from '../../src/crm/logic/whatsapp';
import { receiptLinkUrl, whatsAppHref } from '../../src/crm/shop/invite';
import type { Membership, Payment } from '../../src/crm/types';
import { ReceiptSend, type ReceiptSendProps } from '../../src/crm/ui/ReceiptSend';
import { askOnce, followLink, keptLink, nextLinkState, RECEIPT_SEND_WORDS, sendLine, type LinkEvent, type LinkState } from '../../src/crm/ui/useReceiptLink';
import { makeMember, makeMembership, makePayment } from './fixtures';

/** What the hook says while a button is drawn (the drawing test of part c); everything else of that file is the real one. */
const hook = vi.hoisted(() => ({ state: { kind: 'none' } as unknown, asked: [] as unknown[] }));
vi.mock('../../src/crm/ui/useReceiptLink', async (real) => ({
  ...(await real<typeof import('../../src/crm/ui/useReceiptLink')>()),
  useReceiptLink: (o: unknown) => {
    hook.asked.push(o);
    return hook.state;
  },
}));

const TICKET = '0123456789abcdef'.repeat(3);
const link = { url: receiptLinkUrl(TICKET), endsOn: '2027-03-18' };
const noUpi = { name: 'Iron Temple', upiId: null as string | null };
const upiGym = { ...noUpi, upiId: 'iron@okhdfc' };

const plan = (o: Partial<Membership> = {}) =>
  makeMembership({ id: 'ms1', memberId: 'm1', planName: 'Monthly', priceP: 120_000, listPriceP: 120_000, joiningFeeP: 50_000, startsOn: '2026-12-19', endsOn: '2027-01-18', notes: null, ...o });
const paid = (amountP: number, o: Partial<Payment> = {}) =>
  makePayment({ id: 'p1', memberId: 'm1', membershipId: 'ms1', amountP, method: 'upi', paidOn: '2026-12-19', receiptNo: '2026-27/0042', collectedByName: 'Ramesh', ...o });

/** The whole message for one payment on `m`; `olderP` is what Sita owes on other plans. */
function message(m: Membership | null, p: Payment, olderP = 0, g = upiGym): string {
  const own = m && !m.cancelled ? Math.max(0, m.priceP + m.joiningFeeP - p.amountP) : 0;
  return receiptLinkMessage(p, 'Sita Devi', g, own + olderP, { membership: m, memberPayments: [p] }, link);
}
const text = (...lines: string[]) => lines.join('\n');
const first = (amount: string) => `Hi Sita, we received your ${amount} on 19 Dec 2026 (UPI). Receipt no. 2026-27/0042.`;
const YOUR_PLAN = 'Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027.';
const END = [
  `Open your full receipt here: https://app.mettleup.fit/r#${TICKET}`,
  'Anyone with this link can see your receipt, so keep it private. It works until 18 Mar 2027.',
  'Thank you!',
  '– Iron Temple',
];

describe('F484 (a): the short message with the link', () => {
  it('a part payment at a gym with a UPI ID (his reported case)', () => {
    expect(message(plan(), paid(100_000))).toBe(text(first('₹1,000'), YOUR_PLAN, '₹700 is still due on this plan. You can pay it by UPI when you open the receipt.', ...END));
  });

  it('paid in full: no line about money that is due; paid too much: neither', () => {
    expect(message(plan(), paid(170_000))).toBe(text(first('₹1,700'), YOUR_PLAN, ...END));
    expect(message(plan(), paid(200_000))).toBe(text(first('₹2,000'), YOUR_PLAN, ...END));
  });

  it('no UPI ID, or one that cannot be used: no word about UPI', () => {
    const want = text(first('₹1,000'), YOUR_PLAN, '₹700 is still due on this plan.', 'Other dues: ₹800. You can pay this at the front desk.', ...END);
    expect(message(plan(), paid(100_000), 80_000, noUpi)).toBe(want);
    expect(message(plan(), paid(100_000), 80_000, { ...noUpi, upiId: 'not a upi id' })).toBe(want);
  });

  it('older dues: this plan and the rest apart, also when this plan is paid', () => {
    const other = 'Other dues: ₹800. You can pay this at the front desk, or by UPI to iron@okhdfc.';
    expect(message(plan(), paid(100_000), 80_000)).toBe(
      text(first('₹1,000'), YOUR_PLAN, '₹700 is still due on this plan. You can pay it by UPI when you open the receipt.', other, ...END),
    );
    expect(message(plan(), paid(170_000), 80_000)).toBe(text(first('₹1,700'), YOUR_PLAN, other, ...END));
  });

  it('free days, a PT pack, an imported plan, a cancelled plan, no plan', () => {
    const free = plan({ endsOn: '2027-01-25', notes: '+7 days (Gift - extra days): 2027-01-18 -> 2027-01-25' });
    expect(message(free, paid(170_000))).toBe(text(first('₹1,700'), `${YOUR_PLAN} It now ends on 25 Jan 2027.`, ...END));
    const pt = plan({ planName: 'PT 12 sessions', ptSessions: 12, joiningFeeP: 0, endsOn: '2027-02-18' });
    expect(message(pt, paid(120_000))).toBe(text(first('₹1,200'), 'Your PT pack: PT 12 sessions, 19 Dec 2026 to 18 Feb 2027.', ...END));
    const imported = plan({ planName: 'Imported plan', joiningFeeP: 0 });
    expect(message(imported, paid(120_000))).toBe(text(first('₹1,200'), 'Your plan: 19 Dec 2026 to 18 Jan 2027.', ...END));
    const cancelled = plan({ cancelled: true });
    expect(message(cancelled, paid(100_000))).toBe(text(first('₹1,000'), 'This plan was cancelled.', ...END));
    expect(message(cancelled, paid(100_000), 80_000, noUpi)).toBe(
      text(first('₹1,000'), 'This plan was cancelled.', 'Other dues: ₹800. You can pay this at the front desk.', ...END),
    );
    const loose = paid(100_000, { membershipId: null });
    expect(message(null, loose)).toBe(text(first('₹1,000'), ...END));
    expect(message(null, loose, 50_000)).toBe(text(first('₹1,000'), '₹500 is still due. You can pay this at the front desk, or by UPI to iron@okhdfc.', ...END));
    expect(message(null, loose, 50_000, noUpi)).toBe(text(first('₹1,000'), '₹500 is still due. You can pay this at the front desk.', ...END));
  });

  it('never a upi:// address, never who took the money, exactly one web address', () => {
    for (const m of [plan(), plan({ cancelled: true }), null]) {
      const words = message(m, paid(100_000, m ? {} : { membershipId: null }), 80_000);
      expect(words).not.toContain('upi://');
      expect(words).not.toContain('Received by');
      expect(words).not.toContain('Ramesh');
      expect(words.match(/https?:\/\//g)).toEqual(['https://']);
    }
  });

  it('the same from every device: the WhatsApp address keeps the whole text, the # before the secret, ₹ and + included', () => {
    const words = message(plan({ planName: 'Gym + PT & steam #1' }), paid(100_000), 80_000);
    const href = whatsAppHref(words, '+919000117701');
    expect(href.startsWith('https://wa.me/919000117701?text=')).toBe(true);
    expect(href).toContain(`%23${TICKET}`);
    expect(href).not.toContain('#');
    expect(new URL(href).searchParams.get('text')).toBe(words);
    expect(words).toContain('Your plan: Gym + PT & steam #1, ');
  });

  it('the address holds nothing but the secret', () => {
    expect(receiptLinkUrl(TICKET)).toBe(`https://app.mettleup.fit/r#${TICKET}`);
  });

  it('the "Saved" step has the same short message, and none when no money was taken', () => {
    const member = makeMember({ id: 'm1', fullName: 'Sita Devi' });
    const [m, p] = [plan(), paid(100_000)];
    const done = journeyDone({ member, sold: { membership: m, payment: p } }, upiGym, 70_000, [p]);
    expect(done.linkMessage!(link)).toBe(message(m, p));
    // Still works: with no link the plain message of F455.
    expect(done.message).toBe(receiptMessage(p, 'Sita Devi', upiGym, 70_000, { membership: m, memberPayments: [p] }));
    expect(journeyDone({ member, sold: { membership: m, payment: null } }, upiGym).linkMessage).toBeNull();
    expect(journeyDone({ member, sold: null }, upiGym).linkMessage).toBeNull();
  });
});

const OK = { ok: true, ticket: TICKET, endsOn: '2027-03-18' };
const READY: LinkState = { kind: 'ready', link };
const look = (o: Partial<Extract<LinkEvent, { type: 'look' }>> = {}): LinkEvent => ({ type: 'look', server: true, waiting: false, kept: null, ...o });
const answer = (a: unknown): LinkEvent => ({ type: 'answer', answer: a });
const MAKING: LinkState = { kind: 'making' };

describe('F484 (c): the states of the button (design D11)', () => {
  it('none: no online gym, no internet, the database step is not live, or no link will come', () => {
    expect(nextLinkState(null, look({ server: false }))).toEqual({ kind: 'none' });
    // Also over a link that is there and a record that waits: "Saved" with no internet has no new line.
    expect(nextLinkState(READY, look({ server: false, waiting: true, kept: link }))).toEqual({ kind: 'none' });
    expect(nextLinkState(MAKING, { type: 'failed', error: { code: 'PGRST202', message: 'Could not find the function' } })).toEqual({ kind: 'none' });
    for (const error of ['TOO_MANY', 'NO_MEMBER']) expect(nextLinkState(MAKING, answer({ error })), error).toEqual({ kind: 'none' });
  });

  it('making: the first call runs; after 4 seconds the button sends the plain message', () => {
    expect(nextLinkState(null, look())).toEqual(MAKING);
    expect(nextLinkState(MAKING, look())).toEqual(MAKING);
    expect(nextLinkState(MAKING, { type: 'slow' })).toEqual({ kind: 'text' });
  });

  it('ready: a link came, also a late one; a kept one is used at once; the 4 seconds change nothing', () => {
    for (const s of [MAKING, { kind: 'text' } as const]) expect(nextLinkState(s, answer(OK))).toEqual(READY);
    expect(nextLinkState(null, look({ kept: link }))).toEqual(READY);
    expect(nextLinkState(READY, { type: 'slow' })).toEqual(READY);
  });

  it('text: an error, a record that still waits, or an answer nobody knows', () => {
    expect(nextLinkState(MAKING, { type: 'failed', error: new Error('timed out') })).toEqual({ kind: 'text' });
    expect(nextLinkState(null, look({ waiting: true }))).toEqual({ kind: 'text' });
    // A number changed here that is not sent yet: a link made earlier for that number may not open.
    expect(nextLinkState(READY, look({ waiting: true, kept: link }))).toEqual({ kind: 'text' });
    const odd = [{ error: 'NOT_SAVED' }, { error: 'SOMETHING_NEW' }, {}, null, 'ok', { ok: true }, { ...OK, ticket: 'short' }, { ...OK, ticket: `${TICKET}\n` }, { ...OK, endsOn: 'soon' }, { ...OK, ok: 'yes' }];
    for (const a of odd) expect(nextLinkState(MAKING, answer(a)), JSON.stringify(a)).toEqual({ kind: 'text' });
  });

  it('gone: another desk cancelled the receipt; moved: the number on this screen is an old one; both stay', () => {
    expect(nextLinkState(MAKING, answer({ error: 'CANCELLED' }))).toEqual({ kind: 'gone' });
    expect(nextLinkState(MAKING, answer({ error: 'PHONE_CHANGED' }))).toEqual({ kind: 'moved' });
    for (const kind of ['gone', 'moved', 'none'] as const) {
      expect(nextLinkState({ kind }, { type: 'slow' })).toEqual({ kind });
      expect(nextLinkState({ kind }, look())).toEqual({ kind });
    }
    // Neither a dropped internet nor a waiting record may bring the button back over them: it would send the plain message
    // to the old number, or a cancelled receipt.
    for (const kind of ['gone', 'moved'] as const) {
      expect(nextLinkState({ kind }, look({ waiting: true, kept: link }))).toEqual({ kind });
      expect(nextLinkState({ kind }, look({ server: false }))).toEqual({ kind });
    }
  });
});

describe('F484 (c): when the desk asks for the link', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** Follows one receipt; `answers` in order (an Error is thrown), then never an answer again. */
  function desk(answers: unknown[]) {
    const seen: string[] = [];
    let state: LinkState = MAKING;
    const ask = vi.fn(async () => {
      if (!answers.length) return new Promise(() => {});
      const a = answers.shift();
      if (a instanceof Error) throw a;
      return a;
    });
    const moved = vi.fn();
    const stop = followLink({ ask, moved, put: (e) => void seen.push((state = nextLinkState(state, e)).kind) });
    return { ask, moved, stop, seen, state: () => state };
  }

  it('no answer: plain text after 4 seconds, not before', async () => {
    const d = desk([]);
    await vi.advanceTimersByTimeAsync(3_900);
    expect(d.seen).toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(d.state()).toEqual({ kind: 'text' });
  });

  it('an error: asks again every 15 seconds, 4 times at most', async () => {
    const d = desk(Array.from({ length: 9 }, () => new Error('no answer')));
    await vi.advanceTimersByTimeAsync(0);
    expect(d.state()).toEqual({ kind: 'text' });
    await vi.advanceTimersByTimeAsync(14_900);
    expect(d.ask).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(d.ask).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(d.ask).toHaveBeenCalledTimes(5);
  });

  it('a link on the second ask is used, and nothing is asked after it', async () => {
    const d = desk([{ error: 'NOT_SAVED' }, OK, OK]);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(d.state()).toEqual(READY);
    expect(d.ask).toHaveBeenCalledTimes(2);
  });

  it('a changed number: the store is refreshed once and the old number is never asked for again; cancelled: no more asking', async () => {
    const d = desk([{ error: 'PHONE_CHANGED' }, OK]);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(d.state()).toEqual({ kind: 'moved' });
    expect([d.moved.mock.calls.length, d.ask.mock.calls.length]).toEqual([1, 1]);
    const c = desk([{ error: 'CANCELLED' }, OK]);
    await vi.advanceTimersByTimeAsync(300_000);
    expect([c.state().kind, c.moved.mock.calls.length, c.ask.mock.calls.length]).toEqual(['gone', 0, 1]);
  });

  it('the desk leaves the screen: a late answer changes nothing and nothing is asked again', async () => {
    const d = desk([new Error('no answer'), OK]);
    d.stop();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(d.seen).toEqual([]);
    expect(d.ask).toHaveBeenCalledTimes(1);
  });

  it('opening the same receipt twice makes one link, also while the first call still runs; another number makes its own', async () => {
    const make = vi.fn(async () => OK);
    await Promise.all([askOnce('g1:p1:+919000117701', make), askOnce('g1:p1:+919000117701', make)]);
    expect(make).toHaveBeenCalledTimes(1);
    expect(keptLink('g1:p1:+919000117701', '2026-12-19')).toEqual(link);
    expect(keptLink('g1:p1:+919000117701', '2027-03-18')).toEqual(link);
    expect(keptLink('g1:p1:+919000117701', '2027-03-19')).toBeNull();
    expect(keptLink('g1:p1:+919000117702', '2026-12-19')).toBeNull();
    // A refusal is not kept.
    await askOnce('g1:p2:+919000117701', async () => ({ error: 'NOT_SAVED' }));
    expect(keptLink('g1:p2:+919000117701', '2026-12-19')).toBeNull();
    await askOnce('g1:p2:+919000117701', make);
    expect(make).toHaveBeenCalledTimes(2);
  });
});

describe('F484 (c): what the desk sees in each state', () => {
  /** The button of Sita's receipt in one state, as HTML. */
  function drawn(state: LinkState, o: Partial<ReceiptSendProps> = {}): string {
    hook.state = state;
    const props: ReceiptSendProps = {
      paymentId: 'p1', memberId: 'm1', membershipId: 'ms1', memberName: 'Sita Devi', phone: '+91 90001 17701', label: 'Send on WhatsApp',
      look: 'main', text: 'the plain message', linkText: (l) => `short, ${l.url}`, ...o,
    };
    return renderToStaticMarkup(createElement(ReceiptSend, props));
  }
  const PLAIN = `href="${whatsAppHref('the plain message', '+919000117701')}"`;
  const note = (html: string) => />([^<]*)<\/p>/.exec(html)?.[1]?.replaceAll('&#x27;', "'").replaceAll('&quot;', '"') ?? null;

  it('none: the button and the message of today, and no new line', () => {
    const html = drawn({ kind: 'none' }, { testId: 'r978-joined-whatsapp', look: 'saved' });
    expect(html).toContain(PLAIN);
    expect(html).toContain('data-testid="r978-joined-whatsapp"');
    expect(note(html)).toBeNull();
  });

  it('making: a grey button that cannot be tapped, with no address and never the id of the real one', () => {
    for (const how of ['main', 'saved', 'link'] as const) {
      const html = drawn({ kind: 'making' }, { testId: 'r978-joined-whatsapp', look: how });
      expect(html).toMatch(/^<button type="button" disabled="" data-testid="f484-making"[^>]*>Making the receipt link…<\/button>$/);
    }
  });

  it('ready: the short message to the number of this screen, and who can open the link; text: the plain one', () => {
    const ready = drawn(READY);
    expect(ready).toContain(`href="${whatsAppHref(`short, ${link.url}`, '+919000117701')}"`);
    expect(ready).toContain('class="no-print" data-testid="f484-send-note"');
    expect(note(ready)).toContain('This sends Sita a short message');
    expect(ready).not.toContain('plain');
    const late = drawn({ kind: 'text' });
    expect(late).toContain(PLAIN);
    expect(note(late)).toBe(RECEIPT_SEND_WORDS.text);
  });

  it('gone: nothing at all; moved: only its line; no usable number: nothing', () => {
    expect(drawn({ kind: 'gone' })).toBe('');
    const html = drawn({ kind: 'moved' });
    expect(html).not.toContain('<a');
    expect(html).not.toContain('<button');
    expect(note(html)).toContain('and then "Send on WhatsApp" comes back.');
    for (const phone of [null, '', '12345']) for (const s of [READY, { kind: 'moved' } as const]) expect(drawn(s, { phone }), String(phone)).toBe('');
  });

  it('the number that is asked for is the number in the WhatsApp address', () => {
    hook.asked = [];
    expect(drawn(READY, { phone: '+919000117702' })).toContain('https://wa.me/919000117702?');
    expect(hook.asked).toEqual([{ paymentId: 'p1', memberId: 'm1', membershipId: 'ms1', phone: '+919000117702' }]);
  });
});

describe("F484 (d): the desk's lines", () => {
  /** The line as the desk reads it. */
  const reads = (lang: 'en' | 'hinglish', state: LinkState, name: string, label: string) => {
    const l = sendLine(state, name, label);
    return l && translate(lang, l.words, l.values);
  };

  it('the words of design D11', () => {
    expect(RECEIPT_SEND_WORDS).toEqual({
      making: 'Making the receipt link…',
      ready: 'This sends {name} a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until {day}.',
      readyNoName: 'This sends the member a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until {day}.',
      text: 'The receipt link is not ready yet. Wait a few seconds for it, or tap the button now to send the receipt as plain text.',
      moved: 'This member\'s mobile number was just changed. The new number shows here in a few seconds, and then "{label}" comes back.',
    });
    expect(reads('en', READY, 'Sita Devi', 'Send on WhatsApp')).toBe(
      'This sends Sita a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until 18 Mar 2027.',
    );
    for (const kind of ['none', 'making', 'gone'] as const) expect(reads('en', { kind }, 'Sita Devi', 'Send on WhatsApp'), kind).toBeNull();
  });

  it('a member with no name to greet (none typed, or only "Mr"): "the member", never an empty gap', () => {
    for (const name of ['', '  ', 'Mr']) {
      expect(reads('en', READY, name, 'Send on WhatsApp')).toMatch(/^This sends the member a short message with a link /);
      expect(reads('hinglish', READY, name, 'Send on WhatsApp')).toMatch(/^Member ko ek chhota message jaayega .* 18 Mar 2027 tak /);
    }
  });

  it('the line for a changed number names the button by the label it has on that screen', () => {
    const moved: LinkState = { kind: 'moved' };
    for (const label of ['Send on WhatsApp', 'Send receipt on WhatsApp']) {
      expect(reads('en', moved, 'Sita Devi', label)).toBe(
        `This member's mobile number was just changed. The new number shows here in a few seconds, and then "${label}" comes back.`,
      );
    }
    expect(reads('hinglish', moved, 'Sita Devi', 'Receipt WhatsApp par bhejiye')).toBe(
      'Is member ka mobile number abhi badla gaya hai. Naya number kuch second mein yahan dikhega, phir "Receipt WhatsApp par bhejiye" button wapas aa jaayega.',
    );
  });

  it('each one has its Hinglish, with the same values in it', () => {
    const values = (line: string) => (line.match(/\{\w+\}/g) ?? []).sort();
    expect(Object.values(RECEIPT_SEND_WORDS).map((en) => HINGLISH[en])).toEqual([
      'Receipt ka link ban raha hai…',
      '{name} ko ek chhota message jaayega jismein poori receipt ka link hai. Link se koi bhi {day} tak bina sign in receipt khol sakta hai.',
      'Member ko ek chhota message jaayega jismein poori receipt ka link hai. Link se koi bhi {day} tak bina sign in receipt khol sakta hai.',
      'Receipt ka link abhi taiyaar nahi hai. Kuch second rukiye, ya abhi button dabaiye aur receipt text mein jaayegi.',
      'Is member ka mobile number abhi badla gaya hai. Naya number kuch second mein yahan dikhega, phir "{label}" button wapas aa jaayega.',
    ]);
    for (const en of Object.values(RECEIPT_SEND_WORDS)) expect(values(HINGLISH[en] ?? ''), en).toEqual(values(en));
  });
});
