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
    expect(page).toContain("show('pay-opts', canPayOnline());"); // R-1370: canPayOnline also asks for an offer
    expect(page).toContain('function canPayOnline() { var p = selectedPlan(); return !!offer && !onTrial()');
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

  // R-1226 (F555): a shared phone or tablet keeps nothing of the last joiner. The tapped proof is in the e2e specs.
  it('forgets the person at the 7 places: the join sent, a member already, a closed gym (sent, or on opening), a gym with nothing to pick (R-1325), no gym, a finished tab opened again', () => {
    expect(page).toContain("S.onceAct = ''; S.photo = ''; save();\n          forgetPerson(); save();");
    expect(page).toContain("if (e === 'MEMBER') { forgetPerson(); save(); only('member'); return; }");
    expect(page).toContain("if (e === 'CLOSED') { forgetPerson(); save(); only('closed'); return; }");
    expect(page).toContain("if (e === 'NO_GYM') { forgetPerson(); save(); $('title')");
    expect(page).toContain('if (S.done) { forgetPerson(); save(); }\n  drawWords();');
    expect(page).toContain("if (gym.closed) { forgetPerson(); save(); only('closed'); drawWords(); return; }");
    expect(page).toContain("if (!(gym.plans || []).length && !gym.trial) { forgetPerson(); save(); only('closed'); drawWords(); return; }");
    expect(page.split('forgetPerson();').length - 1).toBe(7);
  });

  it('forgetPerson empties the person and keeps the join, the plan, the start day and the way back', () => {
    const at = page.indexOf('  function forgetPerson() {');
    expect(at).toBeGreaterThan(0);
    const body = page.slice(at, page.indexOf('\n  }\n', at) + 4);
    const S: Record<string, unknown> = {
      step: 3, name: 'Asha Verma', first: 'Asha', last: 'Verma', fromApp: true, appAdult: true, photo: '/9j/x', phone: '9000077001', gender: 'female',
      plan: 'p1', start: '2026-11-20', wa: { phone: '9000077001' }, waState: 'waiting', proof: 'v1', proofPhone: '9000077001', proofExp: 5,
      done: { planName: 'Monthly' }, pay: 'desk', payTapped: true, trialUsed: true, onceAct: 'a', appBack: true,
    };
    type Box = { value: string; checked: boolean; textContent: string; src?: string; dataset: Record<string, string>; removeAttribute: (n: string) => void };
    const boxes: Record<string, Box> = {};
    const box = (id: string) =>
      (boxes[id] ??= {
        value: 'x', checked: true, textContent: 'x', src: 'x', dataset: { vars: '{"phone":"+91 90000 77001"}' },
        removeAttribute(n) { if (n === 'src') delete this.src; },
      });
    const radios = [{ checked: true }, { checked: false }];
    const run = new Function('S', '$', 'all', 'unsay', 'drawVerify', 'drawConsent', `${body}\nforgetPerson();`);
    run(S, box, () => radios, () => undefined, () => undefined, () => undefined);
    expect(S).toEqual({
      step: 3, name: '', first: '', last: '', fromApp: false, appAdult: false, photo: '', phone: '', gender: '',
      plan: 'p1', start: '2026-11-20', wa: null, waState: '', proof: '', proofPhone: '', proofExp: 0,
      done: { planName: 'Monthly' }, pay: 'desk', payTapped: true, trialUsed: false, onceAct: 'a', appBack: true,
    });
    for (const id of ['first', 'last', 'phone']) expect(boxes[id].value, id).toBe('');
    for (const id of ['adult', 'health']) expect(boxes[id].checked, id).toBe(false);
    for (const id of ['checked-line', 'summary', 'phone-err']) expect(boxes[id].textContent, id).toBe('');
    expect(boxes['phone-err'].dataset.vars).toBe(undefined);
    expect(boxes['photo-img'].src).toBe(undefined);
    expect(radios.some((r) => r.checked)).toBe(false);
  });
});
