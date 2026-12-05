/**
 * Invite link + front-desk QR (14 Oct 2026): one link per gym, the WhatsApp words, and wa.me links
 * that never go to the wrong country. The app reads the same link (apps/mobile pendingInvite.ts).
 */
import { describe, expect, it } from 'vitest';

import { INVITE_GYM_FIRST, APP_LINK, appLinkMessage, firstName, inviteLink, inviteMessage, whatsAppHref } from '../../src/crm/shop/invite';
import { POSTER, qrModules } from '../../src/crm/shop/InviteScreen';

describe('invite link', () => {
  it('is the gym code under /j/ on the panel site, in capitals', () => {
    expect(inviteLink('rams01')).toBe('https://app.mettleup.fit/j/RAMS01');
    expect(inviteLink(' FORGE1 ')).toBe('https://app.mettleup.fit/j/FORGE1');
  });

  it('carries no name or number', () => {
    const msg = inviteMessage("RAM'S FITNESS CLUB", 'RAMS01', 'Rahul Sharma');
    const link = msg.split('\n').find((l) => l.startsWith('https://'));
    expect(link).toBe('https://app.mettleup.fit/j/RAMS01');
  });
});

describe('the WhatsApp message', () => {
  it('greets by first name, link on its own line, code last', () => {
    const msg = inviteMessage("RAM'S FITNESS CLUB", 'RAMS01', '  Rahul  Sharma ');
    const lines = msg.split('\n');
    expect(lines[0]).toBe('Hi Rahul!');
    expect(msg).toContain("Join RAM'S FITNESS CLUB in the MettleUp app");
    expect(lines).toContain('https://app.mettleup.fit/j/RAMS01');
    expect(lines[lines.length - 1]).toBe('Gym code: RAMS01');
  });
  it('R-782: says the app is free and never mentions the shop', () => {
    const msg = inviteMessage('Iron Temple', 'IRON01');
    expect(msg).toContain('The app is free: track your workouts, check in with your phone and send feedback to the gym.');
    expect(msg).not.toMatch(/shop/i);
  });
  // R-866 G2 (goldfish critic A1, 3 Dec 2026): "It is free" right after the gym's name reads as "the gym is free", so a
  // member could argue about fees at the desk. The line must say the APP is free, and never "It is free".
  it('R-866: says the APP is free, never a bare "It is free" after the gym name', () => {
    const msg = inviteMessage('Iron Temple', 'IRON01');
    expect(msg).toContain(
      'Join Iron Temple in the MettleUp app. The app is free: track your workouts, check in with your phone and send feedback to the gym.',
    );
    expect(msg).not.toContain('It is free');
  });

  it('works with no member name', () => {
    expect(inviteMessage('Iron Temple', 'IRON01').split('\n')[0]).toBe('Hi!');
    expect(firstName(null)).toBe('');
  });
});

