/**
 * "What's new" in the admin app (R-148, picked by the owner 28 Oct 2026). Mirrors the member app's
 * apps/mobile/src/lib/whatsNew.ts: a small typed list, newest first, and a one-time card.
 *
 * The admin app has no version number of its own (it is a web page, updated by each deploy), so an
 * update is named by its day: `id` is that day (YYYY-MM-DD, sorts as text). The newest entry in the
 * list IS the version this browser runs, because the list ships inside the page.
 *
 * - The first time the admin app opens after an update, Today shows a short card with what changed
 *   since the update this browser last saw (at most SHOWN_UPDATES updates). "Got it" hides it until
 *   the next update.
 * - Like the member app, the first update a browser ever meets is only remembered, never announced:
 *   a new owner has nothing "new", and the admin journeys (fresh browsers) must not see a card that
 *   moves every screen. So the card shows from the NEXT update on. Settings → What's new keeps the
 *   whole list to read at any time.
 *
 * Add an update at the TOP of ADMIN_NEWS when it is deployed. Words: member-words skill (R-98): say
 * where, then what it does for the owner or the desk; one short line each; page names as the app shows them.
 */

/** One change, in one short sentence. `go`: a button that opens the page where it is. */
export interface AdminNewsLine {
  text: string;
  go?: { label: string; path: string };
  /**
   * F198 (R-389): a NEW feature, never a fix. With a `go` path it puts small dots on the way to that page
   * (menu, Settings row, page heading) for 30 days, until the owner opens it (logic/newDots.ts).
   */
  feature?: true;
  /**
   * R-765 (A-62): a fix or change for one kind of phone ("On iPhone, ..."). The line stays out of the card and
   * Settings → What's new until `proof` records a real test on that kind of phone (the member app's rule).
   */
  deviceFix?: DeviceFix;
}

/** R-765: a real test on a real phone: which phone, the day with its year ("3 Dec 2026"), and what was tried. */
export interface DeviceProof {
  device: string;
  date: string;
  what: string;
}

/** R-765: the kind of phone a line is about ("iPhone"), and its proof once tested. */
export interface DeviceFix {
  on: string;
  proof?: DeviceProof;
}

/**
 * R-765: words that name one kind of phone. The member app (apps/mobile/src/lib/whatsNew.ts) and the release check
 * (scripts/ci/release_notes_check.py) keep the same text; a test checks the three agree.
 */
export const PHONE_KIND_WORDS =
  String.raw`\b(?:some|certain|older|a few|many|most) (?:android )?(?:phones|watches|devices)\b|\bphones (?:that|which|where)\b|` +
  String.raw`\b(?:oppo|oneplus|one plus|samsung|galaxy|xiaomi|redmi|poco|vivo|iqoo|realme|motorola|nokia|pixel|huawei|tecno|infinix|` +
  String.raw`iphones?|ipads?|ios|android \d+)\b`;
const PHONE_KIND = new RegExp(PHONE_KIND_WORDS, 'i');
const PROOF_DATE = /^\d{1,2} [A-Z][a-z]{2} \d{4}$/;
/** Words that say nothing about WHICH phone, so they never make a proof's phone match the line's. */
const NOT_A_NAME = new Set(['phone', 'phones', 'android', 'and', 'the', 'some', 'with', 'watch', 'watches', 'older', 'owner',
  'owners', 'real', 'cloud', 'test', 'emulator', 'device', 'devices', 'screen', 'home', 'safari', 'app']);

/** R-765: true when the words name one kind of phone ("On iPhone", "On some phones", "Android 14"). PURE. */
export function namesPhoneKind(text: string): boolean {
  return PHONE_KIND.test(text);
}

/** The words of a phone's name that tell phones apart ("Android 14" stays one word: "android14"). */
function names(s: string): Set<string> {
  return new Set((s.toLowerCase().replace(/android (\d+)/g, 'android$1').match(/[a-z0-9]+/g) ?? []).filter((w) => w.length >= 3 && !NOT_A_NAME.has(w)));
}

/** R-765: why this line may not be shown yet; null when it may. The member app's rule, word for word. PURE. */
export function phoneProofProblem(line: Pick<AdminNewsLine, 'text' | 'deviceFix'>): string | null {
  const fix = line.deviceFix;
  if (!fix) return namesPhoneKind(line.text) ? `"${line.text}" names a kind of phone but has no deviceFix` : null;
  const on = names(fix.on);
  if (on.size === 0) return `"${line.text}": deviceFix.on "${fix.on}" names no phone; write the kind, like 'iPhone'`;
  const p = fix.proof;
  if (!p) return `"${line.text}" is about ${fix.on} and was never tested on a real one`;
  if (![...names(p.device)].some((w) => on.has(w))) return `"${line.text}": the proof was on "${p.device}", not on ${fix.on}`;
  if (!PROOF_DATE.test(p.date.trim())) return `"${line.text}": the proof's date "${p.date}" needs day, month and year`;
  if (!p.what.trim()) return `"${line.text}": the proof does not say what was tested`;
  return null;
}

/** R-765: each update without the lines that may not be shown yet ([phoneProofProblem]). Fails closed. PURE. */
export function provenLinesOnly<E extends { lines: readonly Pick<AdminNewsLine, 'text' | 'deviceFix'>[] }>(entries: readonly E[]): E[] {
  return entries.map((e) => ({ ...e, lines: e.lines.filter((l) => phoneProofProblem(l) === null) }) as E);
}

export interface AdminNewsEntry {
  /** The day it went live, YYYY-MM-DD, and a letter from b on for a later deploy of the same day. Also what "seen" remembers. */
  id: string;
  lines: readonly AdminNewsLine[];
}

/**
 * Newest first. member-words: Gemini second opinion + facts checked against the commits (28 Oct 2026).
 * R-765: a line about one kind of phone carries deviceFix and shows nowhere until proof records a real test on it.
 */
