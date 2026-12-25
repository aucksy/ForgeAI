/**
 * R-1224 (F552): the words about MettleUp's access to a gym's records are true, and the same, wherever an owner reads
 * them. HQ can open the records itself in an emergency, for up to one hour (supabase 0028 hq_open_emergency); the owner
 * then gets an alert at once (0179). Before, the card, Settings and the home page left the emergency out.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FREE_CHART_MONTHS, FREE_OWN_ROUTINES, MEMBER_TRIAL_DAYS, PAID_FEATURES, PRO_FEATURES } from '@forgeai/theme';

/** A file's text on one line, with straight quotes, so a wrapped line reads as the owner reads it. */
const text = (path: string) => readFileSync(resolve(__dirname, '../../../..', path), 'utf8').replace(/\u2019/g, "'").replace(/\s+/g, ' ');

const card = text('apps/dashboard/src/crm/ui/ForgeAccessCard.tsx');
const settings = text('apps/dashboard/src/crm/ui/screens/Settings.tsx');
const home = text('apps/dashboard/public/home/index.html');
const agreement = text('apps/dashboard/public/data-agreement.html');
const memberSite = text('apps/dashboard/public/member-site/index.html');
const notice = text('apps/dashboard/public/privacy.html');

describe('R-1224: what an owner reads about MettleUp opening the records', () => {
  it('the card: when you let them, or in an emergency, up to one hour, with an alert at once', () => {
    expect(card).toContain('MettleUp support can read your records when you let them, for one hour at most.');
    expect(card).toContain('In an emergency, such as a data leak or a legal order, MettleUp can open them itself for up to one hour, only to read them, never to change them.');
    expect(card).toContain('You then get an alert in the bell at once. The list below shows each of these emergencies and its reason.');
  });

  it('R-1250: the card promises only the looks that are listed, and names the ones that are not', () => {
    expect(card).toContain("Day to day, MettleUp support sees only your gym's totals (how many members, check-ins and money in all) and the owner's own name and number, never a member's name or number.");
    expect(card).toContain('MettleUp support has not opened your records in the last 2 years.');
    expect(card).toContain("The person who runs MettleUp's systems can also read or change records without support access. Those reads and changes are not in this list. Automatic work by our servers, and looks at the nightly backup copy, are not in this list either.");
    expect(card).toContain('They cannot change anything. It closes by itself after an hour, and what they looked at is listed here.');
    expect(card).toContain('This list shows only the newest entries. There may be older ones.');
    expect(card).not.toMatch(/every look|never opened/);
  });

  it('Settings: the same, and where to see it', () => {
    expect(settings).toContain('MettleUp support can look at your records when you let them, or in an emergency, for up to one hour. To let them, or to see when they looked, open');
    expect(settings).toContain('Help and feedback, MettleUp access </Link>');
  });

  it('the home page, in English and Hindi', () => {
    expect(home).toContain('MettleUp support opens your member list only when you let them in, or in an emergency, for up to 1 hour.');
    expect(home).toContain('data-hi="MettleUp सपोर्ट आपकी मेंबर लिस्ट तभी खोलता है जब आप एक्सेस दें, या इमरजेंसी में, ज़्यादा से ज़्यादा 1 घंटे के लिए।"');
  });

  it('the agreement already names the emergency, so its words and its version stay (a change asks each owner to accept again)', () => {
    expect(agreement).toContain('In an emergency, such as a fault that stops your desk, we open it for up to 1 hour and write down why.');
  });

  it('no place still says that the owner is the only one who can open the records', () => {
    for (const t of [card, settings]) expect(t).not.toMatch(/only (?:when|if) you let them/);
    expect(home).not.toContain('unless you let them in');
    expect(home).not.toContain('जब तक आप उन्हें 1 घंटे');
  });
});

