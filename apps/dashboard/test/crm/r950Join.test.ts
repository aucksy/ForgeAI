/**
 * R-950 join page from the MettleUp app (owner approved the prototype 9 Dec 2026): the page's own guards, read from
 * its source. The tapped journey is e2e/r950-join-uat.spec.mjs.
 */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const page = readFileSync(new URL('../../public/join-online.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** One WORDS block (en or hi) of the page. */
function blockOf(lang: 'en' | 'hi'): string {
  const start = page.indexOf(`\n    ${lang}: {`);
  expect(start, lang).toBeGreaterThan(0);
  return page.slice(start, page.indexOf('\n    }', start));
}

const NEW_KEYS = ['firstName', 'lastName', 'firstPh', 'lastPh', 'BAD_FIRST', 'BAD_LAST', 'appAdult', 'rules', 'photoBadge', 'photoTitle', 'photoWhy', 'photoTake', 'photoPick', 'photoSkip', 'photoRemove', 'photoOnly', 'photoDeleted', 'photoBad', 'sPhoto', 'NO_HEALTH_ONE'];

describe('R-950 join page', () => {
  it('uses the approved words exactly', () => {
    for (const w of [
      "firstName: 'First name'", "lastName: 'Last name'", "firstPh: 'e.g. Rahul'", "lastPh: 'e.g. Sharma'",
      "checkedLine: '✓ Number verified: {phone}'", "appAdult: '✓ 18 or older: confirmed in the MettleUp app'",
      "rules: 'By sending, you agree to {gym}’s rules.'", "photoBadge: 'Recommended'", "photoTitle: 'Add a photo of your face'",
      "photoWhy: 'It helps the front desk recognise you.'", "photoTake: 'Take a photo'", "photoPick: 'Choose from gallery'",
      "photoSkip: 'Skip'", "photoOnly: 'Only {gym} sees your photo.'", "photoDeleted: 'If you do not join, it is deleted in 30 days.'",
      "sPhoto: 'Photo'", "payOnline: 'Pay now (UPI or card)'", "payOnlineUpi: 'Pay now by UPI'", "payDesk: 'Pay at the desk'",
      "doneClose: 'You can close this page now.'",
    ]) expect(page).toContain(w);
    expect(page).not.toContain('Number checked');
  });

  it('every new line has a Hindi twin', () => {
    const en = blockOf('en');
    const hi = blockOf('hi');
    for (const k of NEW_KEYS) {
      expect(en, `en ${k}`).toContain(` ${k}: '`);
      expect(hi, `hi ${k}`).toContain(` ${k}: '`);
    }
  });

  it('takes the app ticket off the address before anything else, and only a 48-hex ticket is swapped', () => {
    const at = page.indexOf('var ticket = (function () {');
    expect(at).toBeGreaterThan(0);
    const block = page.slice(at, page.indexOf('})();', at));
    expect(block.indexOf('history.replaceState')).toBeGreaterThan(0);
    expect(block.indexOf('history.replaceState')).toBeLessThan(block.indexOf('[0-9a-fA-F]{48}'));
    expect(page).toContain("rest/v1/rpc/self_join_ticket'");
    expect(page).toContain('body: JSON.stringify({ p_code: code, p_ticket: ticket })');
  });

  it('asks 18+ once: the app line replaces the tick only when the app said so', () => {
    expect(page).toContain('S.appAdult = a.adult === true');
    expect(page).toContain("if (!S.appAdult && !$('adult').checked)");
    expect(page).toMatch(/<input type="checkbox" id="adult">/);
  });

  it('shows no pay choice when the gym takes no payments on the page', () => {
    expect(page).toContain("show('pay-opts', !onTrial() && !!offer);");
    expect(page).toContain("show('done-close', true);");
  });

  it('the photo: optional, a small JPEG only, sent in the body (never the address), dropped after sending', () => {
    expect(page).toContain('photo: S.photo || undefined');
    expect(page).toContain('var PHOTO_PX = 320;');
    expect(page).toContain('data.length <= 60000');
    expect(page).toMatch(/id="photo-skip"/);
    expect(page).toContain("S.onceAct = ''; S.photo = ''; save();");
    expect(page).not.toMatch(/[?&]photo=/);
  });
});
