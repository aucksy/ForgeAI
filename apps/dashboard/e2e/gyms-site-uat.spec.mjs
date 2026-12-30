// Launch audit 3 Nov 2026, ops #3 and #7 (owner rule R-314: UAT on every changed screen). The gym-owner
// page (gyms.mettleup.fit = public/home, under its real security policy from public/_headers) on a phone
// (390 x 844) and a computer (1280 x 900):
//   - the new footer: Privacy, Terms, Data agreement and contact@mettleup.fit, each one a working link;
//   - "Trainers see each member's weekly progress" is included now (shipped in 0.70.0), not "Coming";
//   - no sideways scroll.
// And the account-deletion page for Google Play (public/delete-account.html) on a phone.
// Pictures go to e2e/.results/uat (CI uploads them as "dashboard-uat-pictures" for a person to read).
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { see } from './support.mjs';

const PUB = new URL('../public/', import.meta.url);
const CSP = /Content-Security-Policy: (.*)/.exec(readFileSync(new URL('_headers', PUB), 'utf8'))[1];
const TYPES = { js: 'text/javascript', html: 'text/html; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', css: 'text/css' };
const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

/** gyms.mettleup.fit and mettleup.fit from public/, the way the Worker serves them (/privacy -> privacy.html). */
async function serve(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route(/^https:\/\/(gyms\.)?mettleup\.fit\//, async (route) => {
    const url = new URL(route.request().url());
    let path = url.pathname === '/' ? 'home/index.html' : url.pathname.slice(1);
    if (/^(privacy|terms|data-agreement|delete-account|refund|delivery|contact|about)$/.test(path)) path += '.html';
    let body;
    try {
      body = readFileSync(new URL(path, PUB));
    } catch {
      return route.fulfill({ status: 404, body: 'Not found' });
    }
    return route.fulfill({ status: 200, body, headers: { 'Content-Type': TYPES[path.split('.').pop()] || 'application/octet-stream', 'Content-Security-Policy': CSP } });
  });
  return errors;
}

async function noSideways(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
}

for (const [name, size] of [['phone', { width: 390, height: 844 }], ['computer', { width: 1280, height: 900 }]]) {
  test(`G1 gym page footer and trainer line, ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await serve(page);
    await page.goto('https://gyms.mettleup.fit/');

    const foot = page.locator('footer.foot-bar');
    await foot.scrollIntoViewIfNeeded();
    await expect(foot).toBeVisible();
    await expect(foot).toContainText('Questions? Write to us: contact@mettleup.fit');
    await expect(foot.getByRole('link', { name: 'contact@mettleup.fit' })).toHaveAttribute('href', 'mailto:contact@mettleup.fit');
    // R-480: the 4 policy pages payment companies look for sit in the footer too.
    for (const [label, href] of [['Privacy', '/privacy'], ['Terms', '/terms'], ['Data agreement', '/data-agreement'], ['Refunds', '/refund'], ['Shipping and delivery', '/delivery'], ['Contact', '/contact'], ['About', '/about']]) {
      const link = foot.getByRole('link', { name: label, exact: true });
      await expect(link).toHaveAttribute('href', href);
      const box = await link.boundingBox();
      expect(box.height, `${label} is big enough to tap`).toBeGreaterThanOrEqual(18);
    }
    await page.waitForTimeout(300);
    await foot.screenshot({ path: `${DIR}/gyms-footer-${name}.png` });

    const line = page.locator('li', { hasText: "Trainers see each member's weekly progress" });
    await expect(line).toHaveCount(1);
    await expect(line.locator('[aria-label="included"]')).toHaveCount(1);
    await expect(line).not.toContainText('Coming');
    await expect(page.getByText('Gym sees who is progressing')).toHaveCount(0);
    // R-324 (4 Nov 2026): the member app's full list sits folded shut under "Everything in the member app".
    await page.locator('.panel summary').click();
    await line.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await line.locator('xpath=ancestor::div[contains(@class,"panel")][1]').screenshot({ path: `${DIR}/gyms-member-facts-${name}.png` });

    await noSideways(page);
    // UAT 5 Nov 2026: sections fade in as a visitor scrolls to them, so a whole-page picture showed them
    // as empty gaps. Reduced motion shows every section at once (the page's own rule), for an honest picture.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/gyms-page-${name}.png`, fullPage: true });

    // Each footer link opens its real page.
    await foot.getByRole('link', { name: 'Data agreement', exact: true }).click();
    await expect(page).toHaveURL('https://gyms.mettleup.fit/data-agreement');
    await expect(page).toHaveTitle(/Data agreement/);
    await page.goBack();
    await page.locator('footer.foot-bar').getByRole('link', { name: 'Privacy', exact: true }).click();
    await expect(page).toHaveTitle(/Privacy notice/);
    expect(errors).toEqual([]);
  });
}

