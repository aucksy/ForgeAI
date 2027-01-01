/**
 * R-76 (owner, 22 Oct 2026, joining a gym from its invite link): "when I tap on terms of privacy
 * notice, it doesn't really open that. It opens the admin dashboard." The member app links to
 * /privacy.html and /terms.html on this site; the site sends any address it does not have to the
 * admin app. So both pages must always be in public/ (the real page, or the holding page while the
 * complaints contact, #37, is blank), and the panel's offline worker must leave them alone.
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DATA_AGREEMENT_URL, TERMS_VERSION } from '../../src/crm/auth/terms';

const pub = (f: string) => resolve(__dirname, '../../public', f);
const src = (f: string) => readFileSync(resolve(__dirname, '../../../../docs/legal', f), 'utf8').replace(/\r\n/g, '\n');

describe('R-76: the join screen’s legal links open real pages, never the admin app', () => {
  it('every page the member app links to is on the site', () => {
    const terms = readFileSync(resolve(__dirname, '../../../mobile/src/shop/joinTerms.ts'), 'utf8');
    const base = /LEGAL_BASE = '([^']+)'/.exec(terms)?.[1];
    // MettleUp (R-105): the old address and the new ones serve the same pages (mettleup.fit: 10 Nov 2026).
    expect(['https://forgeai.aakashpahuja.in', 'https://app.mettleup.fit', 'https://mettleup.fit']).toContain(base);
    const pages = [...terms.matchAll(/\$\{LEGAL_BASE\}\/([a-z-]+\.html)/g)].map((m) => m[1]!);
    expect(pages.sort()).toEqual(['privacy.html', 'terms.html']);
    for (const p of pages) {
      expect(existsSync(pub(p)), p).toBe(true);
      const html = readFileSync(pub(p), 'utf8');
      expect(html, p).not.toContain('id="root"');
      expect(html, p).not.toMatch(/\[(OWNER NAME|CONTACT EMAIL)\]/);
      expect(html, p).toMatch(p === 'privacy.html' ? /privacy notice/i : /terms of use/i);
    }
  });

  it('#59: the admin app’s “data agreement” link opens its own page, showing the version the tick box records', () => {
    expect(DATA_AGREEMENT_URL).toBe('/data-agreement.html');
    const words = readFileSync(resolve(__dirname, '../../src/crm/auth/TermsGate.tsx'), 'utf8');
    expect(words).toContain('href={DATA_AGREEMENT_URL}');
    const p = 'data-agreement.html';
    const html = readFileSync(pub(p), 'utf8');
    expect(html).not.toContain('id="root"');
    expect(html).not.toMatch(/\[(OWNER NAME|CONTACT EMAIL)\]|LAWYER/);
    expect(html).not.toMatch(/<script/i); // the site's security policy runs no inline script
    expect(html).toMatch(/data agreement/i);
    expect(html).toContain(`Version ${TERMS_VERSION}.`);
    // The source the page is built from (scripts/legal_pages.py) says the same version.
    expect(src('data-agreement.body.html')).toContain(`<strong>Version ${TERMS_VERSION}.</strong>`);
  });

  // R-445 (10 Nov 2026): the live privacy page had been hand-edited past its source, so rebuilding
  // would have dropped approved lines. Now docs/legal/*.body.html is the one source: every published
  // page must hold its source word for word (change the source, then run scripts/legal_pages.py).
  it('R-445: each published page is exactly what its approved source builds', () => {
    const parts: Record<string, string[]> = {
      'privacy.html': ['privacy.body.html', 'privacy-hi.body.html'],
      'terms.html': ['terms.body.html'],
      'data-agreement.html': ['data-agreement.body.html'],
    };
    for (const [page, sources] of Object.entries(parts)) {
      const html = readFileSync(pub(page), 'utf8').replace(/\r\n/g, '\n');
      for (const s of sources) expect(html, `${page} <- ${s}`).toContain(src(s).trimEnd());
      expect(html, page).toMatch(/Last updated: \d{1,2} [A-Z][a-z]{2} \d{4}\. What changed/);
    }
    // The Hindi says the English wins when the two differ.
    expect(src('privacy-hi.body.html')).toContain('दोनों में फर्क हो तो अंग्रेज़ी वाला मान्य है');
  });

  // R-459 (owner, 12 Nov 2026: "All yes"): the approved line about messages to the gym, word for word, in
  // section 4B (what goes to your gym), on the published page too.
  it('R-459: the privacy notice says how long messages to the gym are kept, word for word', () => {
    const line =
      "Messages you send to your gym from the Gym tab (questions, feedback, complaints) and the gym's replies are kept for 180 days after the last message, and deleted when you leave the gym. Feedback you send without your name is shown to the gym without your name.";
    const body = src('privacy.body.html');
    expect(body).toContain(line);
    const b = body.indexOf('<h3>B. If you join a gym</h3>');
    const c = body.indexOf('<h3>C. ');
    expect(b).toBeGreaterThan(-1);
    expect(body.indexOf(line)).toBeGreaterThan(b);
    expect(body.indexOf(line)).toBeLessThan(c);
    expect(readFileSync(pub('privacy.html'), 'utf8').replace(/\r\n/g, '\n')).toContain(line);
  });

  // F56 (owner, 12 Nov 2026: "Both yes"): Find my gym, word for word, in section 4B next to how a member joins a gym,
  // on the published page too. R-1060 (D24, 15 Dec 2026): "Tell my gym" left the app, so the notice says it is gone
  // and no longer explains it; the member VERIFIES her number (words batch 2).
  it('F56: the privacy notice explains Find my gym word for word, and Tell my gym is gone', () => {
    const lines = [
      'Find my gym: if you verify your mobile number in the app, we look for it on the member lists of gyms that use MettleUp, only to show you your own gym.',
      // R-631 (29 Nov 2026, legal review): "checked once and is not kept" became what is really kept (0068).
      'The search keeps no number, only a count of tries for one day, to stop misuse.',
    ];
    const body = src('privacy.body.html');
    const page = readFileSync(pub('privacy.html'), 'utf8').replace(/\r\n/g, '\n');
    const b = body.indexOf('<h3>B. If you join a gym</h3>');
    const c = body.indexOf('<h3>C. ');
    for (const line of lines) {
      expect(body, line).toContain(line);
      expect(body.indexOf(line), line).toBeGreaterThan(b);
      expect(body.indexOf(line), line).toBeLessThan(c);
      expect(page, line).toContain(line);
    }
    // The negative: section 4B no longer explains Tell my gym, and the change list says it is gone.
    expect(body.slice(b, c)).not.toContain('Tell my gym:');
    expect(body).toContain('"Tell my gym" is gone.');
    expect(page).toContain('"Tell my gym" is gone.');
  });

  // R-903 (owner, 4 Dec 2026, R-901: "Yes, approve both"): the notice covers the iPhone app. Section 1 names iPhone,
  // section 3 names the iPhone's own iCloud Backup, the watch is Android only, and the change line says nothing
  // changed in what we collect or share; in the English, the Hindi and the published page.
  it('R-903: the privacy notice covers the iPhone app, in English and Hindi', () => {
    const en = src('privacy.body.html');
    const hi = src('privacy-hi.body.html');
    const page = readFileSync(pub('privacy.html'), 'utf8').replace(/\r\n/g, '\n');
    const section = (body: string, from: string, to: string) => body.slice(body.indexOf(from), body.indexOf(to));
    expect(section(en, 'id="who"', 'id="charge"')).toContain('on Android phones, iPhones and Wear OS watches. The watch app works only with the Android phone app.');
    expect(en).not.toContain('on Android phones and Wear OS watches.');
    expect(section(en, 'id="phone"', 'id="collect"')).toContain("<strong>On iPhone, your iPhone's own iCloud Backup:</strong>");
    expect(en).toContain('Health Connect and the Wear OS watch app work on Android only.');
    expect(section(en, 'id="changes"', 'What changed on 29 November')).toContain('to cover the iPhone app too.');
    expect(section(en, 'id="changes"', 'What changed on 29 November')).toContain('Nothing changed in what we collect or share.');
    expect(section(hi, 'id="hi-who"', 'id="hi-charge"')).toContain('Android फोन, iPhone और Wear OS घड़ियों पर');
    expect(hi).toContain('iPhone पर, आपके iPhone का अपना iCloud Backup:');
    expect(hi).toContain('हमने यह सूचना iPhone ऐप के लिए भी अपडेट की।');
    for (const body of [en, hi]) expect(page).toContain(body.trimEnd());
  });

  // R-1252 (24 Dec 2026): a second reader compared the notice and the terms with the code. These lines said too much.
  it('R-1252: the notice and the terms say what the code does (under 18, sleep, free trial, online payment)', () => {
    const en = src('privacy.body.html');
    const hi = src('privacy-hi.body.html');
    const terms = src('terms.body.html');
    const now = en.slice(0, en.indexOf('id="changes"'));
    const nowHi = hi.slice(0, hi.indexOf('id="hi-changes"'));
    for (const old of ['we keep nothing', 'nothing is ever saved', 'under 6 hours']) expect(now, old).not.toContain(old);
    for (const old of ['हम न कुछ रखते हैं', 'कभी कुछ सेव नहीं होता', '6 घंटे से कम']) expect(nowHi, old).not.toContain(old);
    const kids = now.slice(now.indexOf('<h2 id="kids">'), now.indexOf('<h2 id="safe">'));
    expect(kids).toContain("The gym's own records stay until the gym deletes them");
    expect(nowHi.slice(nowHi.indexOf('<h2 id="hi-kids">'))).toContain('तब तक रहते हैं जब तक जिम उन्हें न मिटाए');
    expect(now).toContain('If you slept under 7 hours, it suggests more sleep.');
    expect(terms).not.toContain('Every new gym gets 3 months free.');
    expect(terms).toContain('Each mobile number gets one free trial.');
    expect(terms.match(/still in test mode, and no real payment is taken yet/g)).toHaveLength(2);
  });

  // onboarding-signup-fixes task 3.4 (owner, 17 Dec 2026): the Apple row of "Who else gets your data" names TestFlight
  // (the iPhone test version) and what it sends us, in the English source, the Hindi source and the published page.
  it('TestFlight: the Apple row says what TestFlight sends us, in English, Hindi and the published page', () => {
    const en = src('privacy.body.html');
    const hi = src('privacy-hi.body.html');
    const page = readFileSync(pub('privacy.html'), 'utf8').replace(/\r\n/g, '\n');
    const appleRow = (body: string) => body.slice(body.indexOf('<tr><td>Apple</td>'), body.indexOf('</tr>', body.indexOf('<tr><td>Apple</td>')));
    for (const [name, body] of [['privacy.body.html', en], ['privacy-hi.body.html', hi], ['privacy.html', page]] as const) {
      expect(body, name).toContain('TestFlight');
      expect(appleRow(body), name).toContain('TestFlight');
    }
    expect(appleRow(en)).toContain("Gives you the iPhone test version of MettleUp through Apple's TestFlight app, and sends us any crash reports or feedback you choose to share");
    expect(appleRow(en)).toContain('TestFlight does not give us your name or email when you install from our public test link');
    // The negative: the old phone wording is gone from both English rows.
    expect(en).not.toContain('Number checks');
    expect(en).not.toContain('phone checks');
  });

  // R-1265: database file 0202 counts per hour what is saved in a demo gym or a new unknown gym, by internet address (kept 1 day).
  it('R-1265 the privacy page: the hourly count in a demo gym or a new gym, kept 1 day, in both languages', () => {
    const page = readFileSync(pub('privacy.html'), 'utf8').replace(/\r\n/g, '\n');
    const lines: [string, string[]][] = [
      [src('privacy.body.html'), ['For a demo gym, or a new gym that we do not know yet: how much is saved', "This includes what a member's app saves to such a gym.", 'the hourly count of what is saved, by internet address</td><td>1 day</td>']],
      [src('privacy-hi.body.html'), ['डेमो जिम, या ऐसे नए जिम के लिए जिसे हम अभी नहीं जानते', 'जो किसी मेंबर का ऐप ऐसे जिम में सेव करता है', 'इंटरनेट पते के हिसाब से</td><td>1 दिन</td>']],
    ];
    for (const [body, words] of lines) for (const w of words) {
      expect(body, w).toContain(w);
      expect(page, w).toContain(w);
    }
  });

  // R-1196: emails to contact@mettleup.fit and a request for a call. No member is asked again: docs/legal/no-tick-needed.json.
  it('R-1196 the privacy page: what we keep of an email and of a request for a call, in both languages', () => {
    const page = readFileSync(pub('privacy.html'), 'utf8').replace(/\r\n/g, '\n');
    const lines: [string, string[]][] = [
      [src('privacy.body.html'), ['Emails to contact@mettleup.fit:</strong> we keep your email address', '<td>In MettleUp HQ: 1 year. Emails from robots: 30 days.', "sign-in page</td><td>30 days</td>", 'emails to contact@mettleup.fit, crash reports', 'Gmail keeps the copy of emails you send', 'Help and feedback in the admin app:</strong> we get your message', 'we add up what the AI Assistant costs for all gyms of one owner', 'Last updated: 3 Jan 2027']],
      [src('privacy-hi.body.html'), ['contact@mettleup.fit पर भेजे ईमेल:</strong>', '<td>MettleUp HQ में: 1 साल।', 'कॉल की रिक्वेस्ट</td><td>30 दिन</td>', 'उनकी कॉपी Gmail में रहती है', 'एडमिन ऐप में मदद और फीडबैक:</strong>', 'एक मालिक के सभी जिम का AI Assistant का खर्च जोड़ते हैं', 'आखिरी बदलाव: 3 जनवरी 2027']],
    ];
    for (const [body, words] of lines) for (const w of words) {
      expect(body, w).toContain(w);
      expect(page, w).toContain(w);
    }
  });

  // R-1208 (F221): check-in by location, in section 4B of both languages and on the page; the promise about the steps stays.
  it('R-1208 the privacy page: check-in by location is off until you allow it, and the position is not sent', () => {
    const page = readFileSync(pub('privacy.html'), 'utf8').replace(/\r\n/g, '\n');
    const lines: [string, string, string[], string[]][] = [
      [src('privacy.body.html'), 'If you join a gym', [
        "<li><strong>Check-in by location (only if you allow it).</strong> Before the app looks at your location for the first time, it tells you what this is for. Then your phone asks you. If you say no, your workout still starts. If you allow it: when you start a workout, and at most once more, 10 minutes or later after that, the app looks at your phone's exact location for a few seconds, only while the app is open. Your phone compares it with your gym's spot. Your position itself is not sent to us or to your gym, and it is not kept. When you were at the gym and save the workout, your gym gets a visit: that you came, when, and that it came by location. You can switch this off at any time: in your phone's settings, remove MettleUp's permission to use your location. After that, you can scan the gym's QR poster or check in at the front desk.</li>",
        '<td>QR poster: always. Check-in by location: only if you allow it</td><td>Leave the gym. Check-in by location: remove the location permission in your phone\'s settings</td>',
      ], [
        '<li>The gym\'s spot for check-in by location: when the owner taps "Use this spot", the browser reads this device\'s exact location once. We save it, and how exact it is, only after "Yes, save", as the place of the gym. A new spot takes the place of the old one, and the spot is deleted with the gym. The apps of the gym\'s own members get the spot. The comparison with a member\'s own position happens on that member\'s phone.</li>',
        'Section 4E: what we save when a gym\'s owner sets the gym\'s spot.',
        '<tr><td>Check-in by location (section 4B): your phone looks at your exact location, and your gym gets the visit</td><td>Your consent, ', 'If you allow it on the watch, the watch also shows the steps it counted today', 'MettleUp does not save or send your steps.']],
      [src('privacy-hi.body.html'), '', [
        '<li><strong>Check-in by location (लोकेशन से चेक-इन, सिर्फ़ तब, जब आप इसकी अनुमति दें)।</strong>',
        'आपकी लोकेशन ख़ुद न हमें भेजी जाती है, न आपके जिम को, और वह रखी भी नहीं जाती।',
        '<td>QR पोस्टर: हमेशा। लोकेशन से चेक-इन: सिर्फ़ तब, जब आप इसकी अनुमति दें</td><td>जिम छोड़ दें। लोकेशन से चेक-इन: अपने फोन की सेटिंग्स में MettleUp की लोकेशन की अनुमति हटा दें</td>',
      ], [
        '<li>लोकेशन से चेक-इन (Check-in by location) के लिए जिम की जगह: जब मालिक "Use this spot" दबाते हैं, तो ब्राउज़र इस डिवाइस की सटीक लोकेशन एक बार पढ़ता है। हम उसे, और वह कितनी सटीक है, "Yes, save" दबाने के बाद ही सेव करते हैं, जिम की जगह के रूप में। नई जगह सेव करने पर पुरानी हट जाती है, और जिम मिटाने पर यह भी मिट जाती है। यह जगह जिम के अपने मेंबरों के ऐप को मिलती है, और मेंबर की लोकेशन से इसकी तुलना उसी मेंबर के फोन पर होती है।</li>',
        'सेक्शन 4E: जब जिम के मालिक जिम की जगह सेट करते हैं, तब हम क्या सेव करते हैं।',
        'MettleUp आपके कदम न सेव करता है, न कहीं भेजता है।']],
    ];
    for (const [body, title, inB, anywhere] of lines) {
      const b = body.indexOf(`<h3>B. ${title}`);
      const c = body.indexOf('<h3>C. ');
      expect(b).toBeGreaterThan(-1);
      for (const w of inB) expect(body.slice(b, c), w).toContain(w);
      for (const w of [...inB, ...anywhere]) {
        expect(body, w).toContain(w);
        expect(page, w).toContain(w);
      }
    }
  });

  // R-480 (owner, 13 Nov 2026: "privacy and policy wording are approved"): the 4 policy pages payment companies
  // look for are live, built from docs/legal like the others, with no draft line or blank slot left on them.
  it('R-480: refunds, shipping and delivery, contact and about are published from their approved source', () => {
    const pages = ['refund', 'delivery', 'contact', 'about'];
    for (const p of pages) {
      const html = readFileSync(pub(`${p}.html`), 'utf8').replace(/\r\n/g, '\n');
      expect(html, p).toContain(src(`${p}.body.html`).trimEnd());
      expect(html, p).not.toMatch(/DRAFT|TO CONFIRM|\[date|not approved/i);
      expect(html, p).not.toMatch(/<script/i);
      expect(html, p).toContain(`<p>Last updated: ${p === 'refund' || p === 'about' ? '24 December' : '13 November'} 2026.</p>`); // R-1252: what the download holds
    }
    // Every legal page's menu reaches all of them.
    for (const p of ['privacy', 'terms', 'data-agreement', 'delete-account', ...pages]) {
      const nav = /<nav>(.*?)<\/nav>/.exec(readFileSync(pub(`${p}.html`), 'utf8'))?.[1] ?? '';
      for (const href of ['/privacy.html', '/terms.html', '/refund.html', '/delivery.html', '/contact.html', '/about.html']) expect(nav, `${p} menu`).toContain(`href="${href}"`);
    }
    // Contact: the customer-care phone (his business line), the Grievance Officer's phone, and the city as the address (R-483).
    const contact = readFileSync(pub('contact.html'), 'utf8');
    expect(contact).toContain('<tr><th>Customer-care phone</th><td><a href="tel:+918690560741">+91 86905 60741</a></td></tr>');
    expect(contact).toMatch(/Grievance Officer:<\/strong> Aakash Pahuja, Founder\. .*phone <a href="tel:\+918690560741">\+91 86905 60741<\/a>/);
    expect(contact).toContain('<tr><th>Address</th><td>Jaipur, Rajasthan, India</td></tr>');
    expect(readFileSync(pub('about.html'), 'utf8')).not.toMatch(/phone number and address/);
  });

  // R-1241: three lines that were not true for the backup copies, the app's own data, or the member's card.
  it('R-1241: the desk photo, the delete page and the short notice say where records are kept and who sees a photo', () => {
    const desk = readFileSync(resolve(__dirname, '../../src/crm/ui/DeskCameraSheet.tsx'), 'utf8');
    for (const part of ['Your gym’s staff see this photo', 'Other members do not see it.', 'The member sees it if you send them their card.', 'MettleUp keeps it with your gym’s records.']) expect(desk, part).toContain(part);
    const del = readFileSync(pub('delete-account.html'), 'utf8').replace(/<[^>]+>/g, '');
    expect(del).toContain('If you also joined a gym in that version, our server also has what the app sent for your gym');
    expect(del).toMatch(/leaderboard numbers are kept for 62 days, machine use for 63 days, and each shared workout for 60 days/);
    expect(src('data-agreement.body.html')).toContain('Its main database is in Mumbai, India, and its nightly backup copies are kept in many countries.');
  });

  // R-1402 (gym-feed, design D3.5): the same facts on the four published pages.
  it('R-1402: each page has the times of the Gym feed and the ranking only for people who share', () => {
    const ranking: Record<string, string> = {
      'privacy.html': 'only members who share see it, and it shows only the names of members who share',
      'terms.html': 'the ranking shows only the names of members who share',
      'delete-account.html': 'the ranking, which shows only members who share',
      'data-agreement.html': 'the ranking shows only the names of those who share',
    };
    for (const [p, words] of Object.entries(ranking)) {
      const html = readFileSync(pub(p), 'utf8');
      for (const w of ['90 days', '180 days', 'with a copy of what was reported', words]) expect(html, `${p}: ${w}`).toContain(w);
      expect(html, p).not.toMatch(/time of day/i);
      // The same day on all four, and the day that the app keeps with the yes (FEED_TERMS_VERSION in joinTerms.ts).
      expect(html, p).toMatch(/3 Jan(uary)? 2027/);
    }
    for (const p of ['privacy.html', 'terms.html', 'data-agreement.html']) expect(readFileSync(pub(p), 'utf8'), p).toMatch(/never see the hour|never the hour/);
    const terms = readFileSync(pub('terms.html'), 'utf8');
    expect(terms).toContain('There is no tolerance for abusive content or abusive members.');
    const hi = src('privacy-hi.body.html');
    for (const w of ['हर पोस्ट 90 दिन', '180 दिन, तब भी', '105 दिन', 'सिर्फ़ शेयर करने वालों के नाम', 'किस घंटे वर्कआउट किया']) expect(hi, w).toContain(w);
  });

  it('the panel’s offline worker never keeps them as its own page', () => {
    const sw = readFileSync(pub('sw.js'), 'utf8');
    const src = /const SKIP = (\/.+\/);/.exec(sw)?.[1];
    expect(src).toBeDefined();
    const skip = new Function(`return ${src}`)() as RegExp;
    for (const path of ['/privacy', '/privacy.html', '/terms', '/terms.html', '/data-agreement', '/data-agreement.html', '/join.html', '/home/', '/f/ABCD2345', '/friend.html', '/m/QA0002', '/join-online', '/join-online.html', '/delete-account', '/refund', '/refund.html', '/delivery', '/contact', '/contact.html', '/about']) expect(skip.test(path), path).toBe(true);
    for (const path of ['/', '/members', '/settings']) expect(skip.test(path), path).toBe(false);
  });
});
