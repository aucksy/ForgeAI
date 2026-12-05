/**
 * R-910 (owner, Sat 5 Dec 2026): the privacy notice never promises "deleted at once" for what a member shares with
 * the gym. Gym mates: "Yes, use it" (~20:05 IST). Trainer summary, questions to a trainer and machine use: "Yes, same
 * wording" (~21:10 IST). Each row says MettleUp deletes it as soon as the phone is online, in English and Hindi, and
 * the data-flows record says the same.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const legal = (f: string) => readFileSync(resolve(__dirname, '../../../../docs/legal', f), 'utf8').replace(/\r\n/g, '\n');
const row = (html: string, name: string) => {
  const m = new RegExp(`<tr><td>${name}</td><td>([^<]*)</td></tr>`).exec(html);
  expect(m, name).not.toBeNull();
  return m![1]!;
};

const EN = legal('privacy.body.html');
const HI = legal('privacy-hi.body.html');
const ONLINE_EN = /MettleUp deletes (it|them|all of them) as soon as your phone is online\./;
const ONLINE_HI = /आपका फोन ऑनलाइन होते ही MettleUp (इसे|इन्हें|इन सबको) मिटा देता है।/;

describe('R-910: privacy rows say MettleUp deletes it as soon as the phone is online', () => {
  const rows: [string, string, RegExp, RegExp][] = [
    ['Workouts shared with gym mates', 'जिम के साथियों के साथ शेयर किए गए वर्कआउट', /^60 days each\. If you switch it off or leave the gym, /, /अगर आप इसे बंद करते हैं या जिम छोड़ते हैं/],
    ['Trainer summary', 'ट्रेनर के लिए सार', /^If you switch it off or leave the gym, .* Otherwise it is deleted after 90 days with no update\.$/, /अगर आप इसे बंद करते हैं या जिम छोड़ते हैं.*90 दिन/],
    ['Questions to a trainer', 'ट्रेनर से सवाल', /^180 days\. If you leave the gym, /, /^180 दिन। अगर आप जिम छोड़ते हैं/],
    ['Machine use', 'मशीनों का इस्तेमाल', /^63 days\. If you leave the gym, /, /^63 दिन। अगर आप जिम छोड़ते हैं/],
  ];
  for (const [en, hi, enShape, hiShape] of rows) {
    it(en, () => {
      const e = row(EN, en);
      const h = row(HI, hi);
      expect(e).toMatch(ONLINE_EN);
      expect(e).toMatch(enShape);
      expect(e).not.toMatch(/at once/i);
      expect(h).toMatch(ONLINE_HI);
      expect(h).toMatch(hiShape);
      expect(h).not.toMatch(/तुरंत/);
    });
  }

  it('the data-flows record says the same for each', () => {
    const flows = JSON.stringify(JSON.parse(legal('data-flows.json')));
    for (const id of ['trainer-summary', 'machine-use', 'gym-mates', 'member-messages-to-gym']) {
      const at = flows.indexOf(`"${id}"`);
      expect(at, id).toBeGreaterThan(-1);
      const keep = /"keep_for":"([^"]*)"/.exec(flows.slice(at))![1]!;
      expect(keep, id).toMatch(/deleted by MettleUp as soon as the phone is online/);
      expect(keep, id).not.toMatch(/at once/);
    }
  });
});