// F201 (12 Nov 2026, R-469; live 13 Nov, R-480): the AI Assistant section with its three self-looping demos, and the price
// card that replaced the old third pack. Pictures: gyms-ai-assistant-*.png, gyms-pricing-yearly-*.png.
for (const [name, size] of [['phone', { width: 390, height: 844 }], ['computer', { width: 1280, height: 900 }]]) {
  test(`G3 AI Assistant section and price card, ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await serve(page);
    await page.goto('https://gyms.mettleup.fit/');

    const sec = page.locator('#assistant');
    // R-483 (13 Nov 2026): the AI Assistant comes right after the watch, BEFORE "Everything else, in one place".
    expect(await page.evaluate(() => {
      const ai = document.getElementById('assistant');
      const rest = document.getElementById('more-h')?.closest('section');
      const watch = document.getElementById('watch-h')?.closest('section');
      const after = (a, b) => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return after(watch, ai) && after(ai, rest);
    })).toBe(true);
    await sec.scrollIntoViewIfNeeded();
    // R-480: live now, so no "Coming soon" in the section or on the price cards' AI lines.
    await expect(sec).not.toContainText(/coming soon|not in the app yet/i);
    await expect(page.locator('.aiy .tag.soon')).toHaveCount(0);
    await expect(sec.locator('.as-cell')).toHaveCount(3);
    await expect(sec).toContainText('Speak in Hindi or English. Asking is free.');
    await expect(sec).not.toContainText(/diwali/i);

    // Each demo plays by itself: the card goes away, the owner's words type in, the card comes back and is done.
    const cell = page.locator('#as-renew');
    await cell.scrollIntoViewIfNeeded();
    const card = cell.locator('.as-card');
    await expect(card).not.toHaveClass(/\bin\b/, { timeout: 5000 });
    await expect(card).toHaveClass(/\bdone\b/, { timeout: 15000 });
    await expect(cell.locator('.as-t')).toHaveText('Rahul ka plan 3 mahine renew karo, 4500 cash');
    await expect(cell.locator('.as-made')).toHaveText('Receipt 1042 is made.');
    // ...and again, with no button to press.
    await expect(card).not.toHaveClass(/\bin\b/, { timeout: 8000 });
    await expect(card).toHaveClass(/\bdone\b/, { timeout: 15000 });
    await expect(page.locator('#as-ask .as-card')).toContainText('14 members owe ₹38,500');
    await expect(page.locator('#as-ask .as-card')).toContainText('Remind them politely');
    // A tap pauses a demo on its finished state (the page's own rule): pause all three for the picture.
    for (const id of ['#as-ask', '#as-msg', '#as-renew']) await page.locator(id).click();
    await expect(card).toHaveClass(/\bdone\b/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(300);
    await sec.screenshot({ path: `${DIR}/gyms-ai-assistant-${name}.png` });
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // R-476: the hero says what MettleUp is; every number in the stats names a published source.
    await expect(page.locator('.claim')).toContainText('MettleUp is advanced gym software');
    const stats = page.locator('.stats .stat');
    // R-480: two numbers only (the enquiry call-back "7x" came out), footnotes 1 and 2.
    await expect(stats).toHaveCount(2);
    await expect(page.locator('.stats')).not.toContainText('Oldroyd');
    await expect(page.locator('.stats .src')).toHaveCount(2);
    for (const i of [0, 1]) {
      const sup = stats.nth(i).locator('sup a');
      await expect(sup).toHaveText(String(i + 1));
      const ref = await sup.getAttribute('href');
      await expect(page.locator(ref)).toContainText(/(19|20)\d\d\./);
    }
    // The price cards: only Starter and Pro (R-474: the AI Assistant is a feature, not a price card).
    await expect(page.locator('#assistant .as-credits')).toContainText('every gym gets 20 AI credits once');
    await expect(page.locator('#assistant .as-credits')).toContainText('10 answers use 1 credit');
    const cards = page.locator('#cards');
    await cards.scrollIntoViewIfNeeded();
    await expect(cards.locator('.card')).toHaveCount(2);
    await expect(cards).not.toContainText('AI Assistant');
    await expect(cards).not.toContainText('₹149');
    await expect(cards).not.toContainText('Pro + AI');
    await expect(cards).not.toContainText('₹24,990');
    const yearlyLine = cards.locator('.aiy');
    await expect(yearlyLine.first()).toBeHidden();
    // R-483: the yearly switch names the free AI credits too (monthly stays the default).
    await expect(page.locator('#bill-m')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#bill-y')).toContainText('2 months free + free AI credits');
    await page.locator('#bill-y').click();
    await expect(yearlyLine).toHaveCount(2);
    await expect(yearlyLine.nth(0)).toContainText('+ 50 AI credits every month, free'); // Starter (R-473)
    await expect(yearlyLine.nth(1)).toContainText('+ 100 AI credits every month, free'); // Pro
    await expect(yearlyLine.first()).toBeVisible();
    await expect(page.locator('.found')).toContainText('100 free AI credits every month');
    await noSideways(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(300);
    await page.locator('#pricing').screenshot({ path: `${DIR}/gyms-pricing-yearly-${name}.png` });

    // Hindi: the words change; the owner's spoken lines stay as he says them.
    await page.locator('#lang').click();
    await expect(page.locator('#as-h')).toContainText('AI असिस्टेंट');
    await expect(page.locator('#bill-y')).toContainText('फ़्री AI क्रेडिट');
    // R-480 (13 Nov 2026): the AI Assistant is live, so the Hindi head has no "coming soon" tag either.
    await expect(page.locator('#assistant .as-head')).not.toContainText('जल्द आ रहा है');
    await expect(page.locator('#as-msg .as-t')).toHaveText('Kal gym band rahega, sabko batao');
    await sec.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await sec.screenshot({ path: `${DIR}/gyms-ai-assistant-hindi-${name}.png` });
    await noSideways(page);
    expect(errors).toEqual([]);
  });
}

test('G2 account-deletion page for Google Play, phone', async ({ page }) => {
  const errors = await serve(page);
  await page.goto('https://mettleup.fit/delete-account');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Delete your MettleUp account');
  for (const h of ['Delete it in the app', 'No app any more? Email us', 'What we delete', 'What is kept, and for how long']) {
    await expect(page.getByRole('heading', { name: h })).toBeVisible();
  }
  // R-680: the page names Settings twice (the steps list, then the one-go erase line); check the list's first step.
  await expect(page.locator('ol').getByText('Settings', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'contact@mettleup.fit' }).first()).toHaveAttribute('href', /^mailto:contact@mettleup\.fit/);
  await noSideways(page);
  await page.screenshot({ path: `${DIR}/delete-account-phone.png`, fullPage: true });
  expect(errors).toEqual([]);
});

// R-480 (13 Nov 2026, wording approved): the 4 policy pages are live. Each opens from the gym page's footer, carries
// the full legal menu, shows no draft line or blank slot, and fits a phone.
test('G4 policy pages (refunds, shipping and delivery, contact, about), phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await serve(page);
  for (const [label, path, heading] of [
    ['Refunds', 'refund', 'MettleUp refunds and cancellation'],
    ['Shipping and delivery', 'delivery', 'MettleUp shipping and delivery'],
    ['Contact', 'contact', 'Contact MettleUp'],
    ['About', 'about', 'About MettleUp'],
  ]) {
    await page.goto('https://gyms.mettleup.fit/');
    // (Opened by its address: on a phone the bottom "Start free" bar can sit over the footer.)
    const link = page.locator('footer.foot-bar').getByRole('link', { name: label, exact: true });
    await expect(link).toHaveAttribute('href', `/${path}`);
    await page.goto(`https://gyms.mettleup.fit/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    const main = page.locator('main');
    await expect(main).toContainText(`Last updated: ${path === 'refund' || path === 'about' ? '24 December' : '13 November'} 2026.`);
    await expect(main).not.toContainText(/DRAFT|TO CONFIRM|\[date|not approved/i);
    const nav = page.locator('nav');
    for (const item of ['Privacy notice', 'Terms', 'Data agreement', 'Refunds', 'Shipping and delivery', 'Contact', 'About', 'Delete your account']) {
      await expect(nav.getByRole('link', { name: item, exact: true })).toBeVisible();
    }
    if (path === 'contact') {
      await expect(main.getByRole('row', { name: /Customer-care phone/ })).toContainText('+91 86905 60741');
      await expect(main.getByRole('link', { name: '+91 86905 60741' }).first()).toHaveAttribute('href', 'tel:+918690560741');
      await expect(main).toContainText('Grievance Officer: Aakash Pahuja, Founder.');
      await expect(main.getByRole('row', { name: /Address/ })).toContainText('Jaipur, Rajasthan, India'); // R-483
    }
    await noSideways(page);
    await page.screenshot({ path: `${DIR}/policy-${path}-phone.png`, fullPage: true });
  }
  expect(errors).toEqual([]);
});