// R-579: the member page's "Share app link". R-917 (owner, 5 Dec 2026, design note section 4 F): the gym's /j/ link, the
// app joins that gym first and then asks for one WhatsApp message; the code stays as the last line; words for a member
// already on the app.
describe('Share app link message (R-917: the gym link, then one WhatsApp message checks the number)', () => {
  it('a member not on the app gets the exact R-917 message: the gym link, the WhatsApp line and the code as a fallback', () => {
    expect(appLinkMessage('Shakti Gym', 'qa0002', 'Ravi Kumar', false, true)).toBe(
      [
        'Hi Ravi!',
        'Join Shakti Gym in the MettleUp app. The app is free: track your workouts, check in with your phone and send feedback to the gym.',
        '',
        'Tap to join:',
        'https://app.mettleup.fit/j/QA0002',
        '',
        'The app asks you to verify this number with one WhatsApp message.',
        '',
        'Gym code, only if the app asks for it: QA0002',
      ].join('\n'),
    );
  });

  it('never the old "Continue with your phone number" step (that button moved under "Used MettleUp before?")', () => {
    for (const onApp of [false, true]) {
      expect(appLinkMessage('Shakti Gym', 'QA0002', 'Ravi', onApp, true)).not.toMatch(/Continue with your phone number|by itself/);
    }
  });

  it('a member already on the app gets words for a new phone or a reinstall, with the same gym link and steps', () => {
    const lines = appLinkMessage('Shakti Gym', 'QA0002', 'Ravi Kumar', true, true).split('\n');
    expect(lines[1]).toBe('Here is the MettleUp app link from Shakti Gym, in case you need to install the app again or use a new phone.');
    expect(lines).toContain('https://app.mettleup.fit/j/QA0002');
    expect(lines).toContain('The app asks you to verify this number with one WhatsApp message.');
    expect(lines[lines.length - 1]).toBe('Gym code, only if the app asks for it: QA0002');
    expect(lines.join(' ')).not.toMatch(/Join Shakti Gym/);
  });

  it('says the APP is free, never a bare "It is free" after the gym name (R-866)', () => {
    const msg = appLinkMessage('Iron Temple', 'IRON01', null, false, true);
    expect(msg.split('\n')[0]).toBe('Hi!');
    expect(msg).toContain('The app is free:');
    expect(msg).not.toContain('It is free');
  });

  it('a gym that is not online yet shares the plain app link, with no code and no WhatsApp step', () => {
    expect(APP_LINK).toBe('https://app.mettleup.fit/app');
    for (const onApp of [false, true]) {
      const msg = appLinkMessage('Shakti Gym', null, 'Ravi', onApp, true);
      expect(msg.split('\n')).toContain(APP_LINK);
      expect(msg).not.toMatch(/Gym code|phone number|WhatsApp|\/j\//);
    }
  });

  it('carries no name or number in the link', () => {
    for (const onApp of [false, true]) {
      const msg = appLinkMessage('Shakti Gym', 'QA0002', 'Ravi Kumar', onApp, true);
      expect(msg.split('\n').find((l) => l.startsWith('https://'))).toBe(inviteLink('QA0002'));
    }
  });
});

describe('wa.me links', () => {
  it('goes to the member when the number has its country code', () => {
    const href = whatsAppHref('hello there', '+919876543210');
    expect(href).toBe('https://wa.me/919876543210?text=hello%20there');
  });

  it('leaves out a number without a country code instead of sending it abroad', () => {
    expect(whatsAppHref('x', '9876543210')).toBe('https://wa.me/?text=x');
    expect(whatsAppHref('x', '+91123')).toBe('https://wa.me/?text=x');
    expect(whatsAppHref('x', null)).toBe('https://wa.me/?text=x');
  });

  it('keeps line breaks and apostrophes in the message', () => {
    const href = whatsAppHref(inviteMessage("RAM'S", 'RAMS01'));
    expect(decodeURIComponent(href.split('?text=')[1])).toBe(inviteMessage("RAM'S", 'RAMS01'));
  });
});

describe('QR poster', () => {
  it('encodes the link into a scannable grid', () => {
    const q = qrModules('https://app.mettleup.fit/j/RAMS01');
    expect(q.size).toBeGreaterThanOrEqual(21);
    expect(q.path.length).toBeGreaterThan(100);
  });

  it('names the code', () => {
    expect(POSTER.codeLine('RAMS01')).toContain('RAMS01');
  });
});

// Coordinator, 5 Dec 2026: the R-917 message waits behind INVITE_GYM_FIRST until the app release that matches it.
describe('INVITE_GYM_FIRST: the old message stays on the panel until the gym-first app ships', () => {
  it('is off on main', () => {
    expect(INVITE_GYM_FIRST).toBe(false);
  });
  it('off: the old smart app link and the "Continue with your phone number" step', () => {
    expect(appLinkMessage('Shakti Gym', 'qa0002', 'Ravi Kumar', false)).toBe(
      [
        'Hi Ravi!',
        'Get the free MettleUp app from Shakti Gym to track your workouts.',
        '',
        'Tap to get the app:',
        'https://app.mettleup.fit/app',
        '',
        'Then open the app, tap "Continue with your phone number" and use this same number. The app connects you to Shakti Gym by itself.',
        '',
        'Gym code, only if the app asks for it: QA0002',
      ].join('\n'),
    );
    expect(appLinkMessage('Shakti Gym', null, 'Ravi', false)).not.toMatch(/Gym code|phone number|\/j\//);
  });
  it('on: the R-917 gym link and the WhatsApp line', () => {
    expect(appLinkMessage('Shakti Gym', 'QA0002', 'Ravi', false, true)).toContain('https://app.mettleup.fit/j/QA0002');
    expect(appLinkMessage('Shakti Gym', 'QA0002', 'Ravi', false, true)).toContain('The app asks you to verify this number with one WhatsApp message.');
  });
});