export const ADMIN_NEWS: readonly AdminNewsEntry[] = provenLinesOnly([
  {
    // F685 (panel-page-videos). If it goes out on a later day, this id becomes that day. Words: member-words.
    id: '2027-01-02',
    lines: [
      {
        text: 'New: many pages now have a short Hindi help video. Tap the play button beside the page title. All the videos are also in Help and feedback.',
        go: { label: 'Open Members', path: '/members' },
        feature: true,
      },
    ],
  },
  {
    // F673 and F683 (challenge-days-right), live with 0236 and 0237. If it goes out on a later day, this id becomes that day.
    id: '2027-01-01',
    lines: [
      {
        text: 'You can now give 0 to 365 free days in a challenge, for any goal that members can reach. A challenge can also start up to 21 days back, and the workouts since that day count.',
        go: { label: 'Open Challenges', path: '/challenges' },
      },
      {
        text: 'Is a number in your running challenge wrong? Tap “Replace this challenge”. The old one ends and the new one starts in one step.',
      },
      {
        text: 'The list of winners is now final at 12 noon on the day after the last day, so workouts that arrive late still count. The owner then gets an alert and a line on Today.',
      },
      {
        text: 'A member who joins again on a new phone keeps their count in a challenge. A member who comes only with a pass takes part, but gets no free days.',
      },
      {
        text: '“Copy this list” copies names and results only, so you can post the winners in your members’ group. The phone numbers stay on the page for you.',
      },
      {
        text: 'Before you give free days to a winner, the admin app asks you if that member got days by hand already.',
      },
      // R-1402 (gym-feed): the page opens with 0239. The app version with the feed comes later, and the line says so.
      {
        text: 'New page: Gym feed. Members can switch on a feed and see each other’s workouts. Open Gym feed to see what they post, answer reports and remove a post. The feed opens for members with the next app version.',
        go: { label: 'Open Gym feed', path: '/feed' },
      },
    ],
  },
  {
    // R-1415 (F658, calm-today and stopped-coming-alert), live with 0230 on Aakash's yes to question 88. If it goes out on a
    // later day, this id becomes that day. Words: member-words.
    id: '2026-12-31',
    lines: [
      {
        text: 'Today is shorter now. “Needs you” starts with the most usual jobs: people who want to join, people to add, and pause or renewal requests. Each line has one button, and the button starts the job.',
      },
      {
        text: 'Today now has the list “Stopped coming”. It names members who stay away longer than is usual for them, so you can send a message before they leave.',
      },
      {
        text: 'Every part of Today is still there. The other parts, like your numbers, the AI Assistant and your gym code, are closed rows now. Tap a row to open it.',
      },
      {
        text: 'You now get an alert when members stop coming, so you can write to them before they leave. It comes at most once a day, between 10 am and 12 noon, and only when one more member stops coming.',
        go: { label: 'Open the list', path: '/attendance/risk' },
      },
      {
        text: 'You choose how often this alert comes. In Settings, under “Alerts from your members”, pick “Every day”, “Once a week, on Monday” or “Never”.',
        go: { label: 'Open Settings', path: '/settings' },
      },
      {
        text: 'Visits, “Stopped coming”: members from the alerts of the last 7 days stand first and say “Just added”. “Message” now opens a ready message, not an empty chat.',
      },
      {
        // R-1422 (F662): only when 0234 is live before this panel.
        text: 'Workout offer: you now choose the numbers more freely. Ask for 2 to 60 workouts within 2 to 90 days, and give 1 to 30 extra days. An offer that already runs keeps its numbers.',
        go: { label: 'Open Workout offer', path: '/messages/offer' },
      },
    ],
  },
  {
    // R-1390 to R-1396, live after 0224 on Aakash's yes of 29 Dec 2026, 20:28 ("Yes, put it live"). If it goes out on a later
    // day, this id becomes that day. Not said here: R-1360 (it waits for the online payments). Words: member-words.
    id: '2026-12-30',
    lines: [
      {
        text: 'Shop: if an order was marked “Collected” by mistake, the owner can put it back within 7 days. In the Shop, choose “Collected”, then tap “Mark as not collected” on that order.',
        go: { label: 'Open Shop', path: '/shop' },
      },
      {
        text: 'When you cancel a plan that still had money to pay, “Fees due” in “Your numbers” now shows how much was written off.',
      },
      {
        text: 'Messages: “Plans ended in the last 45 days” now counts the same members as Today. Before, it counted only the last 30 days.',
      },
      {
        // R-1391 (kept-words).
        text: 'AI Assistant: when you change the words of a message yourself, “Shorter”, “Hindi” and “Both” now work on your words. A request that you typed but did not send stays in the box when you close the AI Assistant.',
      },
      {
        // R-1392 (not-twice-in-sight).
        text: 'Before you send a WhatsApp message, the box now says when the member’s MettleUp app sends them the same reminder by itself. So you do not have to tell them twice.',
      },
      {
        // R-1395 (small-lists-and-words).
        text: 'Members: when you add a batch for a member, “+ New batch” is now the first choice, so it is always on your screen.',
      },
      {
        text: 'On weak internet, the admin app opens after 6 seconds with the copy that is on your device. Before, the screen could stay white for much longer.',
      },
      {
        // R-1393 (folded-news).
        text: 'Notifications: “What’s new” is now one closed line. A small dot shows when there is something new.',
      },
    ],
  },
  {
    // R-1329, the first panel deploy after the one of 27 Dec 2026. R-1253, R-1251 and R-1250 are live since 25 Dec 2026;
    // their lines were forgotten in that deploy, so they stand here. If it goes out on a later day, this id becomes that day. Words: member-words.
    // With it, after 0219 to 0223: R-1363, R-1364, R-1366 to R-1369, R-1380. Not said here: the online payments (R-1381), they are switched off.
    id: '2026-12-28',
    lines: [
      {
        text: 'When you verify your number with WhatsApp and come back a few minutes late, the panel now still accepts your message. Before, you had to send it again.',
      },
      {
        text: 'If a member types one number but sends the WhatsApp message from another number, WhatsApp now answers and says what to do. Before, no answer came.',
      },
      {
        text: 'Orders: each open order now stays on your list until you hand it over or cancel it, also when many newer orders came after it.',
        go: { label: 'Open Shop', path: '/shop' },
      },
      {
        text: 'Joined online: when your desk already added this person, the request says so, and you can close it with one tap.',
      },
      {
        text: 'Did you give free days by hand for a workout offer or a challenge? You can now mark the reward as given, so nobody gives the days again.',
      },
      {
        text: 'If a phone still has a payment that was taken without internet, its sign-in page now says so. When the gym owner signs in there with internet, the payment is sent, or the top of the page says why not.',
      },
      {
        text: 'If your gym was closed for 3 days or more, “Stopped coming” usually does not count these days. Members who could not come are not on the list because of them.',
      },
      {
        text: 'Challenges can now count visits: each day a member comes to your gym counts once, however they check in. Turn on “Check-in habit” with one tap.',
        go: { label: 'Open Challenges', path: '/challenges' },
      },
      {
        text: 'Import from Excel: “Undo this import” now gives a plan its old price back, and it keeps every member who already uses the MettleUp app.',
      },
      {
        text: 'AI Assistant: when many members have the same name, you now see how many there are, and you can pick any of them.',
      },
      {
        text: 'In “Messages & offers”, each message under “Sent in the app” now has a WhatsApp button for members without the app. It stays for 7 days after the message goes out.',
        go: { label: 'Open Messages & offers', path: '/messages' },
      },
      {
        text: 'Your first 2 personal messages a day to a member, like “Well done”, no longer use up your gym’s 10 messages a day, and they show on the member’s phone.',
      },
      {
        text: 'Every challenge winner now gets a notification on their phone.',
      },
      {
        text: 'Help and feedback, “MettleUp access”: the list now also shows when MettleUp confirmed a payment, worked on a delete request, or changed your AI limits or your web page.',
      },
      {
        text: '“MettleUp access” now says exactly which looks at your records it lists, and which it does not.',
        go: { label: 'Open Help and feedback', path: '/feedback' },
      },
      {
        // R-1157 (leaderboard-kg-you-lift): this deploy ships the hint; the app part comes with 0.88.0.
        text: 'From app version 0.88.0, "Kg lifted" counts only the added weight for pull-ups and dips. A member\'s number can go down when they update the app.',
        go: { label: 'Open Challenges', path: '/challenges' },
      },
      {
        text: 'Older app versions still count body weight. So in a running kg challenge, a member who updates the app can drop below the goal. The owner can then add the free days for that member by hand.',
      },
      {
        // F444 (iphone-gym-alerts, design R13): owners hear at least 7 days before that Apple will carry their messages too, as the data
        // agreement promises. It tells of a new company, not of something that works now, so it needs no phone proof.
        text: 'After 12 January 2027, Apple will carry your messages, offers and replies to Apple phones with the newest app, as Google does for Android phones. Your data agreement names Apple too. You do not need to do anything.',
      },
    ],
  },
  {
    // The panel deploy of question 30 (R-1311, R-1313 to R-1316, R-1065, R-1310, R-1259, R-1210 line 4), after 0211 and 0215; 0209 follows it.
    // R-1208 (check-in by location) is in the same deploy; its line waits for the app. Words: member-words.
    id: '2026-12-27',
    lines: [
      {
        text: 'On Today, a person under “Joined online” now has “Call later” and “Decline”. With “Call later” you pick a day, and the person is back on Today on that day.',
      },
      {
        text: '"Change buttons" on Today now sets the quick buttons for every phone and computer of your gym. Open it once and tap "Done" to share your buttons.',
      },
      {
        text: '“Needs you” on Today now tells you how many people to call today. Tap the line to see them.',
        go: { label: 'Open Enquiries', path: '/enquiries' },
      },
      {
        // R-1259: live since the panel of 26 Dec 2026, which had no line for it.
        text: '“Numbers to confirm” on Today now tells you when the name in the app is not the name on your member list. Before you tap “Yes, it’s theirs”, ask this person for their full name.',
      },
      {
        text: '“Messages to send” now counts only the members you have not sent that message to yet. In “Talk to these members”, people you wrote to in the last 3 days stand at the end.',
      },
      {
        text: 'When you import members from Excel, you now see how much they owe before you add them. Tap "See who" to read every name.',
        go: { label: 'Open Import members', path: '/members/import' },
      },
      {
        text: 'If your file has a price but does not say who has paid, the import page asks you once. Members do not show as owing money by mistake.',
      },
      {
        text: '"Collected" now counts only the money you took in MettleUp. Payments from your old records stay on the member\'s page, marked "Imported".',
      },
      {
        // R-1313.
        text: '“Pay MettleUp” now shows the right price for each branch. Your first branch pays the full price, and each extra branch pays half.',
        go: { label: 'Open Pay MettleUp', path: '/settings/mettleup' },
      },
      {
        // R-1310.
        text: 'A new branch is free until your first branch’s free trial ends, and for at least 7 days. After that it needs its own MettleUp plan, at half price. “Add a branch” now shows the day.',
        go: { label: 'Open Settings', path: '/settings' },
      },
      {
        text: 'If you typed something in a member, payment or enquiry form, the panel asks before it closes the form.',
      },
      {
        text: 'On a shared computer, alerts now start again when the next person from your gym signs in. If the admin app is open all day on your desk, reload the page once now.',
      },
      {
        // R-1210 line 4: the round invite button.
        text: 'On a phone, the invite button is now a small round button with a QR sign, so it covers less of the page.',
        go: { label: 'Open Invite members', path: '/settings/invite' },
      },
    ],
  },
  {
    // The panel deploy of 26 Dec 2026 (R-1212 + R-1334: both links are set in deploy/panel/helpVideos.js in this commit; R-1267;
    // R-1261; R-1244, after 0194; R-1321; R-1211 part 2 after 0205; R-1210; R-1181 with 0177; R-1320). If it goes out on a later day, this id becomes that day. Words: member-words.
    id: '2026-12-26',
    lines: [
      {
        text: 'Help and feedback now has short Hindi videos for new members. Watch one yourself, or send it to a member on WhatsApp.',
        go: { label: 'Open Help and feedback', path: '/feedback' },
      },
      {
        text: 'When you book or cancel a personal-training class, a WhatsApp message for the member now opens, ready to send.',
      },
      {
        text: 'If you cancel a receipt and the internet stops, MettleUp now keeps it on that device and saves it when the internet is back.',
      },
      {
        text: 'Add member: for a birth date under 18, type the name of the parent or guardian who agreed. The member’s page shows the name and the day.',
      },
      {
        text: 'The button “Check workout code” is no longer on a member’s page: the app stopped showing that code. To give free days, use “Freeze / extra days”.',
      },
      {
        text: 'When you correct a diet or workout plan several times within 30 minutes, members now get one pop-up about it, not one for each correction.',
      },
      { text: 'If you put a shop order back and mark it ready again later, the member now gets a new pop-up.' },
      { text: 'Workout report: the member’s page now says if the member cannot see your question in the app, and what to do.' },
      {
        text: 'Import from Excel: if your file also has a sheet with enquiries, your list of members now opens first.',
        go: { label: 'Open Import from Excel', path: '/members/import' },
      },
      { text: 'Add member: if a detail was not saved, the form now says which one.' },
      {
        text: 'Tap "Send on WhatsApp" on a receipt, and the member now gets a short message with a private link. It opens the full receipt in any browser, with no app and no sign-in.',
      },
      {
        text: 'If money is still due and you have added your UPI ID, the member can also pay by UPI from the receipt link and show the payment to your front desk.',
      },
      {
        text: 'The terms and the data agreement for gyms are new (24 Dec 2026). They now say who can reach your gym’s records for work on our servers. One owner accepts them once for the whole business. Staff are not asked.',
      },
      {
        text: 'When the MettleUp team replies to your question, a dot on the bell now tells you. You see your questions and our replies on every device where you sign in.',
        go: { label: 'Open Help and feedback', path: '/feedback' },
      },
    ],
  },
  {
    // The panel deploy of the evening of 25 Dec 2026 (R-829, R-1198 to R-1207, R-1256), after 0196, 0197, 0198 and 0199. If it goes
    // out on a later day, this id becomes that day. 24 waiting lines became 10. Words: member-words.
    id: '2026-12-25',
    lines: [
      {
        text: 'Today, Visits and the WhatsApp box now show who opened WhatsApp for a member and when, so nobody sends the same message twice.',
      },
      {
        text: 'When an alert rings, the open page now shows the new request, order or complaint at once.',
      },
      {
        text: 'When you edit a member, a plan or your gym details, MettleUp now saves only what you changed. Please load the page again once on each computer (Reload), so that it has this version.',
      },
      {
        text: 'When you approve a renewal from the app, or renew with the AI Assistant, you now see what the member still owes on an old plan.',
      },
      {
        text: 'Today now tells you when no phone or computer of your gym gets alerts, with a button to turn them on.',
      },
      {
        text: 'An Excel import now shows each new plan with its length before you add the list.',
      },
      {
        text: 'When MettleUp is updated while you have it open, a line at the top now says so, with a Reload button.',
      },
      {
        text: 'Requests from the app now say what they are and who asks, for example "Pause request from Ravi Kumar". Your member gets your answer on their Android phone within seconds.',
      },
      {
        text: 'When a member changes from one pass company to another, the earlier visits now stay with the company they were made for.',
        go: { label: 'Open Pass visits', path: '/attendance/pass' },
      },
      {
        text: 'We also repaired many small things in Members, Visits, the Sell form, Messages & offers and the AI Assistant.',
      },
    ],
  },
  {
    // R-1188: the id is the day of its own panel deploy (after the evening one of that day). No button: the question comes by itself.
    id: '2026-12-24d',
    lines: [
      {
        text: 'Safer new PIN: if someone asks for a new PIN on a new phone, you see it at once and can stop it.',
      },
    ],
  },
  {
    // The evening deploy of 24 Dec 2026: needs 0189 live and HQ deployed first (EVENING-DEPLOY). If it goes out on a later day, this id
    // becomes that day. Words: member-words.
    id: '2026-12-24c',
    lines: [
      // R-1189, slice 1b
      {
        text: 'After you save a new member, a button opens the next request to join of the day.',
      },
      // R-1189, slice 2 (F583, 0189)
      {
        text: 'When a person joins in the app and also asks you to add them, you now get one alert, not two: the alert for their request.',
      },
      // R-1194 (call-me-to-sign-in)
      {
        text: 'If you ever cannot sign in, you can now ask us to call you. On the sign-in page, tap “Forgot your PIN?”, then “Can’t use WhatsApp? Other ways back in”.',
      },
      // R-1241 (id-numbers-stay-out)
      {
        text: 'Import members from Excel: Aadhaar numbers in Hindi digits and PAN numbers with spaces are now left out too, and the file “Download skipped rows” has no Aadhaar or PAN numbers in it.',
        go: { label: 'Open Import from Excel', path: '/members/import' },
      },
    ],
  },
  {
    // The second panel deploy of 24 Dec 2026 (the night of 23-24 Dec): needs 0179, 0182 and, right after it, 0192 live. The letter
    // keeps it apart from the update of that morning, so a browser that saw that one shows this one too. Words: member-words.
    id: '2026-12-24b',
    lines: [
      // R-1182 (0182)
      {
        text: 'When you renew a member on their page, their renewal request from the app now closes by itself.',
      },
      {
        text: 'If you already did what a request asks for, "Approve" asks you before it adds anything a second time.',
      },
      // R-1183
      {
        text: 'If a payment taken without internet could not be saved, the member\'s page, Dues and "Collect payment" now say so on that device.',
      },
      // R-1186
      {
        text: '"Fees due" no longer counts a plan that has not started. This is also true in "Your numbers" and in the Monday summary, so these numbers can go down. The money is not lost.',
      },
      {
        text: 'Today and Dues now show that money apart, as "Booked, not started". It counts as due when the plan starts, or on its pay-by day.',
        go: { label: 'Open Dues', path: '/money/dues' },
      },
      {
        text: 'When you renew a member who still owes money on another plan, the form now shows that amount before you save.',
      },
      {
        text: 'A member who already bought their next plan no longer shows as expiring, also when the new plan starts some days later.',
      },
      {
        // R-1192 (F587, view-receipt-button).
        text: 'Each payment in Money and on a member’s page now has “View receipt”. From there you can print the receipt or send it on WhatsApp.',
        go: { label: 'Open Money', path: '/money' },
      },
      // R-1190 (F586)
      {
        text: 'Every page now has a button at the bottom right: “Invite & QR poster” on a computer, and a small round button with a QR sign on a phone. It opens your gym’s invite link and QR poster.',
        go: { label: 'Open Invite members', path: '/settings/invite' },
      },
      // R-1189 (F582, F583)
      {
        text: 'When you open a request to join, the form now starts at the step that needs you.',
      },
      {
        text: "A tap on an alert about a request now opens that request, also when the admin app was open for days.",
      },
      // R-1191 (F588)
      {
        text: 'You can now remove a news line from “Latest from your members” on the Today page: tap the X on that line.',
      },
      // R-1235 (F569, 0192)
      {
        text: 'When you pay for your MettleUp plan by UPI or bank transfer, owners now get an alert as soon as MettleUp confirms the payment, or says that it could not. Before, you had to open “Pay MettleUp” to see the answer.',
        go: { label: 'Open Pay MettleUp', path: '/settings/mettleup' },
      },
      // R-1224 (F552, 0179)
      {
        text: 'You now get an alert in the bell at once if MettleUp opens your records in an emergency. It says for how many minutes, and “MettleUp access” shows the reason. Before, you had to open that list to see it.',
        go: { label: 'Open Help and feedback', path: '/feedback' },
      },
    ],
  },
  {
    // R-1220 (F480; owner, 23 Dec 2026: "which really broke the QR journey"): the gym link pages ask the phone itself.
    // Words: openspec/changes/phone-in-computer-mode, tasks.md 2.7.
    id: '2026-12-24',
    lines: [
      {
        text: "Invite members: your gym's QR poster now opens Google Play on more Android phones, also when the phone's browser is set to show computer pages.",
        go: { label: 'Open Invite members', path: '/settings/invite' },
      },
      // R-1180 (F478 and F482): live with the panel deploy of 23 Dec 2026, 23:20 IST (0175 live at 23:12); the lines follow here.
      {
        text: 'On Today, a tap on a line under "Needs you" now opens that person\'s request. If several people wait, it shows their list.',
      },
      {
        text: 'When someone joins your gym in the MettleUp app, you now get an alert within about 2 minutes, not the next day. It says if their phone number is on your member list.',
      },
    ],
  },
  {
    // R-1082 (1b, F425) and R-1103 (F452 + F453): out of ADMIN_NEWS_PENDING once members had app 0.86.0 (public on
    // Google Play 22 Dec 2026, 20:37 IST). Goes live with the iPhone gym QR switch. Words: member-words.
    id: '2026-12-23',
    lines: [
      {
        text: 'Members whose number is not on your list can now ask you from the app. Add them or fix their number from “Today”.',
      },
      {
        text: 'Add member: the plan price shows only once you pick a plan, and the photo is on the name step.',
      },
      // R-1125 (F470 his pick "Two cards", F455; 22 Dec 2026): the receipt, a later panel deploy of the same day (ids are
      // one per day; if that deploy is on another day, these 3 lines get their own entry). Words: member-words.
      {
        text: 'Payment receipts have a new layout with two cards. The first shows the amount paid and what is still due. The second shows the membership and its dates. Your gym’s logo shows too, if you added one in "Branding".',
      },
      {
        text: 'In "Collect payment", cash has no box for a payment number any more. For a card payment, the box asks for the last 4 digits, and the receipt shows "Card ending 4411".',
      },
      {
        text: 'The WhatsApp receipt now names the member’s plan, its dates, the plan total and what is still due on it.',
      },
    ],
  },
  {
    // R-1123 (first-day-fixes, owner "Yes, both A", 21 Dec 2026): help questions per person. Moved from
    // ADMIN_NEWS_PENDING for the panel deploy of 22 Dec 2026. Words: member-words.
    id: '2026-12-22',
    lines: [
      {
        text: 'Help and feedback: on a shared computer, each person now sees only their own questions in “Your questions”, and signing out clears them.',
        go: { label: 'Open Help and feedback', path: '/feedback' },
      },
      // R-1124 (F469; owner, 22 Dec 2026: "clicking on see request does not open their own card to start actioning"):
      // the second panel deploy of the same day (ids are one per day). Words: member-words.
      {
        text: 'Tap "See request" in the bell, and that person\'s request now opens. You no longer have to look for it on Today.',
      },
      {
        text: 'The "Needs you" list at the top of Today now also shows requests to join online.',
      },
    ],
  },
  {
    // R-1007 (owner, 12 Dec 2026: "yes to all 5, start building", bell Option A; 13 Dec 2026 ~23:35 IST: "Okay do it",
    // put the new bell live by 8 am). Admin panel deploy 14 Dec 2026. Words: member-words, plain English.
    id: '2026-12-14',
    lines: [
      {
        text: 'The bell now sorts your alerts into three groups: "Do now", "Do today" and "For your info". Each job has one button that opens the page where you do it.',
      },
      {
        text: 'The bell number now counts only what waits for you. News from MettleUp shows as a dot, not a number.',
      },
      {
        // R-1053 (owner, 14 Dec 2026 09:29 IST: "Yes build it...and release it in 1 hour").
        text: 'Invite members has a new front-desk QR poster. It shows your members what the free app does for them. Print it on A4.',
        go: { label: 'Open Invite members', path: '/settings/invite' },
      },
    ],
  },
  {
    // R-861 (owner, 12 Dec 2026 morning: "Do it, I approve the wording", and yes to putting the AI privacy fix live):
    // the birthday idea skips members who get the automatic wish; the data agreement is version 2026-12-12 (0157 must be
    // live first), so every owner is asked once more at sign-in (TermsGate), like the 2026-11-10 entry. Not listed: the
    // shared AI privacy filter (nothing to see). If another deploy adds a 2026-12-12 entry, merge the lines into one.
    id: '2026-12-12',
    lines: [
      {
        text: 'Birthday wishes now skip members who already get the automatic wish.',
      },
      {
        text: 'We updated the data agreement for gyms: it now names every AI company that sees your records. The next time you sign in as the owner, please read it and tick "I agree" again. Your staff are not asked.',
      },
    ],
  },
  {
    // Admin panel deploy 10 Dec 2026 (owner, 10 Dec 2026 midday IST: "Yes I approve all 4 live changes"): R-950 gym
    // phone step (moved from ADMIN_NEWS_PENDING; the app side is promised only for "the next app update") and the
    // Enquiries pay line; R-946 saves once; R-945 messages kept 180 days and Today paid online after 45 days. Not listed:
    // R-914 (his What's new line is not approved), R-947 (switched off), R-950 renewal requests (they need the next app
    // update to arrive). Words: member-words + Gemini clarity check, 10 Dec 2026.
    id: '2026-12-10',
    lines: [
      {
        text: '“Set up your gym” has a new step, “Add your gym’s phone number”, with a WhatsApp switch. After the next MettleUp app update, people not on your member list, or whose plan ended, can call or WhatsApp you.',
        go: { label: 'Open Set up your gym', path: '/setup' },
      },
      {
        text: 'Enquiries: people who asked to join online now show how they pay: “Pays at the desk”, “Paid online”, or “Says they paid by UPI”. For that last one, check your bank or UPI app before you save the payment.',
        go: { label: 'Open Enquiries', path: '/enquiries' },
      },
      {
        text: 'If the internet drops while you save or send something, tapping again never saves it twice. When we cannot tell if it went through, you see “We could not confirm this was sent.”',
      },
      {
        text: 'Messages from members that you have not answered now stay on your list for up to 180 days.',
      },
      {
        text: 'On Today, a person who joined and paid online now still shows as paid after 45 days.',
      },
    ],
  },
  {
    // Admin panel deploy 6 Dec 2026 (owner, 6 Dec ~08:10 IST: "5. Server steps: Yes, do all three"): R-921 quick-buttons
    // sheet forgets the last press when it opens; R-788 G2 panel exercise picker Hindi/Hinglish words. Not listed: R-795
    // (AI prompt fences, nothing to see; the member coach stays off), R-917 help/invite text (behind INVITE_GYM_FIRST, off).
    // Words: member-words + Gemini, 6 Dec 2026.
    id: '2026-12-06',
    lines: [
      {
        text: 'Today: in “Change buttons” under “Quick buttons”, the up and down arrows now always move the button you tap, even if you tap “Done” and open the list again quickly.',
      },
      {
        text: 'Workout plans: exercise search now also understands Hindi and Hinglish words for body areas. Type words like “kamar”, “seena”, “haath”, “tange” or “leg day” to find exercises for that area.',
      },
    ],
  },
  {
    // Admin panel deploy 5 Dec 2026 (owner "A", 5 Dec ~19:45 IST): R-893 discount with a reason, pay-by day and the
    // "Due amount reminders" bell card (0126 + 0127 live), R-894 joining fee on the first plan only and "1 member".
    // Not listed: R-915 "Remove test member" (shows only on the owner's own test gym, 0132 live), F395 "Start as a new member" (same test gym only), R-899 legal words.
    // Still pending: R-911's link page line (waits for its own deploy). Words: member-words + Gemini, 5 Dec 2026.
    id: '2026-12-05',
    lines: [
      {
        text: 'Sell membership: a new “Discount (optional)” box takes rupees or %. Any discount, or a price below the plan price, needs a reason. Only your gym sees the reason; it is not printed on the receipt.',
      },
      {
        text: 'Sell membership: when part of the fee is still due, use “Pay the rest by” to pick the day the member will pay it. Money → Dues and the member’s page show that day, and “Change pay-by day” moves it.',
        go: { label: 'Open Money', path: '/money' },
      },
      {
        text: 'Bell: at 9:30 in the morning on a member’s pay-by day, you, the front desk and trainers get a “Due amount reminders” card. It lists who should pay, with phone numbers. “Remind me later” picks another day.',
      },
      {
        text: 'Renew membership: a member who already had a plan is no longer charged the joining fee again. The joining fee is only on a member’s first plan.',
      },
      {
        text: 'Counts across the admin panel now use the right word for one: “1 member”, “1 day” and “1 visit”.',
      },
      {
        // R-916 (owner "Deploy and fix", Sat 5 Dec 2026 ~19:40 IST): moved from ADMIN_NEWS_PENDING at its deploy. Added to
        // today's entry (ids are one per day); words: member-words + Gemini, 5 Dec 2026.
        text: 'In Members, tap someone who joined in the phone app without confirming their number to add them to your list and sell a plan. They show as one row, and their app shows the plan after they confirm their number.',
        go: { label: 'Open Members', path: '/members' },
      },
    ],
  },
  {
    // Admin panel deploy 4 Dec 2026, with the member app 0.81.0 test build (owner, 3 Dec 2026 14:16Z: "yes, deploy with
    // the test build"). Moved from ADMIN_NEWS_PENDING: R-779 (two Members lines), R-658, R-775. New: R-692/R-693 Dues,
    // R-687 bell History, R-637/R-687 desk Yes checks in, R-845, R-846, R-788, R-782/R-866 poster and invite words,
    // R-862 help box. Still waiting: 0106 (R-657) and 0120-0123 (R-653) not live; R-782's Play gym code needs 0.81.0
    // in production. No `feature` dots (e2e/newdots-uat.spec.mjs pins them). Words: member-words, 4 Dec 2026.
    id: '2026-12-04',
    lines: [
      {
        text: 'Members: people who joined your gym in the MettleUp app but are not on your list yet now show at the top of “All”, tagged “Only in the app”. Tap one to add them and sell a plan.',
        go: { label: 'Open Members', path: '/members' },
      },
      {
        text: 'Members: a new “App” column shows if each member uses the MettleUp app, and when they last opened it. On a phone, it is the last line of each member.',
      },
      {
        text: 'Money: the Dues tab now shows how many members are late to pay, the same number you see on Money in the menu. On a phone, each row says how late, like “due for 70 days”.',
      },
      {
        text: 'Bell: tap a card under “History” and its page opens at that person, so you can see what it was about.',
      },
      {
        text: '“Numbers to confirm” on Today: when you tap Yes, the member is also checked in for today, so that first visit to the desk counts.',
      },
      {
        text: 'Trainers: “Book personal training” now offers only days that can still be booked, even when the page shows a past week or one too far ahead.',
      },
      {
        text: 'Today: in “Quick buttons”, the buttons you chose now come first, in the order Today shows them, so you see a row move when you tap an arrow.',
      },
      {
        text: 'Workout plans: exercise search now understands body areas. Type “back”, “legs” or “core” to find exercises for that area.',
      },
      {
        text: 'Invite members: the poster and the invite message now say the app is free, and what members get: track workouts, check in with their phone and send feedback to the gym.',
      },
      {
        text: 'Signing in with WhatsApp on your phone: when you come back from WhatsApp, the page now says “Checking your number…” and hides the WhatsApp button for about 20 seconds, so you do not send the message twice by mistake.',
      },
      {
        text: 'When a member pays later through a payment link, for example from home, the admin panel now makes the receipt by itself on any page. Before, it waited until someone opened Today.',
      },
      {
        text: 'Help and feedback: the page now says that Claude, an AI from Anthropic, may read your message and the page you are on, to write a quick answer. Your name and phone number are never sent.',
      },
    ],
  },
  {
    // Admin panel deploy 25 Nov 2026: "Share app link" sends the store link and the phone-number step (owner, 25 Nov);
    // R-586's recipient lines moved out of ADMIN_NEWS_PENDING (member app 0.79.0 reached production on Play 25 Nov).
    id: '2026-11-25',
    lines: [
      {
        text: '“Share app link” on a member’s page now sends the Google Play link. The member then signs in with their phone number, and the app connects them to your gym by itself.',
      },
      {
        text: 'In the newest MettleUp app, members pick who reads their message. A question goes to “Gym owner” or a trainer by name. Feedback or a complaint goes to “Gym owner” or “Gym admin”, which is you and the front desk.',
        go: { label: 'Open Member messages', path: '/member-messages' },
      },
      {
        text: 'In “Member messages”, each message now says who the member sent it to, like “To: Gym owner”. Messages from an older app have no “To:” line.',
      },
    ],
  },
  {
    // Admin panel deploy 17 Nov 2026 (R-607): R-604 bell to-do list, moved from ADMIN_NEWS_PENDING after migration
    // 0098 went live (16 Nov, owner "yes 0098"). Also R-603/R-605 alert icon and badge (not listed: small).
    id: '2026-11-17',
    lines: [
      {
        text: 'The bell is now your to-do list. A message or request stays there until someone handles it in its page. News, like a new member or a payment, stays until you open it.',
      },
      {
        text: 'Each person has their own bell. Tap the X to take a line off your list. It still waits in its page. “History” at the top of the bell keeps the last 7 days.',
      },
      {
        text: 'Alerts on your phone now count only what is new to you and not done yet. When everything is done, no alert comes.',
      },
      {
        text: 'With the automatic birthday wish on, the AI Assistant and Today ask you to wish only members who will not get it. A member gets it on the app at 9:30 am if their mobile number and name match your list.',
      },
    ],
  },
  {
    // Admin panel deploy 16 Nov 2026 (R-600): R-593 Today keeps only what still needs him (moved from ADMIN_NEWS_PENDING
    // at the deploy). R-586's recipient lines wait in 'pending-message-recipient' until 0.79.0 is in production.
    // The first line is the summary under the bell (e2e/whatsnew.spec.mjs J149). No `feature` dot (newdots-uat pins them).
    id: '2026-11-16',
    lines: [
      {
        text: 'Today now shows only what still needs you. A member message leaves Today once you reply or mark it done, and news like a new member shows once. The bell still keeps every alert, marked “Done”.',
      },
      {
        text: 'The AI Assistant card on Today now fits small phones, in English and Hinglish. Long ideas wrap onto the next line instead of running off the screen.',
      },
      {
        text: 'The AI Assistant ideas on Today now name the members, like “Asha: no visit in 12 days”. Tap “See who” for the list. Someone who joined today is no longer counted as not seen.',
      },
    ],
  },
  {
    // Admin panel deploy 15 Nov 2026 (R-589, d2928aaa): R-561, day-first dates, R-571 online journey, R-573, R-579, R-580, R-584.
    id: '2026-11-15',
    lines: [
      {
        text: 'New: you can check that alerts reach this phone or computer. In Settings, under “Alerts from your members”, tap “Send a test alert”. Within about a minute and a half, it tells you if the notice showed on this device.',
        go: { label: 'Open Settings', path: '/settings' },
        feature: true,
      },
      {
        text: 'Mobile number boxes now keep only the 10-digit number. When a phone fills in “+91 98765 43210”, the box shows 9876543210, on sign-in, Add member, Enquiries and your join pages.',
      },
      {
        text: 'The menu headings are now easier to see, and the menu is wider, so every page name fits on one line. "Set up your gym" shows how many steps are done wherever it sits in the menu.',
      },
      {
        text: 'The bell now puts your notices in three groups: “Your gym”, “From MettleUp” and “What’s new”. Payments get their own colour and a “Payment” label, so you can spot them quickly.',
      },
      {
        text: 'The top of every page now says when it was last updated, like "Updated 30 s ago". Tap Refresh there to get the newest for the whole page without losing your place.',
      },
      {
        text: 'English or Hinglish and light or dark now sit at the top of every page. On a phone, tap the round button at the top right. When alerts are off on this device, the bell shows a card to turn them on.',
      },
      {
        text: 'Each setting now has one short line under it that says what it does for your gym.',
        go: { label: 'Open Settings', path: '/settings' },
      },
      {
        text: 'Every date box in the admin app now shows the day first, like "17 Oct 2026", whatever language your phone or computer uses. Tap it to open the calendar, as before.',
      },
      {
        text: 'Help and feedback now answers questions about member messages: who reads questions, feedback and complaints, and how to reply in "Member messages".',
      },
      {
        text: 'Set up your gym has a new step, “Let people join your gym online”. It puts your join link, your QR poster and how people pay in one place. The step is done once you share your link.',
        go: { label: 'Open Set up your gym', path: '/setup' },
      },
      {
        text: 'When you upload a logo on a plain white or coloured box, Branding now takes the box off for you. You see both logos side by side first, and you can keep yours as it is.',
        go: { label: 'Open Branding', path: '/settings/branding' },
      },
      {
        text: 'Each member’s page now has a “Share app link” button. Tap it to send that member the app link and your gym code on WhatsApp, for example when they get a new phone.',
        go: { label: 'Open Members', path: '/members' },
      },
      {
        text: 'Your gym’s link now shows the right page on any phone or computer. On Android it opens the app or Google Play. On an iPhone it opens TestFlight, Apple’s free app, to get MettleUp. On a computer it shows a QR code.',
        // R-765 (A-62): never opened on a real iPhone, so it waits until it is.
        deviceFix: { on: 'iPhone' },
      },
      {
        text: 'Gym timings: after you save, the button shows “Saved ✓” and a line under it says your members can see these timings. Change any time to save again.',
        go: { label: 'Open Gym timings', path: '/settings/timings' },
      },
    ],
  },
  {
    // R-495 (owner, 14 Nov 2026): the gym's own logo top-left in the admin app, for the owner, the desk and trainers.
    // Panel code only (the logo is the one saved in Branding). id = the deploy day: change it if the deploy is later.
    id: '2026-11-14',
    lines: [
      // The logo line stays first: it is the summary under the bell (e2e/whatsnew.spec.mjs J149).
      {
        text: 'Your gym’s logo now shows at the top of the admin app, next to your gym’s name. Your staff see it too. To add or change it, open Branding.',
        go: { label: 'Open Branding', path: '/settings/branding' },
      },
      {
        // R-526 (owner, 14 Nov 2026): the side menu (and the phone's More) in five groups; Get started out of Today.
        text: 'In the menu, pages now sit under five headings: Members, Money, Training, Reach members and Your gym. Your first steps moved from Today to a new page, "Set up your gym". A green ring shows how many are done.',
        go: { label: 'Open Set up your gym', path: '/setup' },
      },
      {
        // R-525: the Get started step that ticks itself from real saved timings.
        text: '"Set up your gym" has a new step, "Set your gym timings". It ticks itself once you save your opening hours in Gym timings.',
        go: { label: 'Open Gym timings', path: '/settings/timings' },
      },
      {
        // R-513 Join online (0077 live). R-555: join payments are held (JOIN_PAY off), so nothing here about paying online.
        text: 'New: people can ask to join your gym from a phone or a computer, with no app. In Invite members, under "Your gym’s join link", send the join link on WhatsApp or download the poster. They pay at the desk.',
        // No `feature` dot: e2e/newdots-uat.spec.mjs pins which 14 Nov features light (MAX_DOTS 3).
        go: { label: 'Open Invite members', path: '/settings/invite' },
      },
      {
        // R-555: "Make member", not Approve: Approve shows only for a join paid online, and join payments are held.
        text: 'Each request shows on Today under "Joined online". When the person comes in and pays, tap "Make member". The Add member form opens with their details filled in.',
      },
      // R-506/R-510 (moved from ADMIN_NEWS_PENDING at the deploy): 0075 + 0076 live, VAPID key set, HQ 558464b7.
      {
        text: 'New on Today: "Latest from your members". It shows when a member asks a question, sends a message or a complaint, orders from the shop, pays online or joins your gym. Tap a line to open it.',
      },
      {
        // Fresh eyes (14 Nov 2026): Needs you now follows a reply at once (one shared count with the menu).
        text: 'Needs you on Today now also counts member questions and member messages waiting for your reply. It goes down as soon as you reply. With alerts on, you hear a sound when a new one comes in.',
      },
      {
        // R-539: the "Updated ... ago" line with Refresh on Enquiries and Needs you.
        text: 'Enquiries and Needs you on Today now say when they were last updated, like "Updated 30 s ago". Tap Refresh to see the newest at once.',
      },
      {
        // R-506 phase 3 (0076): Web Push.
        text: 'New: alerts on your phone or computer even when the admin app is closed. Complaints, shop orders and members waiting at the check-in poster come at once. Turn them on, and pick when the rest come, in Settings.',
        go: { label: 'Open Settings', path: '/settings' },
        feature: true,
      },
      {
        // Fresh eyes (14 Nov 2026): two places were called "Questions". R-533: named "Member questions" (the owner
        // answers them too, and the reply alerts the member's phone); members find it as "Ask about your workout".
        text: 'Members’ workout questions are now in "Member questions", in the menu. Members send them from "Ask about your workout" in their app. You can answer them, and your reply reaches their phone at once.',
      },
      {
        // R-552 (0087 live): feedback goes to the owner and front desk only.
        text: 'Member messages now opens on the right type when you tap a line on Today. Feedback there now reaches only you and the front desk, not trainers. Complaints still reach only you.',
      },
      {
        // R-522 / F211 (0079 live): Owner, Staff, Trainer or Other when adding a person.
        text: 'In Staff & sign-in, "Add a person" now asks for their job: Owner, Staff (front desk), Trainer or Other. For Other, type the job, like Manager. It shows next to their name.',
        go: { label: 'Open Staff & sign-in', path: '/settings/people' },
      },
      {
        // R-532: six ready-made diet plans; the food and notes boxes grow while typing.
        text: '"Diet plans" now has six ready-made plans, veg and non-veg. Start from one and change what you like. The food and notes boxes now grow as you type, so you can read every line.',
        go: { label: 'Open Diet plans', path: '/diet' },
      },
      {
        // R-535 / R-537 (lines), R-551 (12 months since joining, 0084 live; the member app part waits for its release).
        text: 'Training progress now shows each member’s progress as line charts. After members update their app, it can show up to 12 months of their workouts since they joined your gym.',
        go: { label: 'Open Training progress', path: '/trainer' },
      },
      {
        // R-539 / R-541 (0085 live): a friend form with a number the gym already has now reaches the panel.
        text: 'When a member uses Bring a friend for someone already in your Enquiries, it now reaches you. That enquiry shows "Invited again by" and the member’s name.',
      },
      {
        // R-547 (decision A): only Razorpay and Cashfree are offered.
        text: 'In Settings, under Payments, the payment companies you can connect are now Razorpay and Cashfree.',
      },
      {
        // R-531 + R-555: AI_CREDITS_CHARGE "on" with this deploy (owner's pick). The credits sheet shows the members'
        // section only while the Worker charges (GET /api/switches aiCharge): take this line out if charging goes off.
        text: 'Members’ AI answers in the MettleUp app now use your gym’s AI credits: 10 answers use 1 credit. Your and your staff’s questions stay free. To set a limit, tap your credits in the AI Assistant.',
        go: { label: 'Open the AI Assistant', path: '/assistant' },
      },
      {
        // R-526: Get started has its own page now (the line above), so it is no longer named here.
        text: 'Today now shows one setup card at a time (first alerts, then putting the admin app on your phone), so the page is shorter.',
      },
      {
        text: 'In the AI Assistant, a day you pick now also shows in words, like "Sun, 18 Oct". When a message is ready, its Send button comes fully into view.',
      },
      // R-502: the desk camera photo keeps the preview's mirror flip (it was saved flipped back).
      { text: 'A member photo taken with the camera now looks exactly like the camera preview. It no longer flips after you tap "Take photo".' },
      {
        // R-501 (owner, 14 Nov 2026): "Both" on an AI greeting kept English and it went out in English only.
        text: 'In the AI Assistant, tapping Hindi or Both on a message now writes the Hindi words first, so you see them before you send. Before, the message could still go out in English only.',
      },
      {
        // R-514 (owner, 14 Nov 2026): a "Gym closed" message went with no day, and it was not clear when it would go.
        text: 'In the AI Assistant, a "Gym closed" message now always says which day, with the date. Its button says when it goes: "Send now", or the day and time you picked.',
      },
    ],
  },
  {
    // R-480 (13 Nov 2026, owner: "yes you can put AI assistant live as well"; wording approved): F201 AI Assistant
    // live (0071 + 0072 on the gym server, D1 0015, HQ and panel deployed 13 Nov) and the 4 policy pages on the site.
    id: '2026-11-13',
    lines: [
      {
        text: 'New: the AI Assistant, in the menu. Type or say what you need, in Hindi or English. It gets a message or a change ready for you to check. Nothing is sent or saved until you tap its button.',
        go: { label: 'Open the AI Assistant', path: '/assistant' },
        feature: true,
      },
      {
        text: 'Asking the AI Assistant a question is free. Each message it sends, and each member or payment it saves, uses 1 AI credit. Each workout plan it writes and you save uses 3.',
      },
      {
        text: 'Your free trial comes with 20 AI credits, once. Paid yearly plans and founding gyms get free credits every month: 50 on Starter, 100 on Pro. Monthly plans get none.',
      },
      {
        text: 'The MettleUp privacy notice now explains what the AI Assistant sends to Claude and Groq, and how long your requests are kept. Read it at mettleup.fit/privacy.',
      },
      {
        text: 'The MettleUp website now has pages on refunds and cancelling, how you get access after you pay, how to contact us, and about MettleUp. Find them at the bottom of gyms.mettleup.fit.',
      },
    ],
  },
  {
    // 12 Nov 2026: MettleUp goes public on Google Play in every country; the owner said yes to EU/UK privacy
    // lines ("yes add those lines why not"). Section 12 of docs/legal/privacy.body.html; nothing collected changed.
    id: '2026-11-12',
    lines: [
      {
        text: 'The MettleUp privacy notice has a new section for members in the EU, the EEA and the UK. It explains their rights and the legal reason for each use of their data. Read it at mettleup.fit/privacy.',
      },
      {
        // R-459 (owner, 12 Nov 2026: "All yes"; 0069 live, panel deployed the same day). Members get the Gym tab
        // row with the next app release, so the line does not promise they can send today (coordinator's words).
        text: 'New: Member messages. When members update their app, they can send you questions, feedback and complaints here.',
        go: { label: 'Open Member messages', path: '/member-messages' },
        feature: true,
      },
    ],
  },
  {
    // R-448 (owner "okay go ahead", 10 Nov 2026; deployed 11 Nov IST).
    id: '2026-11-11',
    lines: [
      {
        text: 'Forgot your PIN? Tap "Can’t use WhatsApp? Other ways back in". For example, make a sign-in code on another phone or computer where you are signed in. Then choose a new PIN.',
      },
      {
        text: 'Checking your number on WhatsApp: the message now tells you to come back to the MettleUp page after you tap Send. Back on the page, it says "Checking your message…".',
      },
      {
        text: 'In Settings → Sign-in & data, the button "Clear this device’s saved data" is now "Clear offline copy", with a note on what it does. It never deletes your gym’s records online.',
        go: { label: 'Open Settings', path: '/settings/data' },
      },
      {
        // R-449 (R-447 fresh eyes): two cards moved to where an owner looks for them; deployed the same day, merged.
        text: 'The card to put the admin app on your phone or computer is now on the first Settings tab, Gym.',
        go: { label: 'Open Settings', path: '/settings' },
      },
      {
        text: '"MettleUp access", where you let MettleUp support look at your records and see each time they did, is now on Help and feedback.',
        go: { label: 'Open Help and feedback', path: '/feedback' },
      },
      {
        // R-450 (R-449 fresh eyes): the dues filters counted memberships, so "All 26" sat over 24 people; deployed the
        // same day, merged.
        text: 'Money → Dues: each filter ("Up to 30 days" and the others) now shows how many people are in its list. Each tile says how many memberships are not fully paid.',
        go: { label: 'Open Dues', path: '/money/dues' },
      },
    ],
  },
  {
    // R-445 (owner: "all as recommended", 10 Nov 2026): new terms, data agreement and privacy notice live; 0067
    // (terms version 2026-11-10) applied live, so every owner is asked once more at sign-in (TermsGate).
    id: '2026-11-10',
    lines: [
      {
        text: 'We updated the MettleUp terms and the data agreement for gyms. The next time you sign in as the owner, please read them and tick "I agree" again. Your staff are not asked.',
      },
      {
        text: 'The data agreement now ends with a short notice for your members. It tells them your gym keeps their membership, payments and visits in MettleUp. Copy it from mettleup.fit/data-agreement.',
      },
      {
        text: 'We rewrote the MettleUp privacy notice in simpler words. It now lists every company that helps run MettleUp. Read it at mettleup.fit/privacy.',
      },
      {
        // R-425 (9 Nov 2026): the steel-plate name on the sign-in page, the Welcome page and the menu. Moved here
        // from 2026-11-09: it was added after that update went live, and goes live with this one.
        text: 'The MettleUp name now has its new look on the sign-in page and at the bottom of the menu, the same as in the member app.',
      },
      {
        // R-446 (owner, 10 Nov 2026): iPhone install steps were one hard-to-see line naming a Share button iOS 26
        // hides; the home-screen app opened signed out; "new" dots showed to brand-new gyms. Deployed 10 Nov 2026,
        // after this day's first update had gone live, so merged into it (one id per day).
        text: 'On iPhone, Settings now shows clear numbered steps to put the admin app on your home screen. The first time you open it from there, sign in once more. After that, you stay signed in.',
        // R-449: the install card moved to the Gym tab.
        go: { label: 'Open Settings', path: '/settings' },
        // R-765 (A-62): never tried on a real iPhone, so it waits until it is.
        deviceFix: { on: 'iPhone' },
      },
      {
        text: 'The small "new" dots in the menu now only show for things added after your gym joined MettleUp.',
      },
      {
        // R-447 (10 Nov 2026, fresh-eyes findings): deployed after this day's update had gone live; merged into it.
        text: 'On the sign-in page, "Sign in" is now the main button. To start a new gym, tap "Set up a new gym" under "New to MettleUp?".',
      },
      {
        text: 'On a computer, the whole menu on the left now fits most screens, with "Invite members" added. "Dark" and "Light" moved to the top right. In a small window, tap "More below".',
      },
      {
        text: 'In Settings → Sign-in & data, two cards have clearer names: "Download a backup" and "Your gym’s records".',
        go: { label: 'Open Settings', path: '/settings/data' },
      },
    ],
  },
  {
    // 0053 + 0054 applied live 9 Nov 2026 (owner: "yes, apply 0053 and 0054"); live tests PASS 68 and 23.
    id: '2026-11-09',
    lines: [
      {
        text: 'New "Questions" page: members can now ask a trainer a question in their MettleUp app. You or the trainer they picked reply here, and the member gets a notification on their phone.',
        go: { label: 'Open Member questions', path: '/questions' },
        feature: true,
      },
      {
        text: 'Members now get a notification on their phone when you approve their pause or renewal, ask for their workout report, or have their shop order ready.',
      },
    ],
  },
  {
    // Verify with WhatsApp (owner yes 8 Nov 2026): inbound mode, number 918690560741. Sign-in page only, so no `go`.
    id: '2026-11-08',
    lines: [
      {
        text: 'Forgot your PIN? On the sign-in page, tap "Verify with WhatsApp" and send MettleUp one free WhatsApp message. Then choose a new PIN.',
      },
    ],
  },
  {
    // R-388 (owner, 7 Nov 2026): Branding reloaded itself every few seconds and lost the owner's unsaved pick.
    id: '2026-11-07',
    lines: [
      {
        // F105 (0065 applied live 7 Nov 2026, owner yes). Lands with the 7 Nov deploy: the dots lead to /trainers.
        text: 'More → Trainers: each trainer gets a page with their photo, hours and personal-training members. Book members with a free trainer for personal training.',
        go: { label: 'Open Trainers', path: '/trainers' },
        feature: true,
      },
      {
        text: 'Settings → Branding: the page no longer loses the logo or colour you pick before you tap Save.',
        go: { label: 'Open Branding', path: '/settings/branding' },
      },
      {
        // R-390: 0063 live 7 Nov 2026, TRIAL_KEPT_ON_PAY on.
        text: 'Settings → Pay MettleUp: if you pay during your free trial, you keep every free day. Your paid plan starts when the trial ends.',
        go: { label: 'Open Pay MettleUp', path: '/settings/mettleup' },
      },
      {
        // F198 (R-389/R-390): the new-feature dots, deployed 7 Nov 2026. Not itself marked as a feature (no page to lead to).
        text: 'A small orange dot now shows the way to each new feature: on the menu, on the button, and next to the page title. Open the feature and its dot goes away.',
      },
    ],
  },
  {
    // T74 (R-356): the home-screen icon preview under the logo. Deployed 6 Nov 2026.
    id: '2026-11-06',
    lines: [
      {
        text: 'Settings → Branding: see how your logo looks as an icon on a member’s phone home screen. It shows right under your logo.',
        go: { label: 'Open Branding', path: '/settings/branding' },
        feature: true,
      },
      {
        // T79 (0060 live and admin panel deployed 6 Nov 2026). Online buying, receipts and
        // plan-end reminders are switched off and are NOT mentioned (R-333).
        text: 'Settings → Pay MettleUp: pay for your MettleUp plan by UPI or bank transfer, then send us the reference number. This page shows when we confirm your payment and until when your plan is paid.',
        go: { label: 'Open Pay MettleUp', path: '/settings/mettleup' },
        feature: true,
      },
    ],
  },
  {
    // R-333 (owner, 5 Nov 2026: "why did I not see any notification for this new functionality?"): the 1-5 Nov
    // deploys went out with no entry. One entry for all of them; only what is live (0053 Ask a trainer is not).
    id: '2026-11-05',
    lines: [
      {
        // F123 (0055 live 5 Nov).
        text: 'FITPASS, cultpass and other pass members: open a member and turn on "Comes with a pass". They get no plan and no dues, and each check-in counts as a pass visit under Visits → Pass visits.',
        go: { label: 'Open Members', path: '/members' },
        feature: true,
      },
      {
        // F147 (0056 + D1 0010 live 5 Nov).
        text: 'Bring a friend: members can now send a friend a link to your gym from the MettleUp app. The friend shows in Enquiries with the member’s name. In Settings → Member app, choose free days for the member when a friend joins.',
        go: { label: 'Open Settings', path: '/settings/app' },
        feature: true,
      },
      {
        // F79 (D1 0011 live 5 Nov, test mode).
        text: 'Settings → Payments: add your UPI ID, and the desk can show a UPI QR code for each payment. Online payment links work in test mode only for now: no real money moves.',
        go: { label: 'Open Payments', path: '/settings/payments' },
        feature: true,
      },
      {
        // F109 (0050 live 3 Nov).
        text: 'Trainers: in Settings → People, tick "Trainer" on a staff member. They then see their members’ weekly progress under "Training progress". This page was called "My members" before.',
        go: { label: 'Open People', path: '/settings/people' },
        feature: true,
      },
      {
        // F137 (0049 live 3 Nov).
        text: 'Busy machines: switch it on in Settings → Member app, and members see when each machine is usually busy, so they can pick a quieter time.',
        go: { label: 'Open Settings', path: '/settings/app' },
        feature: true,
      },
      {
        // UAT fresh-eyes fixes, 5 Nov 2026.
        text: 'Small fixes: Today’s numbers now say "Fees due" in full rupees, a pass member’s page no longer asks you to sell a membership twice, and pages that send you to Settings name the right tab.',
      },
    ],
  },
  {
    id: '2026-10-31',
    lines: [
      {
        // R-234 A-15: full rupees on Money and Today.
        text: 'On Money and Today you now see full amounts, like ₹12,500, not short forms like ₹12.5k.',
        go: { label: 'Open Money', path: '/money' },
      },
      {
        // R-234 B-18: saleWarning, one warning with every reason.
        text: 'Sell membership: if the price is above the plan’s price, or the plan starts over 30 days later than usual, the app asks you to check once. Tap "Yes, save" to keep it.',
      },
      {
        // R-234 A-29: no collection over the amount due.
        text: 'Collect payment: the app no longer takes more than the member owes.',
      },
      {
        // R-234 B-11: Welcome tabs.
        text: 'The sign-in page now has two tabs: "Sign in" and "Set up a new gym".',
      },
    ],
  },
  {
    id: '2026-10-30',
    lines: [
      {
        // F150, 0044 live.
        text: 'On Today, "Requests from the app" shows members who asked to pause or renew their plan. Tap Approve or Decline.',
      },
      {
        // F121, 0045 live.
        text: 'On a member’s page, tap "Request workout report". When their app sends it, tap "Download report".',
        go: { label: 'Open Members', path: '/members' },
      },
    ],
  },
  {
    id: '2026-10-29',
    lines: [
      {
        // R-168: Your numbers on Today.
        text: 'On Today, "Your numbers" shows 5 key numbers for your gym. Tap one to see the members behind it, call or WhatsApp them, or download the list.',
      },
      {
        // Your growth, owner only.
        text: '"Your growth" (owners only, under More): see month by month if your gym is growing since it started on MettleUp.',
        go: { label: 'Open Your growth', path: '/growth' },
      },
      {
        // F107: desk webcam photo.
        text: 'When you add or edit a member, "Take photo" uses the desk computer’s camera.',
      },
      {
        // R-160: colour from the logo, no AI.
        text: 'Settings → Branding: the app suggests a gym colour from your logo.',
        go: { label: 'Open Branding', path: '/settings/branding' },
      },
    ],
  },
  {
    id: '2026-10-28',
    lines: [
      {
        // R-157: the AI matches the columns by itself when the file opens (no "Ask AI" button).
        text: 'Import members: the app now matches your Excel columns by itself, using AI. Check the columns and change any that are wrong.',
        go: { label: 'Import members', path: '/members/import' },
      },
      {
        // R-155: of several phone columns, the one with the most real mobile numbers wins.
        text: 'Import members: if your sheet has more than one phone column, the app picks the one with real mobile numbers. You can change it on the same page.',
      },
      {
        // R-153 step 2 / R-162: FCM push, live with MettleUp 0.59.0.
        text: 'Messages and offers you send from "Messages & offers" now pop up on members\' phones at once, even when their app is closed. Members need MettleUp 0.59.0 or newer, with notifications allowed.',
        go: { label: 'Open Messages & offers', path: '/messages' },
      },
    ],
  },
  {
    id: '2026-10-26',
    lines: [
      {
        // R-133: challenge + leaderboard (0037 live 26 Oct).
        text: 'New "Challenges" page: set a goal for the month, in workouts or kg lifted. Every member who reaches it wins, and members see a top 10 list in their app.',
        go: { label: 'Open Challenges', path: '/challenges' },
      },
    ],
  },
  {
    id: '2026-10-25',
    lines: [
      {
        // R-124: 0036 live.
        text: 'New "Gym timings" page: add your morning and evening hours for each day (or 24 hours) and holidays. Members see in their app if you are open now.',
        go: { label: 'Open Gym timings', path: '/settings/timings' },
      },
    ],
  },
  {
    id: '2026-10-24',
    lines: [
      {
        // R-120: 0035 live.
        text: 'New "Diet plans" page: trainers send members what to eat. Members read it in their app.',
        go: { label: 'Open Diet plans', path: '/diet' },
      },
      { text: 'On a member\'s page, "Body measurements" lets the trainer note weight and body sizes, so you can see their progress.' },
      {
        // R-117: 0034 live.
        text: 'Each person who signs in now has their own 6-digit PIN that keeps working, so nobody waits for a new code.',
        go: { label: 'Open Staff & sign-in', path: '/settings/people' },
      },
    ],
  },
]);