for (const [name, path, sel, en, hi] of [
  ['owner-data', '/', 'section.safe', 'We keep the main copy of your data in Mumbai.', 'हम आपके डेटा की मेन कॉपी मुंबई में रखते हैं।'],
  ['member-tick', '/member-site/index.html', 'p.trust', 'Saved in your MettleUp account', 'आपके MettleUp अकाउंट में सेव'],
  ['member-saved', '/member-site/index.html', 'ul.also', 'Sign in again on a new phone, and they come back.', 'नए फ़ोन पर फिर से साइन इन कीजिए, और वे वापस आ जाते हैं।'],
]) {
  test(`G5 R-1237: where the data is kept and saved, ${name}, English and Hindi, 360 wide`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const errors = await serve(page);
    await page.goto(`https://gyms.mettleup.fit${path}`);
    await page.addStyleTag({ content: '#dock { display: none !important; }' }); // the fixed bar would cover the words in the picture
    const part = page.locator(sel).first();
    await expect(part).toContainText(en);
    await part.scrollIntoViewIfNeeded();
    await noSideways(page);
    await part.screenshot({ path: `${DIR}/r1237-${name}-en.png` });
    await page.locator('#lang').click();
    await expect(part).toContainText(hi);
    await part.scrollIntoViewIfNeeded();
    await noSideways(page);
    await part.screenshot({ path: `${DIR}/r1237-${name}-hi.png` });
    expect(errors).toEqual([]);
  });
}

