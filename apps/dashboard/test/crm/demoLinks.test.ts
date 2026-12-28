/** R-1400 (F646): in the demo, WhatsApp opens with the text only, and a call or SMS link opens nothing. */
import { describe, expect, it } from 'vitest';

import { demoHref, isHeldLink } from '../../src/crm/demo/demoLinks';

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