/** The most updates the card lists at once (the member app's "last three updates"). */
export const SHOWN_UPDATES = 3;

/** "28 Oct 2026" from "2026-10-28" (and from "2026-10-28b", the second update of that day). PURE. */
export function newsDay(id: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[b-z]?$/.exec(id);
  if (!m) return id;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1] ?? ''} ${m[1]}`;
}

/** The update this page is (the newest in the list), or null for an empty list. PURE. */
export function currentNews(log: readonly AdminNewsEntry[] = ADMIN_NEWS): string | null {
  return log[0]?.id ?? null;
}

/**
 * What the card shows: the updates newer than the one this browser last saw, newest first, at most
 * `max`. Nothing for a browser that never saw one (`seen` null: remembered, not announced). PURE.
 */
export function newsToShow(seen: string | null, log: readonly AdminNewsEntry[] = ADMIN_NEWS, max = SHOWN_UPDATES): readonly AdminNewsEntry[] {
  if (seen == null) return [];
  return log.filter((e) => e.id > seen && e.lines.length > 0).slice(0, max);
}

/** The storage this uses (localStorage in the browser, a Map in tests). */
export interface NewsStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SEEN_KEY = 'forgeai.adminNews.seen.v1';

/** This browser's storage, or null when it cannot be used (also for logic/hqNews.ts). */
export function browserStore(): NewsStore | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    console.warn('[whats new] no storage', e);
    return null;
  }
}

/**
 * The updates to show now. A browser meeting its first update remembers it and shows nothing.
 * Never throws (no storage = nothing to show).
 */
export function readNews(store: NewsStore | null = browserStore(), log: readonly AdminNewsEntry[] = ADMIN_NEWS): readonly AdminNewsEntry[] {
  const current = currentNews(log);
  if (!store || !current) return [];
  try {
    const seen = store.getItem(SEEN_KEY);
    if (seen == null) {
      store.setItem(SEEN_KEY, current);
      return [];
    }
    // All of them: the notifications say how many updates came since the person looked (R-1393).
    return newsToShow(seen, log, log.length);
  } catch (e) {
    console.warn('[whats new] could not read', e);
    return [];
  }
}

/** "Got it": hide the card until the next update. Never throws. */
export function markNewsSeen(store: NewsStore | null = browserStore(), log: readonly AdminNewsEntry[] = ADMIN_NEWS): void {
  const current = currentNews(log);
  if (!store || !current) return;
  try {
    store.setItem(SEEN_KEY, current);
  } catch (e) {
    console.warn('[whats new] could not save', e);
  }
  notifyNewsSeen();
}

/**
 * R-239: fired on the page when this browser marks the news seen, so the bell's dot
 * and the dot at its "What's new" line go together (the line or the What's new page was opened, R-1393).
 */
export const NEWS_SEEN_EVENT = 'forgeai:admin-news-seen';

function notifyNewsSeen(): void {
  try {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(NEWS_SEEN_EVENT));
  } catch (e) {
    console.warn('[whats new] could not tell the page', e);
  }
}

/**
 * Owner-visible changes built but NOT deployed yet. They move to the top of ADMIN_NEWS (with `id` set to
 * the deploy day) in the same commit as the admin-panel deploy (R-333). Never shown before the change is live.
 */
export const ADMIN_NEWS_PENDING: readonly AdminNewsEntry[] = [
  {
    // R-1438 (F687, app-first-messages): moves to ADMIN_NEWS at the first panel deploy after file 0242 is live. Until then the panel
    // shows only the WhatsApp buttons. Words: member-words, 2 Jan 2027.
    id: 'pending-app-first-messages',
    lines: [
      {
        text: 'New: message a list of members in the app first. Open Members, pick a list such as “Has dues”, and tap “Message all”. Members the app can reach get it there. Send it to the others on WhatsApp.',
        go: { label: 'Open Members', path: '/members' },
      },
      {
        text: 'These messages do not count in your 10 messages a day. A yellow note tells you when members already got 2 or more messages from your gym today.',
      },
    ],
  },
  {
    // R-1424 (F664), R-1208 (F221): moves to ADMIN_NEWS at the first panel deploy after the owner taps "Start the offer" in HQ
    // (app 0.89.0 is on Google Play for everyone). Until then the setup step it opens is not there (ui/spotStepStore.ts). No
    // `feature` dot: "Set up your gym" is not in the menu.
    id: 'pending-checkin-by-location',
    lines: [
      {
        text: 'New: check-in by location. Set the spot of your gym once. After that, a member who allows location and saves a workout at your gym is checked in automatically. It is for gyms with one branch for now.',
        go: { label: 'Set the spot', path: '/setup/location' },
      },
    ],
  },
  {
    // R-1360 (paid-or-not-known): moves to ADMIN_NEWS on the day that people can pay online when they join (JOIN_PAY).
    id: 'pending-paid-or-not-known',
    lines: [
      {
        text: 'Joined online: before you make someone a member, the panel now checks if they already paid online, so nobody pays two times.',
      },
    ],
  },
  {
    // F444 iphone-gym-alerts (tasks.md 3.3, 6.6; design "Words", member-words final): plan id 'iphone-gym-alerts',
    // named 'pending-iphone-gym-alerts' because waiting ids are /^pending-[a-z-]+$/. Moves to the top of ADMIN_NEWS, with
    // `id` = the deploy day, in the commit of the first panel deploy after the iPhone app is out for members (design D13 step 5).
    // R-765: the line names iPhones, so it shows only once deviceFix.proof records the real iPhone test.
    id: 'pending-iphone-gym-alerts',
    lines: [
      {
        text: 'Your replies, offers and other messages now pop up on members’ iPhones too, as they do on Android. You do not need to do anything new; members get them if they allow notifications.',
        deviceFix: { on: 'iPhone' },
      },
    ],
  },
  {
    // R-999 (F332, 11 Dec 2026): moves to ADMIN_NEWS at the first admin panel deploy AFTER migration 0154 is live. If gym
    // web pages are still switched off then (pending-gym-web-pages), it waits for that entry instead. Words: member-words.
    id: 'pending-plan-lists',
    lines: [
      {
        text: 'Your web page now shows all your plans, up to 100. Before, it showed only the first 12. “See your page” shows the same.',
        go: { label: 'Open Your web page', path: '/settings/web-page' },
      },
    ],
  },
  {
    // R-1193 (F480, invite-iphone-words): moves to ADMIN_NEWS at the first admin panel deploy with the new words.
    id: 'pending-iphone-link',
    lines: [
      {
        text: 'Members with an iPhone can now join in the app too. Your gym’s link opens TestFlight, Apple’s free app. They install MettleUp there, then tap your link again. The check-in poster shows an iPhone how to get the app too.',
        go: { label: 'Open Invite members', path: '/settings/invite' },
        // R-765 (A-62): it names the iPhone, so it waits for its proof on a real iPhone (device, date, what was seen).
        deviceFix: { on: 'iPhone' },
      },
    ],
  },
  {
    // R-657 (F291), 29 Nov 2026: moves to ADMIN_NEWS at the first admin panel deploy AFTER migration 0106 is live.
    id: 'pending-new-member-messages',
    lines: [
      {
        text: 'Members who get the app now see only your messages from the 7 days before they got it, without a notification, so they do not get a pile of old news. Older messages stay in your Sent list.',
        go: { label: 'Open Messages & offers', path: '/messages' },
      },
    ],
  },
  {
    // R-653 (A-02, supabase 0121): move into ADMIN_NEWS on the first admin panel deploy AFTER migration 0121 is live.
    // Words: member-words + a fresh-reader check, 29 Nov 2026.
    id: 'pending-number-is-not-identity',
    lines: [
      {
        text: 'If your mobile number is added to more than one gym, the sign-in screen now asks “Which gym?” and opens only the gym you pick.',
      },
      {
        text: '“Forgot your PIN?” now asks which gym gets the new PIN. The person whose PIN changed is signed out on every phone, and the owners get a notice in the bell. So if someone else resets a PIN, you know at once.',
      },
      {
        text: 'Members who joined in the app now link to a member on your list only after they confirm their mobile number in the app. Until then, message them on WhatsApp. Messages to “Everyone” still reach every member in the app.',
        go: { label: 'Open Joined in the app', path: '/members/app' },
      },
      {
        text: 'Staff & sign-in: you can now change a person’s mobile number. They sign in with the new number and a sign-in code you make for them. For your own number, confirm it within 7 days on the same phone or computer.',
        go: { label: 'Open Staff & sign-in', path: '/settings/people' },
      },
      {
        text: 'New enquiries from your web page and from “Bring a friend” now show “Number not confirmed”. If the number is already on an enquiry, you get a new one and the old one stays as it is.',
        go: { label: 'Open Enquiries', path: '/enquiries' },
      },
    ],
  },
  {
    // R-571: for the day gym web pages switch on (GYM_PAGES live, docs/gym-page/PLAN.md "Switch-on"). Not before.
    id: 'pending-gym-web-pages',
    lines: [
      {
        text: 'New: a free web page for your gym at join.mettleup.fit, with your fees, timings, photos and a “Become a member” button. Make it in Set up your gym, under “Let people find and join your gym online”.',
        go: { label: 'Open Set up your gym', path: '/setup' },
        feature: true,
      },
      {
        text: 'Your page is on by default, and it is your choice: you can turn it off or on again there at any time.',
      },
    ],
  },
  {
    // F56 R-461, 12 Nov 2026: the MettleUp Plus switch (0070). Moves to ADMIN_NEWS only when 0070 is live, the panel is
    // deployed AND the app's paid plan is switched on (MEMBER_PLAN_GATE_ON); until then the card is hidden anyway.
    id: 'pending-plus-lock',
    lines: [
      {
        text: 'While their plan is active, your members get every paid MettleUp feature free, including more than 4 routines of their own. In Settings, Member app, choose if these lock 7 days after a plan ends. Workouts are never lost.',
        go: { label: 'Open Settings', path: '/settings/app' },
        feature: true,
      },
    ],
  },
  {
    // R-782 (2 Dec 2026): the join page's Google Play button carries the gym code (Play install referrer). Only the
    // member app 0.81.0 reads it, so this line moves to ADMIN_NEWS at the first admin panel deploy AFTER 0.81.0 is in
    // production on Play (the 4 Dec deploy went out with the 0.81.0 test build only).
    id: 'pending-play-link-gym-code',
    lines: [
      {
        text: 'Your gym’s join page: the Google Play button now carries your gym code. A new member who installs the MettleUp app from it lands on your gym’s join screen by itself.',
      },
    ],
  },
  {
    // R-911 (5 Dec 2026): moves into ADMIN_NEWS at the first admin panel deploy that ships the new gym link page. Words:
    // the main chat's line (member-words), 5 Dec 2026.
    id: 'pending-simpler-link-page',
    lines: [
      {
        text: 'Your gym’s link page is simpler: one language at a time, and no code to type.',
      },
    ],
  },
];