test('G6 R-1237: the member website says "coming soon" on an iPhone, with a next step and no TestFlight (R-1408)', async ({ browser }) => {
  const UA = {
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36',
  };
  for (const [phone, userAgent] of Object.entries(UA)) {
    const context = await browser.newContext({ userAgent, viewport: { width: 360, height: 800 } });
    const page = await context.newPage();
    const errors = await serve(page);
    await page.goto('https://gyms.mettleup.fit/member-site/index.html');
    const notes = page.locator('.note.ios');
    await expect(notes).toHaveCount(2);
    // R-1328: what is only true on an Android phone is not on an iPhone (the lines, and "Get it on Google Play" with its steps).
    const androidOnly = page.locator('.android-only');
    await expect(androidOnly).toHaveCount(9);
    for (const a of await androidOnly.all()) await (phone === 'android' ? see(a) : expect(a).toBeHidden());
    if (phone === 'android') {
      await expect(notes.first()).toBeHidden();
      await expect(page.locator('.iphone-only')).toBeHidden();
    } else {
      // Every word that shows, not only the marked parts: nothing sends an iPhone to Google Play.
      expect(await page.locator('body').innerText()).not.toMatch(/Google Play|For Android phones/);
      for (const [lang, words, link] of [['en', 'MettleUp is coming to the App Store soon.', 'See what you can do now'], ['hi', 'MettleUp जल्द App Store पर आ रहा है।', 'देखें कि अभी आप क्या कर सकते हैं']]) {
        if (lang === 'hi') await page.locator('#lang').click();
        await expect(page.locator('.iphone-only')).toContainText('App Store');
        expect(await page.locator('body').innerText()).not.toContain('TestFlight');
        for (const n of await notes.all()) await expect(n).toContainText(words);
        // R-1408: the page that says what an iPhone owner can do now.
        await expect(notes.last().getByRole('link', { name: link, exact: true })).toHaveAttribute('href', 'https://app.mettleup.fit/get-app');
        await see(notes.first());
        await noSideways(page);
        await page.screenshot({ path: `${DIR}/r1237-member-iphone-${lang}.png` });
        await page.locator('#get').screenshot({ path: `${DIR}/r1328-member-iphone-get-${lang}.png` });
      }
    }
    expect(errors).toEqual([]);
    await context.close();
  }
});

