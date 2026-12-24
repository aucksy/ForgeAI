/**
 * R-1224 (F552): the words about MettleUp's access to a gym's records are true, and the same, wherever an owner reads
 * them. HQ can open the records itself in an emergency, for up to one hour (supabase 0028 hq_open_emergency); the owner
 * then gets an alert at once (0179). Before, the card, Settings and the home page left the emergency out.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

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
    expect(card).toContain('You then get an alert in the bell at once. The list below shows each time and the reason.');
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

  it('the member page: an iPhone visitor is shown the way that the button really opens (F480: TestFlight)', () => {
    expect(memberSite.split('it opens TestFlight, a free app from Apple, and you install MettleUp there.').length).toBe(3);
    expect(memberSite).not.toContain('open this page on an Android phone');
  });
});