describe('R-1237: the two websites say what is true today', () => {
  it('the owner page: the main copy is in India, the backup copies can be elsewhere, as the notice says', () => {
    expect(notice).toContain('which keeps it in many countries, for 7 days');
    expect(home).toContain('We keep the main copy of your data in Mumbai. Nightly backup copies are kept in many countries, and we delete each one after 7 days.');
    expect(home).toContain('हम आपके डेटा की मेन कॉपी मुंबई में रखते हैं। हर रात की बैकअप कॉपी कई देशों में रखी जाती है, और हम हर कॉपी को 7 दिन बाद डिलीट कर देते हैं।');
    expect(home).toContain("We save workouts on each member's phone and in their MettleUp account. We keep the main copy in Mumbai, India.");
    expect(home).toContain('हम हर मेंबर के वर्कआउट उनके फ़ोन पर और उनके MettleUp अकाउंट में सेव करते हैं। हम मेन कॉपी मुंबई, भारत में रखते हैं।');
    expect(home).not.toMatch(/stored in India\.|Data kept in India|भारत में ही स्टोर/);
  });

  it('the owner page: who gets a message, who looked, and the AI Assistant that is live', () => {
    expect(home).toContain('Free messages to your app members');
    expect(home).toContain("Every time MettleUp support opens your gym's records, you see it, with the reason.");
    expect(home).toContain('You also get 100 free AI credits every month for the AI Assistant.');
    for (const hi of ['ऐप वाले मेंबरों को फ़्री मैसेज', 'सपोर्ट का हर व्यू आपको दिखता है', 'जब भी MettleUp सपोर्ट आपके जिम के रिकॉर्ड खोलता है, आपको यह कारण के साथ दिखता है।', 'आपको AI असिस्टेंट के लिए हर महीने 100 फ़्री AI क्रेडिट भी मिलते हैं।']) expect(home).toContain(hi);
    expect(home).not.toMatch(/Free messages to (?:everyone|every member)|every member.s app inbox|You see every look|Every time someone looks|When the AI Assistant comes|if they sign in/);
  });

  it('the member page: saved in the account, and no Google Drive', () => {
    expect(memberSite).toContain('Saved in your MettleUp account');
    expect(memberSite).toContain('We save your workouts on your phone and in your MettleUp account. Sign in again on a new phone, and they come back.');
    expect(memberSite).toContain('Your progress photos stay on your phone. We never get them.');
    expect(memberSite).not.toMatch(/Google Drive|type your name and start/);
  });

  it('the member page: an iPhone visitor reads "coming soon" until the App Store version is out (order of 24 Dec 2026)', () => {
    expect(memberSite.split('The MettleUp iPhone app is coming soon. For now, open this page on an Android phone.').length).toBe(3);
  });
});

describe('R-1246: the websites say what is free, and for whom', () => {
  // The rules themselves: packages/theme/src/memberPlan.ts. A change there must change these words too.
  it('the rules behind the words: 30 days of everything, and the watch and suggested weights are the extras', () => {
    expect(MEMBER_TRIAL_DAYS).toBe(30);
    expect([...PAID_FEATURES].sort()).toEqual(['calculators', 'olderCharts', 'ownExercises', 'ownRoutines', 'watch', 'weightSuggestions']);
    expect([FREE_CHART_MONTHS, FREE_OWN_ROUTINES]).toEqual([3, 4]);
  });

  it('the member page never calls the watch app free without saying for whom', () => {
    for (const old of [/Free on Wear OS watches/, /free MettleUp watch app/, /Everything else still works/, /Android phones and (?:Wear OS )?watches/, /free workout log for your Android phone and/, /Wear OS वॉच पर फ़्री/, /फ़्री MettleUp वॉच ऐप/, /बाकी सब फिर भी चलता है/]) expect(memberSite).not.toMatch(old);
    const row = memberSite.slice(memberSite.indexOf('>Wear OS watch</b>'));
    expect(row.slice(0, row.indexOf('</li>'))).not.toContain('tag free');
  });

  it('the member page says it in full, in English and Hindi', () => {
    for (const line of [
      'Free if your gym uses MettleUp',
      'No MettleUp gym? The watch app is free for your first 30 days in the app.',
      'Every feature is free for your first 30 days. No card needed. After that, your workout log, your history and your backup stay free. The watch app and some extras stay free only if your gym uses MettleUp.',
      "You get every feature free for your first 30 days. After that, your workout log and last time's numbers stay free. The watch app, weight suggestions, the calculators, charts older than 3 months and more than 4 routines of your own need a gym that uses MettleUp.",
      'आपका जिम MettleUp पर है तो फ़्री',
      'जिम MettleUp पर नहीं है? MettleUp के पहले 30 दिन वॉच ऐप भी फ़्री है।',
      'वॉच ऐप और कुछ एक्स्ट्रा फ़ीचर तभी फ़्री रहते हैं जब आपका जिम MettleUp पर हो।',
      'अपने 4 से ज़्यादा रूटीन के लिए आपका जिम MettleUp पर होना चाहिए।',
    ]) expect(memberSite).toContain(line);
  });

  it("the gym page: the trainer's plans and the shop wear the Pro mark in the list of the member app", () => {
    const list = home.slice(home.indexOf('>Everything in the member app<'));
    const items = list.slice(0, list.indexOf('</ul>')).split('<li>').slice(1);
    expect(items).toHaveLength(13);
    const pro = items.filter((i) => i.includes('<span class="tag pro">Pro</span>'));
    expect(pro).toHaveLength(2);
    expect(pro[0]).toContain("Your trainer's plans");
    expect(pro[1]).toContain('Your shop');
    expect(PRO_FEATURES).toEqual(expect.arrayContaining(['trainerPlans', 'shop']));
  });

  it('R-1248: the terms and the link preview do not promise the watch app or the shop to everyone', () => {
    for (const p of ['apps/dashboard/public/terms.html', 'docs/legal/terms.body.html']) {
      const terms = text(p);
      expect(terms).not.toMatch(/free workout log for your phone and watch/);
      expect(terms).toContain('On Android, it also has a watch app. Section 3a says who gets the watch app and the other extra features free, and for how long.');
      expect(terms).toContain('3a. MettleUp Plus');
    }
    expect(home).toContain('Your messages live there too. Pro adds your shop.');
  });
});