// R-1246 (24 Dec 2026): what is free, and for whom. The pictures are read by a person; the words are in accessWords.test.ts.
for (const [name, path, sel, en, hi] of [
  ['watch', '/member-site/index.html', '#watch', 'No MettleUp gym? The watch app is free for your first 30 days in the app.', 'जिम MettleUp पर नहीं है? MettleUp के पहले 30 दिन वॉच ऐप भी फ़्री है।'],
  ['get', '/member-site/index.html', '#get', 'The watch app and some extras stay free only if your gym uses MettleUp.', 'वॉच ऐप और कुछ एक्स्ट्रा फ़ीचर तभी फ़्री रहते हैं जब आपका जिम MettleUp पर हो।'],
  ['no-gym', '/member-site/index.html', 'section[aria-labelledby="gym-h"] .txt', 'more than 4 routines of your own need a gym that uses MettleUp.', 'अपने 4 से ज़्यादा रूटीन के लिए आपका जिम MettleUp पर होना चाहिए।'],
  ['hero', '/member-site/index.html', 'section.hero', 'For Android phones', 'Android फ़ोन के लिए'],
]) {
  test(`G7 R-1246: what is free on the member page, ${name}, English and Hindi, 360 wide`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const errors = await serve(page);
    await page.goto(`https://gyms.mettleup.fit${path}`);
    await page.addStyleTag({ content: '#dock { display: none !important; }' });
    const part = page.locator(sel).first();
    for (const [lang, words] of [['en', en], ['hi', hi]]) {
      if (lang === 'hi') await page.locator('#lang').click();
      await expect(part).toContainText(words);
      await part.scrollIntoViewIfNeeded();
      await noSideways(page);
      if (name === 'watch') {
        // On a phone the parts of this block get their order from the style: the note stands under the pills.
        const [chips, note] = [await page.locator('#watch .chips').boundingBox(), await page.locator('#watch-free').boundingBox()];
        expect(note.y).toBeGreaterThanOrEqual(chips.y + chips.height);
      }
      await part.screenshot({ path: `${DIR}/r1246-${name}-${lang}.png` });
    }
    expect(errors).toEqual([]);
  });
}

