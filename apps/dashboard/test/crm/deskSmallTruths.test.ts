/**
 * R-1202 (openspec desk-small-truths): the small words that must be true, and two rules for the source: a page is called by
 * the name it has, and every way to another branch waits until all is sent.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { setLang } from '../../src/crm/lang/lang';
import { appReachWords } from '../../src/crm/logic/appReachWords';
import { FEEDBACK_WORDS, asksForCredits } from '../../src/crm/logic/feedback';

const ROOT = fileURLToPath(new URL('../../src/crm', import.meta.url));
const HELP = fileURLToPath(new URL('../../../../deploy/panel/helpArticles.js', import.meta.url));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}
const code = (p: string) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

afterEach(() => setLang('en'));

describe('is a message about AI credits?', () => {
  it.each(['we want 100 credits', 'AI Credit', 'ai-credits please', '100 credit chahiye', 'क्रेडिट चाहिए', 'क्रेडिट परसों तक चाहिए', 'We pay by credit card. Please add 50 AI credits', 'Please add AI credits to our gym. How many we want: 200'])('yes: %s', (text) => {
    expect(asksForCredits(text)).toBe(true);
  });
  it.each(['How do I add a member?', 'Can I sell a plan on credit?', 'Does the desk take a credit card?', '1 credit card payment is wrong', 'PT credits of a member', 'क्रेडिट कार्ड से पेमेंट', 'क्रेडिट पर प्लान दे सकते हैं?', ''])('no: %s', (text) => {
    expect(asksForCredits(text)).toBe(false);
  });
});

describe('Help after he asked for credits', () => {
  it('leaves out the very sentence of the server', () => {
    const server = readFileSync(HELP.replace('helpArticles.js', 'helpPages.js'), 'utf8');
    expect(server).toContain(`from the help pages.${FEEDBACK_WORDS.serverAsk}`);
  });
});

describe('how many have joined in the app', () => {
  it('says nothing while the number is not known', () => {
    expect(appReachWords(null)).toBeNull();
    expect(appReachWords(null, true)).toBeNull();
  });
  it('nobody, one, some, and the most one read gives', () => {
    expect(appReachWords(0)).toBe('Nobody has joined your gym in the MettleUp app yet, so nobody sees this now. To bring members in, open “Invite members” (on a phone, it is under More).');
    expect(appReachWords(0, true)).toContain('so nobody gets these now.');
    expect(appReachWords(12, false, false)).toBe('12 members have joined your gym in the MettleUp app. They will see this after you save.');
    expect(appReachWords(1)).toBe('1 member has joined your gym in the MettleUp app. They can see this.');
    expect(appReachWords(12)).toBe('12 members have joined your gym in the MettleUp app. They can see this.');
    expect(appReachWords(1000)).toBe('1,000 or more members have joined your gym in the MettleUp app. They can see this.');
  });
  it('on Automatic reminders the second sentence is about reminders', () => {
    expect(appReachWords(12, true)).toBe('12 members have joined your gym in the MettleUp app. They get these if reminders are on in their app.');
  });
  it('in Hinglish', () => {
    setLang('hinglish');
    expect(appReachWords(12)).toBe('12 members MettleUp app mein aapke gym se jude hain. Unhe yeh dikh sakta hai.');
  });
});

describe('the source', () => {
  it('never sends anybody to a page or a tab that does not exist', () => {
    const wrong = /Settings → Staff & sign-in|Shop tab in the MettleUp app/;
    const all = [...files(ROOT).filter((f) => !f.endsWith('whatsNew.ts')), HELP];
    expect(all.filter((f) => wrong.test(code(f)))).toEqual([]);
  });

  it('every screen that opens another branch looks at what waits to be sent', () => {
    const screens = files(ROOT).filter((f) => f.endsWith('.tsx') && /\bswitchTo\(/.test(code(f)));
    expect(screens.length).toBeGreaterThanOrEqual(3);
    // R-1363: one rule for all of them (ui/offlineContext.ts): it waits, but not in a gym where nothing can be sent.
    expect(screens.filter((f) => !/\bcannotLeaveBranch\((?:desk|useOffline\(\))\)/.test(code(f)))).toEqual([]);
  });
});
