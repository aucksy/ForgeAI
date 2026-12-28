/** R-1400 (F646): in the demo, WhatsApp opens with the text only, and a call or SMS link opens nothing. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import type { Enquiry } from '../../src/crm/types';
import { demoSnapshot } from '../../src/crm/data/demo';
import { demoHref, isHeldLink, peopleNumbers } from '../../src/crm/demo/demoLinks';

const enc = encodeURIComponent;
const HINDI = 'नमस्ते & 50% + GST\nधन्यवाद';

describe('WhatsApp opens with the text only', () => {
  const rows: [string, string, string][] = [
    ['wa.me with a number and a text', `https://wa.me/919876512345?text=${enc('Hi Asha, your plan ends soon.')}`, 'Hi Asha, your plan ends soon.'],
    ['wa.me with a text and no number', `https://wa.me/?text=${enc('Join our gym')}`, 'Join our gym'],
    ['api.whatsapp.com', `https://api.whatsapp.com/send?phone=919876512345&text=${enc('Hi there')}`, 'Hi there'],
    ['web.whatsapp.com', `https://web.whatsapp.com/send?phone=919876512345&text=${enc('Hi there')}`, 'Hi there'],
    ['the whatsapp: scheme', `whatsapp://send?phone=919876512345&text=${enc('Hi there')}`, 'Hi there'],
    ['Hindi letters, "&", "+" and a line break', `https://wa.me/919876512345?text=${enc(HINDI)}`, HINDI],
    ['wa.me with a number and no text', 'https://wa.me/919876512345', 'Hello'],
    ['wa.me with a number and an empty text', 'https://wa.me/919876512345?text=', 'Hello'],
    ['a bare wa.me', 'https://wa.me/', 'Hello'],
  ];
  it.each(rows)('%s', (_name, href, text) => {
    const out = demoHref(href);
    const u = new URL(out);
    expect(u.host).toBe('wa.me');
    expect(u.pathname).toBe('/');
    expect([...u.searchParams.keys()]).toEqual(['text']);
    expect(u.searchParams.get('text')).toBe(text);
    if (text === 'Hello') expect(out).toBe('https://wa.me/?text=Hello');
    expect(demoHref(out), 'a second time gives the same').toBe(out);
  });

  it('a call or SMS address opens nothing', () => {
    expect(demoHref('tel:+919876512345')).toBe('tel:');
    expect(demoHref('sms:+919876512345')).toBe('sms:');
    expect(demoHref('tel:')).toBe('tel:');
    expect(isHeldLink('tel:')).toBe(true);
    expect(isHeldLink('sms:')).toBe(true);
    expect(isHeldLink('tel:+919876512345')).toBe(false);
    expect(isHeldLink('#/members')).toBe(false);
  });

  it.each(['mailto:help@mettleup.fit', '#/members', '/', 'https://gyms.mettleup.fit/', 'https://', ''])('%j comes back as it was', (href) => {
    expect(demoHref(href)).toBe(href);
  });

  it("with a list of the demo's numbers, only those are changed", () => {
    const isHeld = (ten: string) => ten === '9876512345';
    expect(demoHref('https://wa.me/919876512345?text=Hi', isHeld)).toBe('https://wa.me/?text=Hi');
    expect(demoHref('tel:+919876512345', isHeld)).toBe('tel:');
    expect(demoHref('sms:+919876512345', isHeld)).toBe('sms:');
    for (const other of ['https://wa.me/919000000000?text=Hi', 'tel:+919000000000', 'sms:+919000000000']) expect(demoHref(other, isHeld)).toBe(other);
  });
});

describe('the practice gym of a new owner', () => {
  const snap = demoSnapshot('2026-11-14');
  const enquiry = (phone: string) => ({ phone }) as Enquiry;
  const people = peopleNumbers({ members: snap.members, enquiries: [enquiry('+919829011111'), enquiry('')] });

  it('knows the number of each member and each enquiry, and no empty one', () => {
    expect(snap.members.length).toBeGreaterThan(100);
    for (const m of snap.members) expect(people.has(m.phone.slice(-10)), m.fullName).toBe(true);
    expect(people.has('9829011111')).toBe(true);
    expect(people.has('')).toBe(false);
    expect(people.size).toBe(new Set(snap.members.map((m) => m.phone)).size + 1);
    const one = { ...snap.members[0], emergencyPhone: '+919829022222' };
    expect([...peopleNumbers({ members: [one], enquiries: [] })]).toEqual([one.phone.slice(-10), '9829022222']);
  });

  it('changes the links of its people, and leaves the chat with MettleUp', () => {
    const isHeld = (ten: string) => people.has(ten);
    const { phone } = snap.members[0];
    expect(demoHref(`https://wa.me/${phone.slice(1)}?text=Hi`, isHeld)).toBe('https://wa.me/?text=Hi');
    expect(demoHref(`tel:${phone}`, isHeld)).toBe('tel:');
    const verify = 'https://wa.me/919000000000?text=MettleUp%20code%20123456';
    expect(demoHref(verify, isHeld)).toBe(verify);
  });

  it('is asked for one time, and is on only for the practice gym', () => {
    const read = (p: string) => readFileSync(join(__dirname, '../../src/crm', p), 'utf8');
    const app = read('CrmApp.tsx');
    expect(app.split('<PracticeGymLinks />')).toHaveLength(2);
    const at = app.indexOf('<PracticeGymLinks />');
    expect(at).toBeGreaterThan(app.indexOf('<CrmProvider key='));
    expect(at).toBeLessThan(app.indexOf('<OtherBranchHere />'));
    expect(read('demo/PracticeGymLinks.tsx')).toContain('isDemoGym(snapshot.gym) && session?.online !== true');
  });
});