// R-1177: the watch says "Turn the crown" and no longer counts the sets. Both pages show its real screens of today.
for (const [name, path, en, hi] of [
  ['gyms', '/', 'They turn the crown.', 'वे क्राउन घुमाते हैं।'],
  ['members', '/member-site/index.html', 'Turn the crown.', 'क्राउन घुमाएं।'],
]) {
  test(`G7 R-1177: the watch on the ${name} page, English and Hindi, 360 wide`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const errors = await serve(page);
    await page.goto(`https://gyms.mettleup.fit${path}`);
    await page.addStyleTag({ content: '#dock, .dock { display: none !important; }' });
    const part = page.locator('section[aria-labelledby="watch-h"]');
    for (const [lang, words] of [['en', en], ['hi', hi]]) {
      if (lang === 'hi') await page.locator('#lang').click();
      await part.scrollIntoViewIfNeeded();
      await expect(part.locator('#watch-beats')).toContainText(words);
      await expect(part.locator('#watch-scene .watch')).not.toHaveAttribute('aria-label', /[0-9] of [0-9]/);
      const sizes = await part.locator('.face img').evaluateAll((all) => Promise.all(all.map(async (i) => { i.loading = 'eager'; await i.decode(); return i.naturalWidth; })));
      expect(sizes.length).toBeGreaterThan(2);
      expect(sizes.every((w) => w === 360)).toBe(true);
      await noSideways(page);
      await part.screenshot({ path: `${DIR}/r1177-watch-${name}-${lang}.png` });
    }
    expect(errors).toEqual([]);
  });
}

test('G7 R-1423: the gym page offers setup support and promises no visit, English and Hindi, 360 wide', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const errors = await serve(page);
  await page.goto('https://gyms.mettleup.fit/');
  await page.addStyleTag({ content: '#dock, .dock { display: none !important; }' });
  const ask = page.locator('details').filter({ has: page.locator('summary[data-hi*="सेटअप सपोर्ट"], summary[data-hi*="सेटअप में मदद"]') });
  const start = page.locator('#start');
  for (const [lang, q, answer, line, form] of [
    ['en', 'Do you help with setup?', 'Yes, we provide setup support. Leave your number below.', 'Set it up yourself in 2 minutes. We also provide setup support.', 'Need setup support?'],
    ['hi', 'क्या आप सेटअप में मदद करते हैं?', 'हाँ, हम सेटअप सपोर्ट देते हैं। नीचे अपना नंबर दीजिए।', 'खुद 2 मिनट में सेटअप करें। हम सेटअप सपोर्ट भी देते हैं।', 'सेटअप सपोर्ट चाहिए?'],
  ]) {
    if (lang === 'hi') await page.locator('#lang').click();
    await expect(ask.locator('summary')).toHaveText(q);
    await expect(ask.locator('p')).toHaveText(answer);
    await expect(start.locator('.lede')).toHaveText(line);
    await expect(start.locator('.f-h')).toHaveText(form);
    await expect(page.locator('body')).not.toContainText(lang === 'hi' ? 'आपके जिम में आपके साथ' : /set it up with (you|me)/);
    await ask.scrollIntoViewIfNeeded();
    if (lang === 'en') await ask.locator('summary').click();
    await noSideways(page);
    await ask.screenshot({ path: `${DIR}/r1423-question-${lang}.png` });
    await start.screenshot({ path: `${DIR}/r1423-start-${lang}.png` });
  }
  expect(errors).toEqual([]);
});

test('G7 R-1246: the Pro mark in the list of the member app, English and Hindi, 360 wide', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const errors = await serve(page);
  await page.goto('https://gyms.mettleup.fit/');
  await page.addStyleTag({ content: '#dock, .dock { display: none !important; }' });
  const list = page.locator('section[aria-labelledby="own-h"] details');
  await list.locator('summary').click();
  for (const lang of ['en', 'hi']) {
    if (lang === 'hi') await page.locator('#lang').click();
    await expect(list.locator('.tag.pro')).toHaveCount(2);
    await see(list.locator('.tag.pro').first());
    await noSideways(page);
    await list.screenshot({ path: `${DIR}/r1246-pro-${lang}.png` });
  }
  expect(errors).toEqual([]);
});
