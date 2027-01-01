// MettleUp HQ page: the words and numbers, as pure functions (tested: apps/hq/test/logic.test.mjs).
// Plain English for the owner; no database words ever reach the screen.

const DAY_MS = 24 * 60 * 60 * 1000;

// R-580 mobile rule >>> (a plain-JS twin of packages/theme/src/indianMobile.ts; every copy is the same text, and
// apps/dashboard/test/crm/mobileNumber.test.ts runs each one on the shared cases. Change one, change them all.)
var MOBILE_ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0xff10];
function mobileAscii(raw) {
  var s = String(raw == null ? '' : raw), out = '';
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i), ch = s.charAt(i);
    for (var z = 0; z < MOBILE_ZEROS.length; z++) if (c >= MOBILE_ZEROS[z] && c <= MOBILE_ZEROS[z] + 9) { ch = String(c - MOBILE_ZEROS[z]); break; }
    out += ch;
  }
  return out;
}
function mobileForeign(a, d) {
  if (/^[^0-9]*\+/.test(a)) return d.length > 0 && d.indexOf('91') !== 0 && '91'.indexOf(d.slice(0, 2)) !== 0;
  return d.length >= 4 && d.indexOf('00') === 0 && d.indexOf('0091') !== 0;
}
function cleanMobile(raw) {
  var a = mobileAscii(raw), d = a.replace(/[^0-9]/g, '');
  if (mobileForeign(a, d)) return d;
  if (/^[^0-9]*\+/.test(a) && d.indexOf('91') === 0) d = d.slice(2);
  return d.length > 10 ? d.slice(-10) : d;
}
function mobileInput(prev, raw) {
  var a = mobileAscii(raw), plus = /^[^0-9]*\+\s*(9)?\s*$/.exec(a);
  if (plus) return plus[1] ? '+9' : '+';
  var d = a.replace(/[^0-9]/g, '');
  if (mobileForeign(a, d)) return a.slice(0, 24);
  if (/^[^0-9]*\+/.test(a) && d.indexOf('91') === 0) d = d.slice(2);
  if (d.length <= 10) return d;
  if (d.indexOf('0091') === 0 && d.length < 14) return d;
  var before = mobileAscii(prev).replace(/[^0-9]/g, '');
  if (before.length === 10 && d.length === 11 && d.charAt(0) !== '0') return before;
  return d.slice(-10);
}
function keepMobile(input) {
  var last = input.value;
  function mark() { last = input.value; }
  input.addEventListener('focus', mark);
  input.addEventListener('beforeinput', mark);
  input.addEventListener('input', function () {
    var next = mobileInput(last, input.value);
    if (next !== input.value) input.value = next;
    last = next;
  });
}
// <<< R-580 mobile rule
export { cleanMobile, mobileInput, keepMobile };

/** ₹ with Indian grouping, from paise: 12345600 -> "₹1,23,456". */
export function rupees(paise) {
  const n = Math.round((Number(paise) || 0) / 100);
  return `₹${n.toLocaleString('en-IN')}`;
}

/** ₹ from rupees with paise shown when small: 0.4 -> "₹0.40", 1234.5 -> "₹1,235". */
export function rupeesExact(r) {
  const n = Number(r) || 0;
  return n < 100 ? `₹${n.toFixed(2)}` : `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function count(n, one, many = `${one}s`) {
  const v = Number(n) || 0;
  return `${v.toLocaleString('en-IN')} ${v === 1 ? one : many}`;
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", or "never". */
export function ago(iso, now = Date.now()) {
  if (!iso) return 'never';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return 'never';
  const s = Math.max(0, (now - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? '1 day ago' : `${d} days ago`;
}

/** "23 Oct 2026, 14:05" in India time. */
export function when(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
}

/** "14:05" in India time. */
export function clock(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
}

export function megabytes(bytes) {
  return Math.round((Number(bytes) || 0) / (1024 * 1024));
}

// gyms.status (0027). Its 'trial' means "new, not checked by MettleUp yet" and has NOTHING to do with
// the free trial (0030, trialEndsAt): the screens say "Free trial" only for that one.
export const STATUS_WORDS = { trial: 'New, not checked yet', active: 'Active (checked)', suspended: 'Paused by MettleUp' };

/** The flags on a gym's row, most urgent first. Each: { tone: 'bad' | 'warn' | 'info', words }. */
export function flags(g, now = Date.now()) {
  const out = [];
  if (g.status === 'suspended') out.push({ tone: 'bad', words: 'Paused' });
  if (g.deleteRequest) out.push({ tone: 'bad', words: `Delete asked (day ${g.deleteRequest.day} of 30)` });
  if (g.supportUntil && Date.parse(g.supportUntil) > now) {
    out.push({ tone: 'warn', words: `Support access open until ${clock(g.supportUntil)}` });
  }
  if ((Number(g.failedSignins24h) || 0) >= 10) out.push({ tone: 'warn', words: 'Many wrong sign-in codes' });
  if (g.aiLimit != null && g.aiToday != null && g.aiLimit > 0 && g.aiToday >= g.aiLimit) out.push({ tone: 'warn', words: 'AI limit hit today' });
  const created = Date.parse(g.createdAt);
  const last = g.lastDeskActivity ? Date.parse(g.lastDeskActivity) : NaN;
  // Nobody signs in to it: a "Start demo" gym or a browser-only gym's shop. Not a gym to chase.
  const noPeople = Number(g.staff) === 0;
  if (noPeople) {
    out.push({ tone: 'info', words: 'Demo or browser-only (nobody signs in)' });
    return out;
  }
  if (now - created > 7 * DAY_MS && (Number.isNaN(last) || now - last > 7 * DAY_MS)) {
    out.push({ tone: 'warn', words: 'No desk activity for 7 days' });
  }
  if (g.status === 'trial') out.push({ tone: 'info', words: 'Not checked yet' });
  if (now - created <= 7 * DAY_MS) out.push({ tone: 'info', words: 'New this week' });
  return out;
}

// R-653 (C-01): a gym is a test or demo gym only by the MARK the server set when it was made (0120): isTest by
// a test run's key (qa_mark_test_gym), isDemo by the "Start demo" button (demo_start_gym), or by the database's
// robot-gym rules (0174: one of 12 robot names AND only robot phone numbers, for 14 hours). Never here by its name or
// its owner's number: a real gym called "QA Fitness" or "T5 Gym" is a real gym.
/** 'test', 'demo' or '' (a real gym). Hidden from the list unless "Show test and demo gyms" is on. */
export function testKind(g) {
  if (g.isTest === true) return 'test';
  if (g.isDemo === true) return 'demo';
  return '';
}

/** Gyms that need a look (any bad or warn flag, or not checked yet). */
export function needsLook(gyms, now = Date.now()) {
  return gyms.filter((g) => flags(g, now).some((f) => f.tone !== 'info' || (g.status === 'trial' && Number(g.staff) > 0))).length;
}

/** What a refusal means, in plain words. */
const ERRORS = {
  SIGN_IN: 'You were signed out. Sign in again.',
  FRESH: 'For this, sign in again first (it must be within the last 15 minutes).',
  SAME_ORIGIN: 'That came from another page and was stopped.',
  BAD_REQUEST: 'Something in the form is missing or wrong.',
  NOT_FOUND: 'That is not here.',
  NEED_REASON: 'Write a reason (at least a few words).',
  BAD_PHONE: 'Type a 10-digit mobile number.',
  EMPTY: 'Fill in every box.',
  GONE: 'That gym or request is not there any more. The page was refreshed.',
  CONFIRM_CALL: 'Choose how you made sure first.',
  PICK_OWNER: 'This gym has more than one owner. Pick the owner.',
  TOO_MANY: 'Too many codes for this gym in the last hour. Wait a little.',
  CLOSED: 'That request is already closed.',
  NOT_CALLED: 'First call the gym’s own number and tick “Called”.',
  NOT_REMINDED: 'First remind them to download their data and tick “Reminded”.',
  WRONG_CODE: 'That is not this gym’s code. Nothing was deleted.',
  STILL_ROWS: 'Something of the gym was still left, so nothing was deleted. Tell Claude.',
  NO_ACCESS: 'Support access is closed. Open it again to look.',
  INVALID: 'That choice is not allowed.',
  NO_ACTOR: 'Your sign-in could not be read. Sign in again.',
  NO_WEB_DB: 'Feedback, leads and AI use are not connected yet.',
  DELETE_NOT_READY: 'The database is not ready for this. Nothing was deleted.',
  DELETE_UNSURE: 'The answer of the database did not reach us. Load this page again before you try once more: a deleted gym stands under Closed.',
  OFFLINE: 'The gym server did not answer. Try again in a minute.',
  HQ_ONLY: 'Only HQ can do that.',
  SUSPENDED: 'This gym is paused.',
  TRIAL_PAST: 'That date has already gone. Pick a later one.',
  TRIAL_CAP: 'That is longer than a free trial can be (6 months from its start). Pick an earlier date.',
  NEED_DATE: 'Pick the date the payment covers until.',
  BAD_DATE: 'That date is too far ahead (3 years at most).',
  NOT_READY: 'Trials need the database update (waiting for your yes).',
  MSG_NOT_READY: 'Messages need the database update (waiting for your yes).',
  BAD_TITLE: 'Write a title (at least 3 letters).',
  BAD_BODY: 'Write the message (at least 3 letters).',
  REPLY_BUSY: 'Another reply was saved at the same moment, and yours was not saved. Copy your words, reload the page to read the other reply, then send yours if it is still needed.',
  REPLY_NOT_READY: 'Replies need the database update (waiting for your yes).',
  NOT_PENDING: 'That payment is already confirmed or not confirmed. The page was refreshed.',
  LIFETIME: 'This gym has a lifetime plan: nothing more to pay.',
  ALREADY_APPLIED: 'This payment was already added to the gym’s plan.',
  BAD_UPI: 'That does not look like a UPI ID (like name@bank).',
  BAD_NAME: 'A name needs 2 to 60 letters.',
  BAD_ACCOUNT: 'An account number has 6 to 20 digits.',
  BAD_IFSC: 'An IFSC has 11 letters and numbers, like ABCD0123456.',
  INCOMPLETE: 'Fill in the payee name with a UPI ID, and the account name and IFSC with an account number.',
  PAY_NOT_READY: 'Payments need the database update 0060 (waiting for your yes).',
  CHECKS_NOT_READY: 'Payments to check need the database update 0064 (waiting for your yes).',
  NOT_TO_CHECK: 'That payment does not need checking. The page was refreshed.',
  ALREADY_DONE: 'That payment was already marked. The page was refreshed.',
  GEMINI_KEY_MISSING: 'Add the Gemini key first.',
  GEMINI_FREE_TIER: 'This Gemini key is on Google’s free tier. Turn on billing for its project first.',
  GEMINI_KEY_BAD: 'Google did not accept the Gemini key. Make a new key and add it again.',
  GEMINI_TIER_UNKNOWN: 'Could not check that the Gemini key is on a paid plan, so nothing was sent. Try again in a minute.',
  GEMINI_BUSY: 'Gemini is busy right now. Your text is unchanged. Try again in a minute.',
  GEMINI_FAILED: 'Gemini could not rewrite this one. Your text is unchanged. Try again.',
  DRAFT_EMPTY: 'Type your reply first, then tap Rewrite.',
  AI_NOT_READY: 'AI credits need the database update 0071 (waiting for your yes).',
  FEED_NOT_READY: 'The Gym feed needs the database update 0239 (waiting for your yes).',
  REPORT_GONE: 'This report is not there any more. The list is up to date now.',
  PAGE_NOT_READY: 'The web page switch for one gym needs the database update 0090 (waiting for your yes).',
  NOT_ENOUGH: 'The gym does not have that many credits to take back.',
  SIGN_OUT_FAILED: 'You are not signed out: HQ could not save it. Try again in a minute.',
  NOT_HERE: 'This works only with the Google sign-in.',
  BAD_LINK: 'A button needs both: words for the button, and an admin app page like /plans or an https:// address.',
};

export function errorWords(code) {
  return ERRORS[code] || 'Something went wrong. Try again, or tell Claude.';
}

/** R-1320: where and when the person reads a reply that gets no pop-up. `r`: the question (source, gym, signed_in). PURE. */
export function replySeenWords(r) {
  if (r.source !== 'admin') return 'They see it the next time they open the app: newer apps show a red dot on the round chat button, and the answer is in Help and feedback.';
  // The gym panel sends the gym's code only when the person is signed in: only then the reply follows the person.
  // "Delete our gym" sends no code, but its question carries the number of the signed-in person (deploy/hq/web.js).
  return r.gym || r.signed_in
    ? 'They see it on the bell when they open the gym panel, or at most 15 minutes later if it is open.'
    : 'They see it when they open Help and feedback in the browser where they asked.';
}

/** R-1249: what HQ says after "Send reply". `pushed`: deploy/hq/api.js, POST /api/feedback/reply; `r`: the question. PURE. */
export function replyWords(pushed, r = {}) {
  if (pushed === 'sent') return { words: 'Sent. We sent a pop-up to their phone.', tone: 'good' };
  if (pushed === 'dead') return { words: 'Your reply is saved. No pop-up went out: they probably removed the app from that phone.', tone: 'warn' };
  if (pushed === 'retry') return { words: 'Your reply is saved, but the pop-up did not go out. Press \u201cSend reply\u201d to try the pop-up again.', tone: 'warn' };
  if (r.source === 'admin') return { words: `Reply sent. ${replySeenWords(r)}`, tone: 'good' };
  return { words: 'Sent. They see it the next time they open the app.', tone: 'good' };
}

/** The card's question after a reply was saved: the reply in its list, done, and whether a pop-up can still go. PURE. */
export function afterReply(r, text, res, at) {
  const old = Array.isArray(r.replyList) && r.replyList.length ? r.replyList : r.reply ? [{ text: r.reply, at: r.reply_at || '' }] : [];
  const replyList = res.again ? old : r.replyListKept === true ? [...old, { text, at }] : [{ text, at }];
  return { ...r, reply: text, reply_at: res.again ? r.reply_at : at, replyList, status: 'done', needsReply: false, can_push: res.pushed === 'retry' ? 1 : 0 };
}

/** The audit log's action names, in plain words. */
const ACTIONS = {
  sign_in: 'Signed in to HQ',
  sign_out_all: 'Signed out of HQ on all devices',
  alarm_phone_on: 'Added a device for the alerts of HQ',
  alarm_phone_off: 'Took the phone app off the alerts of HQ',
  view_all_gyms: 'Looked at all gyms',
  view_gym: 'Looked at a gym',
  view_system: 'Looked at the System page',
  view_audit: 'Looked at this log',
  view_feedback: 'Looked at feedback',
  view_leads: 'Looked at leads',
  view_delete_requests: 'Looked at delete requests',
  view_feed_reports: 'Looked at reports in the Gym feed',
  feed_report: 'Answered a report in the Gym feed',
  view_access_log: 'Looked at a gym’s sign-in history',
  approve_gym: 'Approved a gym',
  suspend_gym: 'Paused a gym',
  restore_gym: 'Un-paused a gym',
  create_gym: 'Made a gym',
  reset_owner_signin: 'Made a new sign-in code for an owner',
  support_signin_code: 'Made a sign-in code for an owner in the database, without HQ',
  restore_owner: 'Brought a removed owner back',
  sign_out_gym: 'Signed a gym out everywhere',
  delete_request_added: 'Wrote down a delete request',
  delete_request_called: 'Called the gym about deleting',
  delete_request_reminded: 'Reminded the gym to download',
  delete_request_cancel: 'Cancelled a delete request',
  delete_request_member_done: 'Erased a member’s details',
  delete_gym: 'Deleted a gym',
  delete_gym_files_left: 'Some pictures were left after a delete',
  delete_gym_answer_lost: 'Deleted a gym, but the answer got lost: its pictures were not checked',
  delete_gym_web_left: 'The web database part of a gym delete is not finished',
  delete_gym_web_again: 'The web database part of a gym delete, run again',
  delete_gym_refused: 'A gym delete was refused (nothing deleted)',
  feedback_status: 'Changed a feedback status',
  feedback_reply: 'Replied to a help question',
  help_pop_up_again: 'Only the pop-up was tried again',
  help_same_reply: 'The same reply was already saved, nothing was sent',
  mail_delete: 'Deleted an email from HQ',
  english_rewrite: 'Used the English helper on a reply',
  lead_status: 'Changed a lead status',
  ai_limit_set: 'Changed a gym’s AI limit',
  plus_life_start: 'Started the offer “Plus for life”',
  plus_life_stop: 'Stopped the offer “Plus for life”',
  plus_life_limit: 'Changed the limit of the offer “Plus for life”',
  gym_page_on: 'Switched a gym’s web page on',
  gym_page_off: 'Switched a gym’s web page off',
  support_open: 'Opened support access (emergency)',
  support_close: 'Closed support access',
  support_view: 'Looked at a gym’s records (support access)',
  nightly_cleanup: 'Nightly clean-up',
  set_trial: 'Changed a gym’s free trial',
  set_plan: 'Set a gym’s plan',
  view_payments: 'Looked at payments to MettleUp',
  confirm_payment: 'Confirmed a gym’s payment',
  reject_payment: 'Did not confirm a gym’s payment',
  view_pay_details: 'Looked at MettleUp’s payment details',
  set_pay_details: 'Changed MettleUp’s payment details',
  view_billing_checks: 'Looked at online payments to check',
  billing_refunded: 'Marked an online payment as refunded',
  billing_applied_by_hand: 'Marked an online payment as added to the plan by hand',
  export_gyms: 'Exported the gym list (CSV)',
  view_groups: 'Looked at gyms with branches',
  hq_message_sent: 'Sent a message to every gym',
  hq_message_removed: 'Took back a message to the gyms',
  ai_credits_added: 'Added or took back a gym’s AI credits',
  assist_limit_set: 'Changed a gym’s AI Assistant daily limit',
  remove_robot_gyms: 'Deleted fake gyms made by our test robots',
};

/** What HQ says after "Delete the gym for ever": { words, tone }. R-1254: also what is kept and what is not finished. PURE. */
export function deletedWords(res) {
  const files = res.filesLeft.length;
  const k = res.paymentsKept || {};
  const parts = [[k.paid, 'paid'], [k.notChecked, 'not yet checked'], [k.givenBack, 'given back']].filter(([n]) => Number(n) > 0);
  const kept = parts.reduce((n, [x]) => n + Number(x), 0);
  const words = [
    res.answerLost
      ? `Deleted ${res.gymName}. Its pictures were not checked, because the answer of the database got lost: look in the Supabase dashboard (Storage).`
      : `Deleted ${res.gymName}. Checked ${res.tablesChecked} tables: nothing left. Pictures removed: ${res.filesRemoved}.`,
    files ? `${files} pictures are left: remove them in the Supabase dashboard (Storage).` : '',
    kept ? `Kept for tax: ${kept} payment ${kept === 1 ? 'record' : 'records'} (${parts.map(([n, w]) => `${n} ${w}`).join(', ')}).` : '',
    res.webLeft
      ? 'Not finished: the gym’s rows in the web database. Load this page again and press “Finish the delete”. Tell the gym after that.'
      : 'Now tell the gym it is done.',
  ];
  return { words: words.filter(Boolean).join(' '), tone: res.webLeft || res.answerLost ? 'warn' : 'good' };
}

export function actionWords(action) {
  // R-1249: the line above this one named a change; the server could not save it.
  const tried = /^(.+)_not_saved$/.exec(String(action || ''));
  if (tried) return `Not saved: ${ACTIONS[tried[1]] || tried[1]}`;
  return ACTIONS[action] || action;
}

/** F201 (0071): what each line of a gym's AI credit history means. */
const CREDIT_REASONS = {
  welcome: 'Starter credits',
  monthly: 'Free credits for the month',
  expire: 'Last month’s free credits not used',
  purchase: 'Pack bought',
  grant: 'Added by MettleUp',
  spend: 'Task done',
  refund: 'Task did not finish (credits back)',
};

/** One credit history line in plain words: "+150 · Pack bought · Paid Rs 399 by UPI". PURE. */
export function creditRowWords(r) {
  const n = Number(r && r.delta) || 0;
  const what = r && r.reason === 'grant' && n < 0 ? 'Taken back by MettleUp' : (r && (CREDIT_REASONS[r.reason] || r.reason)) || '';
  const note = r && r.note && !['monthly', 'welcome', 'expire'].includes(r.reason) ? r.note : '';
  return [n > 0 ? `+${n}` : `${n}`, what, note].filter(Boolean).join(' · ');
}

/** "12 credits used, 9 tasks done, 40 requests to the AI, 3 min spoken" for the HQ gym page. PURE. */
export function assistMonthWords(credits, use) {
  const tm = (credits && credits.this_month) || {};
  const spent = Number(tm.spent) || 0;
  const done = Number(tm.tasks_done) || 0;
  const parts = [`${spent} credit${spent === 1 ? '' : 's'} used`, `${done} task${done === 1 ? '' : 's'} done`];
  if (use) {
    parts.push(`${use.asks} request${use.asks === 1 ? '' : 's'} to the AI`);
    if (use.voiceSeconds) parts.push(`${Math.ceil(use.voiceSeconds / 60)} min spoken`);
  }
  return parts.join(', ');
}

export const REASON_KINDS = [
  ['leak', 'Suspected data leak'],
  ['legal', 'A legal demand'],
  ['erase', 'A member’s erase request the gym cannot handle'],
  ['locked_out', 'The owner is locked out'],
  ['other', 'Something else'],
];

export const RECORD_KINDS = [
  ['member', 'Members'],
  ['plan', 'Plans'],
  ['membership', 'Memberships'],
  ['payment', 'Receipts'],
  ['visit', 'Check-ins'],
  ['order', 'Shop orders'],
  ['staff', 'Staff list'],
];

/** One record as a few labelled cells, for the read-only support view. */
export function recordCells(kind, row) {
  const d = row.d || row;
  const pick = (...keys) => keys.map((k) => d[k]).find((v) => v !== undefined && v !== null && v !== '');
  switch (kind) {
    case 'member':
      return [['Name', pick('fullName', 'name')], ['Mobile', pick('phone')], ['Id', row.id]];
    case 'plan':
      return [['Plan', pick('name')], ['Price', d.priceP != null ? rupees(d.priceP) : pick('price')], ['Length', [pick('durationCount'), pick('durationUnit')].filter(Boolean).join(' ')]];
    case 'membership':
      return [['Plan', pick('planName')], ['Member', pick('memberId')], ['From', pick('startsOn')], ['To', pick('endsOn')], ['Cancelled', d.cancelled ? 'yes' : '']];
    case 'payment':
      return [['Receipt', pick('receiptNo')], ['Amount', d.amountP != null ? rupees(d.amountP) : ''], ['Paid on', pick('paidOn')], ['Cancelled', d.voided ? 'yes' : '']];
    case 'visit':
      return [['Member', pick('memberId')], ['Day', pick('visitedOn')]];
    case 'order':
      return [['Order', d.orderNo != null ? `#${d.orderNo}` : ''], ['Member', pick('memberName')], ['Total', d.totalP != null ? rupees(d.totalP) : ''], ['Status', pick('status')]];
    case 'staff':
      return [['Name', pick('name')], ['Mobile', pick('phone')], ['Role', d.role === 'owner' ? 'Owner' : 'Front desk']];
    default:
      return [];
  }
}

/**
 * R-1001 (C-89): the admin app's address. The same as the admin app's own INVITE_ORIGIN
 * (apps/dashboard/src/crm/shop/invite.ts; test/ownerMessages.test.mjs fails if they differ).
 */
export const ADMIN_APP_URL = 'https://app.mettleup.fit';

/**
 * The message to send the owner on WhatsApp with a new sign-in code. R-1001 (C-89): a new owner does not know where the
 * admin app is and the code dies in 30 minutes, so the address goes alone on the last line (WhatsApp makes it a link)
 * and the number to type is named (an owner with two SIMs types the other one). Same shape as the admin app's own
 * staff code message (signin.ts codeMessage).
 */
export function codeMessage(gymName, code, phone) {
  const d = String(phone ?? '').replace(/\D/g, '').slice(-10);
  // One unbroken run of digits: at large text WhatsApp breaks a spaced number into what looks like two numbers.
  const number = d.length === 10 ? `your mobile number ${d}` : 'your mobile number';
  return [
    `Here is your MettleUp sign-in code for ${gymName}: ${code}. Do not share it with anyone.`,
    `To open the MettleUp admin app, tap the link below, then tap "Sign in". Type ${number} and this code. It works once, for 30 minutes. If it stops working, reply to this message and we will send a new one.`,
    '',
    ADMIN_APP_URL,
  ].join('\n');
}

/** The gym of a 6-letter code from the list, or null. */
export function gymByCode(gyms, code) {
  return gyms.find((g) => g.joinCode === code) || null;
}

/** Days left of the 30 the privacy notice promises (0 on the last day, negative when late). */
/** The warning on a delete request nobody has confirmed by phone yet. */
export const NOT_CHECKED_WORDS = 'Not checked: anyone signed in to the gym’s admin app could have sent this. Call the owner on the gym’s own number first.';

export function daysLeft(req) {
  return 30 - (Number(req.day) || 0);
}

// ------------------------------------------------------------------ free trial and plan (0030, R-97)
// A free trial is 3 months from its start; HQ may make it longer, never past 6 months from the
// start (the database refuses more: TRIAL_CAP). Nothing locks when it ends.

const IST_MS = 5.5 * 60 * 60 * 1000;
export const TRIAL_CAP_MONTHS = 6;
export const ENDING_SOON_DAYS = 14;

// F201 (12 Nov 2026): the old third pack 'ai' is retired. The AI Assistant is sold as AI credits on every plan
// instead. A gym still on 'ai' (an old row) is treated as Pro, so it is shown as Pro and the picker offers
// only Starter and Pro (saving it writes 'pro').
export const PLAN_WORDS = { starter: 'Starter', pro: 'Pro', ai: 'Pro' };
export const BILLING_WORDS = { monthly: 'monthly', yearly: 'yearly', lifetime: 'lifetime' };
export const PLAN_CHOICES = [['', 'No plan yet (free trial)'], ['starter', 'Starter'], ['pro', 'Pro']];

/** The plan picker's starting value for a gym: the retired 'ai' pack starts on Pro. */
export function planPickValue(plan) {
  return plan === 'ai' ? 'pro' : plan || '';
}
export const BILLING_CHOICES = [['monthly', 'Monthly'], ['yearly', 'Yearly'], ['lifetime', 'Lifetime (paid once)']];
export const NOT_READY_WORDS = 'Trials need the database update (waiting for your yes).';

/** The gym row came from a database with 0030 (it carries the trial keys, even when empty). */
export function hasTrialFields(g) {
  return Boolean(g) && Object.prototype.hasOwnProperty.call(g, 'trialEndsAt');
}

/** The India calendar day of a moment, as a day number (for "days left"). */
function indiaDayNo(ms) {
  return Math.floor((ms + IST_MS) / DAY_MS);
}

/** "24 Jan 2027" in India time; '' for nothing. */
export function dateWords(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
}

// R-1188: the card "Owner lost their sign-in". The rows come from hq_gym (0193): newPins and removedOwners.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "24 Dec, 6:10 pm" in India time, the same form as in the panel. PURE. */
export function pinWhen(iso) {
  const ms = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(ms)) return '';
  const ist = new Date(ms + 330 * 60_000);
  const h = ist.getUTCHours();
  return `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]}, ${h % 12 || 12}:${String(ist.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** What happened with one request for a new PIN; '' for a state without words. PURE. */
export function newPinLine(row) {
  const { name, device } = row;
  const asked = pinWhen(row.askedAt);
  if (row.state === 'waiting') return `New PIN waiting for ${name}: asked on ${asked} on ${device}. It starts on ${pinWhen(row.startsAt)} if nobody answers.`;
  if (row.state === 'ready') return `New PIN ready for ${name}: asked on ${asked} on ${device}. It can be used until ${pinWhen(row.endsAt)}. Nobody has used it yet.`;
  if (row.state === 'stopped') return `New PIN for ${name}, asked on ${asked}: stopped. It will not work.`;
  if (row.state !== 'started') return '';
  const started = pinWhen(row.startedAt);
  if (row.how === 'yes') return `New PIN for ${name} started on ${started}: somebody said Yes on a signed-in device.`;
  if (row.how === 'known') return `New PIN for ${name} started on ${started} on a device that ${name} used before.`;
  return `New PIN for ${name} started on ${started} on ${device}, because nobody answered.`;
}

/** The lines at the top of the card, each { words, tone }. No list (a database before 0193): no lines. PURE. */
export function newPinLines(rows) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const row of rows) {
    const words = newPinLine(row);
    if (!words) continue;
    out.push({ words, tone: 'info' });
    if (!row.newNumber || row.state === 'stopped') continue;
    out.push({
      tone: 'warn',
      words: row.state === 'started'
        ? 'This also moved the login to a new number. Do not trust the number shown here. Use the video call.'
        : 'When it starts, the login also moves to a new number. Until then, the number shown here is the saved one.',
    });
  }
  return out.length ? out : [{ words: 'No request for a new PIN in the last 14 days.', tone: 'muted' }];
}

/** "Ravi (9800000002), removed on 20 Dec 2026." PURE. */
export function removedOwnerLine(o) {
  return `${o.name} (${o.phone}), removed on ${dateWords(o.removedAt)}.`;
}

/** Who HQ calls too before a removed owner comes back; '' when the gym has no owner now. PURE. */
export function presentOwnersLine(owners) {
  if (!owners.length) return '';
  return `${owners.length > 1 ? 'Owners' : 'Owner'} now: ${owners.map((o) => `${o.name} (${o.phone})`).join(', ')}. Call a present owner too. If they disagree, stop.`;
}

/** After the tap. PURE. */
export function ownerBackWords(name) {
  return `${name} is an owner again. Now make a sign-in code for ${name}. Ask the owner to check every front desk login.`;
}

/** iso + n calendar months, counted in UTC with the day held (31 Jan + 1 = 28/29 Feb), like Postgres. */
export function addMonths(iso, n) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const out = new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
  return out.toISOString();
}

/** The latest end the free trial may have: the server's own number when it sent one. */
export function trialCap(g) {
  if (g.trialCapAt) return new Date(g.trialCapAt).toISOString();
  return g.trialStartsAt ? addMonths(g.trialStartsAt, TRIAL_CAP_MONTHS) : null;
}

/** India days from today to the trial's end day (0 = ends today, negative = ended); null = unknown. */
export function trialDaysLeft(g, now = Date.now()) {
  const end = g.trialEndsAt ? Date.parse(g.trialEndsAt) : NaN;
  if (Number.isNaN(end)) return null;
  return indiaDayNo(end) - indiaDayNo(now);
}

/**
 * Where a gym stands: 'unknown' (database without 0030), 'trial', 'trial_ended', 'paying',
 * 'lapsed' (monthly or yearly, paid-until passed) or 'lifetime'.
 */
export function billingState(g, now = Date.now()) {
  if (!hasTrialFields(g)) return 'unknown';
  if (g.plan) {
    if (g.billing === 'lifetime') return 'lifetime';
    const until = g.paidUntil ? Date.parse(g.paidUntil) : NaN;
    return !Number.isNaN(until) && until >= now ? 'paying' : 'lapsed';
  }
  const end = g.trialEndsAt ? Date.parse(g.trialEndsAt) : NaN;
  if (Number.isNaN(end)) return 'unknown';
  return end > now ? 'trial' : 'trial_ended';
}

/** "Free trial: 41 days left", "Free trial: last day", "Free trial ended 3 days ago". */
export function trialWords(g, now = Date.now()) {
  const left = trialDaysLeft(g, now);
  if (left === null) return '';
  if (Date.parse(g.trialEndsAt) <= now) {
    const ago = -left;
    return ago <= 0 ? 'Free trial ended today' : `Free trial ended ${ago === 1 ? '1 day' : `${ago} days`} ago`;
  }
  if (left <= 0) return 'Free trial: last day';
  return `Free trial: ${left === 1 ? '1 day' : `${left} days`} left`;
}

/** "Pro, yearly, paid until 24 Oct 2027", "Pro, lifetime", or "" with no plan. */
export function planWords(g) {
  if (!g.plan) return '';
  const name = PLAN_WORDS[g.plan] || g.plan;
  if (g.billing === 'lifetime') return `${name}, lifetime`;
  const how = BILLING_WORDS[g.billing] || g.billing || '';
  return `${name}, ${how}${g.paidUntil ? `, paid until ${dateWords(g.paidUntil)}` : ''}`;
}

/** The one badge on a gym's row: { tone: 'good' | 'warn' | 'bad' | 'info', words } or null. */
export function billingBadge(g, now = Date.now()) {
  const s = billingState(g, now);
  if (s === 'unknown') return null;
  if (s === 'lifetime' || s === 'paying') return { tone: 'good', words: planWords(g) };
  if (s === 'lapsed') return { tone: 'bad', words: `${PLAN_WORDS[g.plan] || g.plan}: payment due since ${dateWords(g.paidUntil) || 'unknown'}` };
  if (s === 'trial_ended') return { tone: 'bad', words: `${trialWords(g, now)}, no plan` };
  return { tone: trialDaysLeft(g, now) <= ENDING_SOON_DAYS ? 'warn' : 'info', words: trialWords(g, now) };
}

/** The gym-list filters, in the order the picker shows them. */
export const FILTERS = [
  ['all', 'All gyms'],
  ['look', 'Need a look'],
  ['trial', 'On free trial'],
  ['ending', `Free trial ends within ${ENDING_SOON_DAYS} days`],
  ['ended', 'Trial or plan ended, not paid'],
  ['paying', 'Paying'],
  ['lifetime', 'Lifetime'],
  ['unchecked', 'New, not checked yet'],
  ['paused', 'Paused'],
];
const TRIAL_FILTERS = new Set(['trial', 'ending', 'ended', 'paying', 'lifetime']);

/** The filters that need the trial fields (left out of the picker until 0030 is applied). */
export function filterNeedsTrial(f) {
  return TRIAL_FILTERS.has(f);
}

/** Is gym g in filter f? */
export function inFilter(g, f, now = Date.now()) {
  const s = billingState(g, now);
  switch (f) {
    case 'trial':
      return s === 'trial';
    case 'ending':
      return s === 'trial' && trialDaysLeft(g, now) <= ENDING_SOON_DAYS;
    case 'ended':
      return s === 'trial_ended' || s === 'lapsed';
    case 'paying':
      return s === 'paying';
    case 'lifetime':
      return s === 'lifetime';
    case 'look':
      return needsLook([g], now) === 1;
    case 'unchecked':
      return g.status === 'trial';
    case 'paused':
      return g.status === 'suspended';
    default:
      return true;
  }
}

/** Search by gym name, gym code, owner's name (every word must be there) or owner's mobile. */
export function matchesSearch(g, q) {
  const words = String(q || '').trim().toLowerCase();
  if (!words) return true;
  const hay = [g.name, g.joinCode, g.ownerName].map((x) => String(x || '').toLowerCase()).join(' ');
  if (words.split(/\s+/).every((w) => hay.includes(w))) return true;
  const digits = words.replace(/[^0-9]/g, '');
  return digits.length >= 3 && digits.length === words.replace(/[\s+-]/g, '').length && String(g.ownerPhone || '').includes(digits);
}

export const SORTS = [
  ['new', 'Newest first'],
  ['trial', 'Free trial ends soonest'],
  ['members', 'Most members'],
  ['activity', 'Last desk activity'],
  ['name', 'Name A to Z'],
];

/** A sorted copy. 'trial': gyms on a free trial by end (ended ones first), then everyone else. */
export function sortGyms(gyms, key, now = Date.now()) {
  const t = (iso) => (iso ? Date.parse(iso) || 0 : 0);
  const trialKey = (g) => {
    const s = billingState(g, now);
    return s === 'trial' || s === 'trial_ended' ? t(g.trialEndsAt) : Number.MAX_SAFE_INTEGER;
  };
  const by = {
    new: (a, b) => t(b.createdAt) - t(a.createdAt),
    name: (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'en', { sensitivity: 'base' }),
    members: (a, b) => (Number(b.membersRegister) || 0) - (Number(a.membersRegister) || 0),
    activity: (a, b) => t(b.lastDeskActivity) - t(a.lastDeskActivity),
    trial: (a, b) => trialKey(a) - trialKey(b),
  }[key] || ((a, b) => t(b.createdAt) - t(a.createdAt));
  return [...gyms].sort(by);
}

/** The numbers across the top of the gym list. */
export function summary(gyms, now = Date.now()) {
  const n = (f) => gyms.filter((g) => inFilter(g, f, now)).length;
  return {
    gyms: gyms.length,
    members: gyms.reduce((s, g) => s + (Number(g.membersRegister) || 0), 0),
    membersApp: gyms.reduce((s, g) => s + (Number(g.membersApp) || 0), 0),
    newWeek: gyms.filter((g) => now - Date.parse(g.createdAt) <= 7 * DAY_MS).length,
    onTrial: n('trial'),
    endingSoon: n('ending'),
    ended: n('ended'),
    paying: n('paying') + n('lifetime'),
    needLook: needsLook(gyms, now),
  };
}

/**
 * The free-trial quick picks on a gym's page: +1, +2, ... months from the trial's end (from today
 * when it has ended), never past the cap, then the cap itself. Each: { label, endsAt }. Empty at the cap.
 */
export function trialPicks(g, now = Date.now()) {
  const cap = trialCap(g);
  if (!cap) return [];
  const capMs = Date.parse(cap);
  const end = g.trialEndsAt ? Date.parse(g.trialEndsAt) : NaN;
  const from = Number.isNaN(end) ? now : Math.max(end, now);
  const out = [];
  for (let m = 1; m <= TRIAL_CAP_MONTHS; m++) {
    const at = addMonths(new Date(from).toISOString(), m);
    if (Date.parse(at) > capMs) break;
    out.push({ label: `+${m} ${m === 1 ? 'month' : 'months'} (to ${dateWords(at)})`, endsAt: at });
  }
  const last = out.length ? Date.parse(out[out.length - 1].endsAt) : from;
  if (capMs > last && capMs > now) out.push({ label: `Up to the most allowed (${dateWords(cap)})`, endsAt: cap });
  return out;
}

/** The cap in words, for the gym page. */
export function capWords(g) {
  const cap = trialCap(g);
  return cap ? `The free trial can go up to ${dateWords(cap)} at most (6 months from its start on ${dateWords(g.trialStartsAt)}).` : '';
}

/** The India day of a moment as a date box wants it ("2027-01-24"); '' for nothing. */
export function indiaDayOf(iso) {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? '' : new Date(t + IST_MS).toISOString().slice(0, 10);
}

/** An India day picked in a date box ("2027-01-24") as the end of that day, India time; else null. */
export function endOfIndiaDay(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(day || '')) ? new Date(`${day}T23:59:59+05:30`).toISOString() : null;
}

// ------------------------------------------------------------------ "Export gyms (CSV)"
// Gym-level facts only: never a member's name or number (HQ sees counts). The gym owner's own name
// and mobile are MettleUp's business contact. Gyms carry no city yet, so there is no city column.
const CSV_COLUMNS = [
  ['Gym name', (g) => g.name],
  ['Gym code', (g) => g.joinCode],
  ['Owner name', (g) => g.ownerName],
  ['Owner mobile', (g) => g.ownerPhone],
  ['Started', (g) => dateWords(g.createdAt)],
  ['Status', (g) => STATUS_WORDS[g.status] || g.status],
  ['Free trial ends', (g) => dateWords(g.trialEndsAt)],
  ['Plan', (g) => PLAN_WORDS[g.plan] || g.plan || ''],
  ['Billing', (g) => BILLING_WORDS[g.billing] || g.billing || ''],
  ['Paid until', (g) => (g.billing === 'lifetime' ? 'for ever' : dateWords(g.paidUntil))],
  ['Members in the register', (g) => Number(g.membersRegister) || 0],
  ['Members in the app', (g) => Number(g.membersApp) || 0],
];

/** One CSV cell: quoted when needed; a cell a spreadsheet would run as a formula gets a ' first. */
export function csvCell(v) {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const BOM = String.fromCharCode(0xfeff);

/** The gym list as CSV text (with a byte-order mark so Excel reads Hindi names right). */
export function gymsCsv(gyms) {
  const lines = [CSV_COLUMNS.map(([head]) => csvCell(head)).join(',')];
  for (const g of gyms) lines.push(CSV_COLUMNS.map(([, f]) => csvCell(f(g))).join(','));
  return `${BOM}${lines.join('\r\n')}\r\n`;
}

/** "mettleup-gyms-2026-10-24.csv" (India day). */
export function csvName(now = Date.now()) {
  return `mettleup-gyms-${new Date(now + IST_MS).toISOString().slice(0, 10)}.csv`;
}

// ------------------------------------------------------------------ gym groups and branches (0031, #41)
// A gym business with several branches is a GROUP; each branch is its own gym row (own records,
// receipts, staff). HQ shows the group with its branches and the members of each branch. MettleUp's
// prices are PER BRANCH (the landing page says so); HQ shows that as information only: nothing is
// billed from here.

/** The landing page's monthly prices per branch, in rupees (apps/dashboard/public/home).
 *  Owner's pick A on #30 (30 Oct 2026): Starter ₹999, Pro ₹1,499. A 2nd or later branch pays half (#41). */
export const BRANCH_PRICES = { starter: 999, pro: 1499 };

/** A 2nd or later branch's monthly price: half, rounded down (₹999 -> ₹499, ₹1,499 -> ₹749). PURE. */
export function extraBranchPrice(price) {
  return Math.floor((Number(price) || 0) / 2);
}

/** gymId -> { groupId, groupName, branchNo, branches } for every gym in a group. PURE. */
export function branchOf(groups) {
  const out = new Map();
  for (const grp of Array.isArray(groups) ? groups : []) {
    const branches = Array.isArray(grp.branches) ? grp.branches : [];
    branches.forEach((b, i) => out.set(b.gymId, { groupId: grp.groupId, groupName: grp.name, branchNo: i + 1, branches: branches.length, receiptPrefix: b.receiptPrefix || null }));
  }
  return out;
}

/** R-1313: what HQ must know before it deletes the first of several branches; '' for each other gym. PURE. */
export function firstBranchDeleteWords(groups, gymId) {
  const b = branchOf(groups).get(gymId);
  return b && b.branchNo === 1 && b.branches > 1 ? 'This is the first branch. After it is gone, the next branch pays the full price. Tell the owner first.' : '';
}

/** Groups with 2 or more branches, biggest first, each branch joined to its HQ gym row when known. PURE. */
export function groupCards(groups, gyms) {
  const byId = new Map((Array.isArray(gyms) ? gyms : []).map((g) => [g.gymId, g]));
  return (Array.isArray(groups) ? groups : [])
    .map((grp) => {
      const branches = (Array.isArray(grp.branches) ? grp.branches : []).map((b) => ({ ...b, gym: byId.get(b.gymId) || null }));
      return {
        groupId: grp.groupId,
        name: grp.name,
        branches,
        membersRegister: branches.reduce((n, b) => n + (Number(b.membersRegister) || 0), 0),
        membersApp: branches.reduce((n, b) => n + (Number(b.membersApp) || 0), 0),
      };
    })
    .filter((g) => g.branches.length >= 2)
    .sort((a, b) => b.branches.length - a.branches.length || b.membersRegister - a.membersRegister || String(a.name).localeCompare(String(b.name)));
}

/** "3 branches: the first at full price, the others at half, so Starter ₹1,997 or Pro ₹2,997 a month
 *  for all of them (information only)." PURE. */
export function groupPriceWords(branches) {
  const n = Number(branches) || 0;
  const r = (x) => `₹${(n > 0 ? x + extraBranchPrice(x) * (n - 1) : 0).toLocaleString('en-IN')}`;
  return `${count(n, 'branch', 'branches')}: the first at full price, the others at half, so Starter ${r(BRANCH_PRICES.starter)} or Pro ${r(BRANCH_PRICES.pro)} a month for all of them. Information only: nothing is billed here.`;
}

// ------------------------------------------------------------------ Needs you (R-319 item 8)
// "whenever there is a new action waiting to do anything, there is a notification waiting for the
// user to really act on" - also in HQ. One list, one number on the menu and in the tab title.

/** New gyms HQ has not checked yet: status 'trial', made in the last 14 days, not a test or demo gym. PURE. */
export const NEW_GYM_DAYS = 14;
export function newGymsToCheck(gyms, now = Date.now()) {
  return (Array.isArray(gyms) ? gyms : []).filter((g) => {
    if (!g || g.status !== 'trial' || testKind(g)) return false;
    const made = Date.parse(g.createdAt || '');
    return Number.isFinite(made) && now - made <= NEW_GYM_DAYS * 24 * 60 * 60 * 1000;
  });
}

/** The screen of "Ask MettleUp to call me" (R-1194; deploy/panel/callMe.js writes these rows). */
export const CALL_ME_SCREEN = 'sign-in/call-me';

/** What the person typed, from the four lines that our server wrote: { gym, number, other, time }. PURE. */
export function callRequest(text) {
  const line = (name) => (new RegExp(`^${name}: (.*)$`, 'm').exec(String(text || '')) || [])[1] || '';
  return { gym: line('Gym'), number: line('Number'), other: line('Other number'), time: line('Best time') };
}

/**
 * R-1196: one email to contact@mettleup.fit as deploy/mail/worker.js (rowText) keeps it: five lines, an empty line, the text.
 * A typed subject cannot add a line: the Worker makes one line of each value. "Proven" is only the line right above the empty
 * one. PURE.
 */
export function mailOf(text) {
  const all = String(text || '').split('\n');
  const end = all.includes('') ? all.indexOf('') : all.length;
  const head = all.slice(0, end);
  const line = (name) => (head.find((l) => l.startsWith(`${name}: `)) || '').slice(name.length + 2);
  return {
    from: line('From'), address: line('Address'), answerTo: line('Answer to'), subject: line('Subject'),
    proven: head.at(-1) === 'Proven: yes', text: all.slice(end + 1).join('\n'),
  };
}

/** The link of "Answer", or '' when the address is not a plain one: a % or a comma could add a second address. PURE. */
export function answerLink(mail) {
  if (!/^[A-Za-z0-9._+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(mail.answerTo)) return '';
  return `mailto:${mail.answerTo}?subject=${encodeURIComponent(`Re: ${mail.subject.replace(/^(?:re:\s*)+/i, '')}`)}`;
}

/** 98290 12345: easy to read and to compare. PURE. */
export const spacedNumber = (n) => String(n || '').replace(/^(\d{5})(\d{5})$/, '$1 $2');

/** Every gym whose first owner has this number (the list of gyms holds the first owner only). PURE. */
export function callMatches(gyms, number) {
  return /^\d{10}$/.test(number) ? (Array.isArray(gyms) ? gyms : []).filter((g) => g && g.ownerPhone === number) : [];
}

/** What stands on the gym's page in HQ, and a stranger does not know. */
export const CALL_CHECK = [
  'Call only a number that is saved for the gym. No answer: call again later, or call the gym’s number on Google Maps and ask the owner to call you back from the saved number.',
  'Give no code on a call to the Google Maps number: strangers can change it. If the saved number is lost, ask Claude first.',
  'Ask the day the gym started on MettleUp, and its plan or last payment to MettleUp. The gym’s page shows both.',
  'If an answer is wrong, give no code.',
  'On the gym’s page, tap “Make a new sign-in code”. Read the code out on the same call. Then tap “Done” here.',
];

/**
 * The lines of HQ's "Needs you" list, from /api/needs: { callsWaiting, mailsWaiting, leadsNew, gymsNew, helpNeedsReply, feedbackNew, ... }
 * (a part that could not be read is null and left out). Each line: { key, n, words, href }, and `subject` = its short words for an
 * alert or the subject of an alarm email, where the full words are too long or hold a web address. PURE.
 */
export function needsLines(d, now = Date.now()) {
  const lines = [
    // R-1194: first, and red: this gym cannot work until somebody calls.
    ['calls', d && d.callsWaiting, (n) => `Call ${n === 1 ? '1 person' : `${n} people`} who cannot sign in`, '#feedback/call-me', 'bad'],
    // R-1402: 24 hours to answer, so it stands high, and red when they are over.
    ['feed-reports', d && d.feedReports && d.feedReports.open, (n) => `${count(n, 'report')} in the Gym feed${feedOldestWords(d.feedReports, now)}`, '#feedreports', d && feedOver(d.feedReports, now) ? 'bad' : undefined, (n) => (n === 1 ? 'A report in the Gym feed' : `${n} reports in the Gym feed`)],
    // R-1196: emails to contact@, saved by deploy/mail.
    ['mails', d && d.mailsWaiting, (n) => `Answer ${count(n, 'email')} to contact@mettleup.fit`, '#feedback/mail', undefined, (n) => `${count(n, 'email')} to answer`],
    ['mail-full', d && d.mailFull, () => 'HQ can take no more emails now. New ones may be only in Gmail. Delete some to make room.', '#feedback/mail', 'bad', () => 'HQ has no room for more emails'],
    ['help', d && d.helpNeedsReply, (n) => `${count(n, 'help question')} waiting for your reply`, '#feedback/needs-reply'],
    ['leads', d && d.leadsNew, (n) => `${count(n, 'new lead')} to call`, '#leads'],
    ['gyms', d && d.gymsNew, (n) => `${count(n, 'new gym')} to check`, '#gyms'],
    ['feedback', d && d.feedbackNew, (n) => `${count(n, 'new feedback message')} to read`, '#feedback/new'],
    ['mail-quiet', d && d.mailsQuiet, (n) => `Look at ${n === 1 ? '1 email from a robot or a sender' : `${n} emails from robots or senders`} that failed the check`, '#feedback/mail'],
    ['payments', d && d.paymentsWaiting, (n) => `${count(n, 'payment')} to confirm`, '#payments'],
    ['checks', d && d.paymentsToCheck, (n) => `${count(n, 'online payment')} to check (paid, but not added to a plan)`, '#payments'],
  ];
  const out = lines.filter(([, n]) => Number(n) > 0).map(([key, n, words, href, tone, subject]) => ({ key, n: Number(n), words: words(Number(n)), href, ...(tone ? { tone } : {}), ...(subject ? { subject: subject(Number(n)) } : {}) }));
  const u = usageLine(d && d.usageAlert);
  const b = backupLine(d && d.backupAlert);
  return [...outageLines(d && d.outage), ...out, ...(u ? [u] : []), ...(b ? [b] : []), ...[...whatsappLines(d && d.whatsapp), ...readLogLines(d && d.readLog)].filter((l) => l.n > 0), ...aiLines(d && d.ai), ...roomLines(d && d.room), ...faultLines(d && d.faults, now), ...pushDownLines(d && d.pushDown), ...cleanupLines(d && d.cleanup)];
}

// ------------------------------------------------------------------ Reports in the Gym feed (R-1402, 0239)
const FEED_ANSWER_MS = 24 * 60 * 60 * 1000;

/** "3 hours left", "less than 1 hour left", "the 24 hours are over"; '' when the day is not known. PURE. */
export function timeLeft(until, now = Date.now()) {
  const left = Date.parse(until) - now;
  if (!Number.isFinite(left)) return '';
  if (left <= 0) return 'the 24 hours are over';
  const hours = Math.floor(left / (60 * 60 * 1000));
  return hours < 1 ? 'less than 1 hour left' : `${count(hours, 'hour')} left`;
}
const feedEnd = (f) => (Number.isFinite(Date.parse(f?.oldest)) ? new Date(Date.parse(f.oldest) + FEED_ANSWER_MS).toISOString() : '');
const feedOver = (f, now) => Number(f?.open) > 0 && Date.parse(feedEnd(f)) <= now;
function feedOldestWords(f, now) {
  const left = timeLeft(feedEnd(f), now);
  if (!left || Number(f.open) === 1) return left ? `, ${left}` : '';
  return feedOver(f, now) ? ', the oldest is late' : `, ${left} for the oldest`;
}

const FEED_REASON = { rude: 'Rude or sexual', photo: 'The photo is not okay', pretend: 'Pretends to be someone else', other: 'Something else' };
const clean = (v) => (typeof v === 'string' ? v.trim() : '');

/**
 * One report of /api/feed-reports in words: { title, reason, lines (what was reported), from, blocked, note, left, over, answered }.
 * Only what the member wrote is in it: no number, no weight. PURE.
 */
export function feedReportWords(r, now = Date.now()) {
  const copy = r.copy && typeof r.copy === 'object' ? r.copy : {};
  const own = (Array.isArray(copy.ex) ? copy.ex : []).map(clean).filter(Boolean);
  const person = r.kind === 'person';
  const line = clean(copy.line);
  const left = timeLeft(r.until, now);
  const blocked = Number(r.blockedBy) || 0;
  return {
    title: `${person ? 'Profile' : 'Workout'} of ${clean(r.name) || 'A member'}`,
    reason: FEED_REASON[r.reason] || FEED_REASON.other,
    lines: person
      ? [`Name: “${clean(r.name) || 'A member'}”`, ...(line ? [`Line: “${line}”`] : [])]
      : [`Workout name: “${clean(copy.workout) || 'Workout'}”`, ...(own.length ? [`Exercise names that the member wrote: ${own.join(', ')}`] : [])],
    from: `Reported by ${clean(r.reporter) || 'a member'} on ${when(r.at)}`,
    blocked: blocked ? `Blocked by ${blocked === 1 ? '1 person' : `${blocked} people`}` : '',
    note: r.onlyHq ? 'This person works at the gym. The gym does not see this report: only you can answer it.' : '',
    left: left ? left[0].toUpperCase() + left.slice(1) : '',
    over: Number.isFinite(Date.parse(r.until)) && Date.parse(r.until) <= now,
    answered: r.decidedAt
      ? `${r.decision === 'removed' ? 'Removed' : 'Kept'} by ${r.decidedBy === 'hq' ? 'MettleUp' : `the gym${clean(r.decidedName) ? ` (${clean(r.decidedName)})` : ''}`} on ${when(r.decidedAt)}`
      : '',
  };
}

/** What HQ asks before an answer, and '' when the answer takes nothing away. PURE. */
export function feedSure(r, remove, stop) {
  const person = r.kind === 'person';
  const first = !remove ? '' : person
    ? 'Delete the photo and the line of this profile? They cannot come back. The member can add new ones.'
    : 'Remove this workout from the feed? Gym mates do not see it any more, and the gym cannot put it back.';
  const second = !stop ? '' : 'The member is stopped in the Gym feed and can share nothing until the gym or MettleUp allows it again.';
  return [first, second].filter(Boolean).join('\n\n');
}

/** The picture of /api/feed-photo as an image address: a small JPEG in base64, or null. PURE. */
export function feedPhotoSrc(v) {
  return typeof v === 'string' && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v) ? `data:image/jpeg;base64,${v}` : null;
}

/** R-1245: an alert that the push company took longer ago than this says nothing about this browser any more. */
const RING_KNOWN_MS = 7 * 24 * 60 * 60 * 1000;

/** What the Alerts card says about this browser: [words, tone]. `lastAt` (ms) = when an alert was last taken for it. PURE. */
export function ringWords({ state, lastAt }, now = Date.now()) {
  if (state === 'no') return ['Alerts work on this device only while HQ is open. The set-up did not finish: the browser or our server did not answer. Tap "Try again".', 'warn'];
  if (state === 'cannot') return ['Alerts work on this device only while HQ is open. This browser cannot show them when HQ is closed.', 'warn'];
  if (!lastAt || now - lastAt > RING_KNOWN_MS) return ['HQ does not know if alerts still reach this device. Tap "Send me a test" below.', 'warn'];
  return [`Alerts are on for this device, even when HQ is closed. The last one went out on ${when(new Date(lastAt).toISOString())}.`, 'good'];
}

/** The answer to "Send me a test", from POST /api/alarm-test: [words, tone]. It never says that a device rang. PURE. */
export function testWords({ app, browsers }) {
  const to = [];
  const not = [];
  if (app.took > 0) to.push('your phone app');
  else if (app.asked > 0) not.push('your phone app');
  if (browsers.took > 0) to.push(`${browsers.took} of ${count(browsers.asked, 'browser')}`);
  else if (browsers.asked > 0) not.push('your browsers');
  if (to.length === 0) return ['The test did not go out. Try again in a minute.', 'warn'];
  const missed = not.length > 0 ? ` It did not go out to ${not.join(' and ')}.` : '';
  return [`The test went out to ${to.join(' and to ')}.${missed} If a device shows nothing, look at its notification settings.`, missed ? 'warn' : 'good'];
}

/** R-1238: what is down now, from /api/needs outage { keys, names, since } (deploy/hq/outageAlarm.js, which also tells the owner). PURE. */
export function outageLines(o) {
  if (!o || !Array.isArray(o.keys) || !o.keys.length || !o.names || !when(o.since)) return [];
  return [{
    key: 'outage',
    n: 1,
    tone: 'bad',
    words: `MettleUp is down since ${when(o.since)}: ${o.names}. Members or gyms may not be able to use it now. Tell Claude: outage, ${o.keys.join(', ')}.`,
    href: '#needs',
  }];
}

// R-1263: the AI service stopped (deploy/hq/aiAlarm.js, which also tells the owner).
const AI_WHY = {
  credit: 'its credit is used up, or a spending limit is reached',
  key: 'the AI service does not accept our key',
  model: 'the AI service does not know the AI model that we use',
  busy: 'the AI service says that it gets too many questions now',
  down: 'the AI service has a fault or does not answer in time',
};

const AI_PART = {
  assist: { name: 'the AI Assistant', hurt: 'Gym owners cannot use the AI Assistant.' },
  help: { name: 'Help', hurt: 'In Help, people get no AI answer.' },
};
const aiWait = (cause) => `This can end by itself. If this line is still here after 2 hours, tell Claude: ai alarm, ${cause}.`;
const AI_NEXT = { credit: 'Only you can repair the credit: add credit or raise the limit on platform.claude.com.', busy: aiWait('busy'), down: aiWait('down') };

/** The AI's line for the top of every HQ page and for Needs you, from /api/needs ai { why: "assist:key+help:busy", since }; none while it works. PURE. */
export function aiLines(a) {
  const list = String((a && a.why) || '').split('+').map((w) => w.split(':'));
  if (!list.every(([part, cause]) => Object.hasOwn(AI_PART, part) && Object.hasOwn(AI_WHY, cause)) || !when(a.since)) return [];
  const causes = [...new Set(list.map(([, cause]) => cause))];
  const why = causes.length > 1 ? list.map(([part, cause]) => `${AI_WHY[cause]} (${AI_PART[part].name})`) : [AI_WHY[causes[0]]];
  return [{
    key: 'ai',
    n: 1,
    tone: 'bad',
    words: [
      `The AI does not answer in ${list.map(([part]) => AI_PART[part].name).join(' and in ')} since ${when(a.since)}: ${why.join('; ')}.`,
      ...list.map(([part]) => AI_PART[part].hurt),
      ...causes.map((c) => AI_NEXT[c] || `Tell Claude: ai alarm, ${c}.`),
    ].join(' '),
    href: '#needs',
  }];
}

// F551 (R-1223): "Verify with WhatsApp" stopped (deploy/hq/whatsappAlarm.js, which also emails the owner).
const WHATSAPP_WHY = {
  silent: 'people tried to verify, but no message has reached MettleUp',
  setup: 'a setting is missing on our server',
  database: 'our small database does not answer',
  number: 'Meta says that the MettleUp number is not connected',
};

/**
 * WhatsApp's lines for the top of every HQ page and for Needs you, from /api/needs whatsapp { on, down, replies, since }.
 * Each as readLogLines below. `since` is the time of the bigger fault, so with both the replies line says none. PURE.
 */
export function whatsappLines(w) {
  if (!w || typeof w !== 'object') return [];
  if (w.on === false) return [{ key: 'whatsapp-off', n: 0, tone: 'muted', words: 'WhatsApp verifying is switched off.', href: '#needs' }];
  const since = when(w.since) ? ` since ${when(w.since)}` : '';
  const out = [];
  if (Object.hasOwn(WHATSAPP_WHY, w.down)) {
    out.push({
      key: 'whatsapp',
      n: 1,
      tone: 'bad',
      words: `WhatsApp is not working${since}: ${WHATSAPP_WHY[w.down]}. New members cannot join, and owners cannot reset their PIN. `
        + `Tell Claude: whatsapp alarm, ${w.down}.`,
      href: '#needs',
    });
  }
  if (w.replies === 'token') {
    out.push({
      key: 'whatsapp-replies',
      n: 1,
      tone: 'bad',
      words: `WhatsApp replies are not working${out.length ? '' : since}: the key for WhatsApp ended or was removed. `
        + 'Members can still verify, but MettleUp cannot answer them in WhatsApp. Tell Claude: whatsapp alarm, token.',
      href: '#needs',
    });
  }
  return out;
}

// R-601: the direct-read record (deploy/hq/readLogAlert.js). Supabase keeps its logs about a day, so a failure
// loses looks for good; the watch workflow also emails the owner (scripts/watch/outage.mjs).
export const READ_LOG_WHY = {
  key: 'Supabase refused the logs key (it may have ended or been deleted)',
  unreachable: 'Supabase\u2019s logs service did not answer',
  logs: 'Supabase would not give the logs',
  server: 'the gym server did not take the record',
  setup: 'the gym server is missing the read log setup',
  error: 'it stopped with an error',
};

/**
 * The read log's lines for the top of every HQ page and for Needs you, from /api/needs readLog. Each:
 * { key, n, tone, words, href }; n 0 = shown, never counted (the grey "off" line). PURE.
 */
export function readLogLines(r, now = Date.now()) {
  if (!r || typeof r !== 'object') return [];
  if (r.on === false) return [{ key: 'readlog-off', n: 0, tone: 'muted', words: 'Read log is off: no logs key saved.', href: '#needs' }];
  const out = [];
  if (r.failing) {
    out.push({
      key: 'readlog',
      n: 1,
      tone: 'bad',
      words: `Read log is not working since ${when(r.failingSince) || 'over an hour ago'}: ${READ_LOG_WHY[r.why] || READ_LOG_WHY.error}. `
        + 'Supabase keeps its logs only about a day, so direct looks at gym data are not being recorded. Fix it today.',
      href: '#needs',
    });
  }
  if (r.renewNow && /^\d{4}-\d\d-\d\d$/.test(String(r.keyEnds || ''))) {
    const ended = indiaDayOf(new Date(now).toISOString()) > r.keyEnds;
    out.push({
      key: 'readlog-key',
      n: 1,
      tone: 'warn',
      words: `The logs key ${ended ? 'ended' : 'ends'} on ${dateWords(`${r.keyEnds}T12:00:00Z`)}. In Supabase, make a new \u201cLogs read\u201d token `
        + 'for the MettleUp project and paste it into Add a key as SUPABASE_LOGS_TOKEN. Then tell Claude its end date.',
      href: '#needs',
    });
  }
  return out;
}

/**
 * R-519: the week's (R-1396: or today's) Cloudflare free-limit alert as a Needs you line (or null). The free plan stops every
 * Worker for the rest of a UTC day past 100,000 requests (00:00 UTC = 05:30 India time). `blind`: HQ cannot read the count. PURE.
 */
export function usageLine(a) {
  if (a && a.blind) {
    const since = when(a.since);
    return {
      key: 'usage',
      n: 1,
      words: `Cloudflare free limit: HQ cannot read today's count${since ? ` since ${since}` : ', because its key is missing'}. You would not hear that the limit is near. Ask Claude to look at it now.`,
      href: '#system',
    };
  }
  if (!a || !(Number(a.level) > 0)) return null;
  const n = (v) => Math.round(Number(v) || 0).toLocaleString('en-IN');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(a.day || ''))
    ? new Date(`${a.day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    : 'one day';
  const over = Number(a.requests) >= Number(a.limit || 100000);
  return {
    key: 'usage',
    n: 1,
    words: `Cloudflare free limit: on ${day} our apps used ${n(a.requests)} of the ${n(a.limit || 100000)} requests allowed a day (${Math.round(Number(a.pct) || 0)}%). `
      + (over ? 'Past the limit they stopped until 05:30 India time.' : 'Past the limit they stop until 05:30 India time.')
      + ' The paid plan ($5 a month) lifts it.',
    href: '#system',
  };
}

// R-844: the nightly backup's own line (deploy/hq/backupWatch.js). At most one; nothing while all is well.
/** "1 Nov 2026" for a YYYY-MM-DD day. PURE. */
function longDay(d) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))
    ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    : 'an unknown day';
}

/** The backup line for Needs you, from /api/needs backupAlert, or null. { key, n, tone, words, href }. PURE. */
export function backupLine(a) {
  if (!a || typeof a !== 'object') return null;
  const line = (tone, words) => ({ key: 'backup', n: 1, tone, words, href: '#system' });
  if (a.kind === 'night-failed') {
    const what = a.failed && a.failed.length === 1
      ? (a.failed[0] === 'web' ? 'the website copy (online payments, leads, help questions)' : 'the gym copy (members, payments, workouts)')
      : a.failed && a.failed.length === 2 ? 'neither copy' : 'the copy';
    // G5 feel review (10 Dec 2026): say which copy WAS saved, so one failed copy does not read as everything lost.
    const kept = a.failed && a.failed.length === 1 ? (a.failed[0] === 'web' ? ' The gym copy was saved.' : ' The website copy was saved.') : '';
    return line('bad', `Last night’s backup failed${a.day ? ` (${longDay(a.day)})` : ''}: ${what} ${a.failed && a.failed.length === 2 ? 'was saved' : 'was not saved'}.${kept} Ask Claude now.`);
  }
  // G5 review (10 Dec 2026): no night has written its record for over 30 hours (the run never finished).
  if (a.kind === 'night-late') return line('bad', `The nightly backup has not run ${a.day ? `since ${longDay(a.day)}` : 'for over a day'}, so no newer copy is saved. Ask Claude now.`);
  // R-1229: the copy in pieces (0188) did not work last night; the old way did, but it stops when the gyms grow.
  if (a.kind === 'old-way') return line('warn', 'Last night’s backup is good, but it was made the old way. The old way will stop working when the gyms grow. Ask Claude to look at it this week.');
  if (a.kind === 'drill-failed') return line('bad', `The last restore check failed on ${longDay(a.day)}. The backup may not bring the data back. Ask Claude now.`);
  if (a.kind === 'keeping-long') return line('bad', 'Old backup copies are not being deleted. They may be kept longer than the 7 days the privacy notice promises. Ask Claude now.');
  if (a.kind === 'full' && a.limit === 'time' && Number(a.level) >= 80) return line('bad', 'The nightly backup now takes 80% of its time limit. Nothing is lost yet, but a night’s copy will soon fail. Ask Claude for the next step now.');
  if (a.kind === 'full' && Number(a.level) >= 80) return line('bad', 'Nightly backup is 80% full. Nothing is lost yet, but a night’s copy will soon fail. Ask Claude for the next step now.');
  if (a.kind === 'drill-late') {
    const n = Math.max(1, Number(a.daysLate) || 1);
    return line('warn', `The monthly restore check is ${n} ${n === 1 ? 'day' : 'days'} late. Last proven: ${longDay(a.lastDay)}. Ask Claude to run it.`);
  }
  if (a.kind === 'drill-never') return line('warn', 'The nightly backup has never been restored for real. Ask Claude to run the restore check.');
  if (a.kind === 'full' && a.limit === 'time' && Number(a.level) >= 60) return line('warn', 'The nightly backup now takes 60% of its time limit. Nothing is lost yet. Ask Claude to plan more room before it reaches 80%.');
  if (a.kind === 'full' && Number(a.level) >= 60) return line('warn', 'Nightly backup is 60% full. Nothing is lost yet. Ask Claude to plan more room before it reaches 80%.');
  return null;
}

// R-1187 HQ: storage line (deploy/hq/room.js judges once an hour; these are the words).
const ROOM_WORDS = {
  store: {
    60: ' Nothing is lost. Ask Claude to plan more space before it reaches 80%.',
    80: ' When it is full, nothing new can be saved. Ask Claude for more space now.',
  },
  files: {
    60: ' Ask Claude to plan more space.',
    80: ' When it is full, new pictures cannot be saved. Ask Claude for more space now.',
  },
};

/** Who the hourly storage check is in the HQ log (deploy/hq/room.js asks with this name). */
export const STORAGE_CHECK_ACTOR = 'storage-check@mettleup.fit';

/** The rows the Log page draws: all but the hourly storage check's own (24 a day). PURE. */
export function logRows(rows) {
  return rows.filter((r) => r.actor !== STORAGE_CHECK_ACTOR);
}

/** The storage lines for Needs you, from /api/needs room. Each { key, n, tone, words, href }; odd values give none. PURE. */
export function roomLines(list) {
  const line = (key, tone, words) => ({ key: `room-${key}`, n: 1, tone, words, href: '#system' });
  return (Array.isArray(list) ? list : []).flatMap((l) => {
    const since = when(l && l.since);
    if (l && l.kind === 'blind' && since) return [line('blind', 'bad', `HQ has not been able to check how full our storage is since ${since}. Ask Claude to look at it now.`)];
    if (l && l.kind === 'unreadable') return [line('unreadable', 'bad', 'HQ could not read its last storage check. Ask Claude to look at it now.')];
    const end = l && l.kind === 'full' && ROOM_WORDS[l.space] && ROOM_WORDS[l.space][l.level];
    if (!end || ![l.pct, l.mb, l.limitMb].every(Number.isFinite)) return [];
    const start = `Our ${l.space === 'files' ? 'picture storage' : 'storage'} is ${l.pct}% full (${l.mb} of ${l.limitMb} MB).`;
    return [line(`${l.space}-${l.level}`, l.level === 80 ? 'bad' : 'warn', `${start}${end}${l.level === 80 && since ? ` Last checked: ${since}.` : ''}`)];
  });
}

// R-1234 (F567): jobs that the gym server could not finish (0191). The line stays 48 hours after the last one.
const FAULT_SHOWN_MS = 48 * 60 * 60 * 1000;

/** The gym server writes down at most 200 of one job in an hour (0191), so a big number is "or more". PURE. */
const times = (n) => (n >= 200 ? `${n.toLocaleString('en-IN')} times or more` : count(n, 'time'));

/** From /api/needs faults { day, last, week }. `subject`: the short words for the email (deploy/hq/needsMail.js). PURE. */
export function faultLines(f, now = Date.now()) {
  const last = when(f && f.last);
  if (!last || now - Date.parse(f.last) > FAULT_SHOWN_MS) return [];
  return [{
    key: 'faults',
    n: 1,
    tone: 'warn',
    words: `The gym server could not finish a small job, for example an alert to a gym or a member. Last time: ${last}${f.day > 0 ? ` (${times(f.day)} in 24 hours)` : ''}. `
      + 'What people saved is safe, but that job was not done. Tell Claude: failed jobs.',
    subject: 'a small job failed on the gym server',
    href: '#system',
  }];
}

/** The names of the failed jobs for System, from /api/system room: [] when there are none. PURE. */
export function faultRows(record) {
  const week = record && record.faults && record.faults.week;
  return (Array.isArray(week) ? week : []).map((x) => ({ name: `${x.fn} (${x.state})`, times: times(x.n) }));
}

// R-1234 (F568): pop-ups for members' phones do not leave (deploy/hq/pushHealth.js).
const PUSH_WHY = {
  key: 'our key for Google is missing or broken',
  google: 'Google does not accept our key, or Google is down',
  refused: 'Google does not let our key send pop-ups',
};

/** From /api/needs pushDown { since, why }. PURE. */
export function pushDownLines(p) {
  if (!p || !Object.hasOwn(PUSH_WHY, p.why) || !when(p.since)) return [];
  return [{
    key: 'push-down',
    n: 1,
    tone: 'bad',
    words: `Pop-ups do not reach members\u2019 phones since ${when(p.since)}: ${PUSH_WHY[p.why]}. The app still looks for news by itself, about every 15 minutes. Tell Claude: phone pop-ups, ${p.why}.`,
    subject: 'pop-ups do not reach members\u2019 phones',
    href: '#needs',
  }];
}

// R-1236 (audit C-24): the nightly deletion of old records failed two nights in a row or more (deploy/hq/cleanupWatch.js).
const CLEANUP_PARTS = {
  server: 'old sign-in history, support looks and HQ log lines',
  web: 'old feedback, leads and AI counts',
  keep: 'old gym and member records past their time in the privacy notice',
  door: 'old door machine visits',
  ai: 'old AI requests',
  tests: 'our own test gyms',
  codes: 'old crash reports and WhatsApp codes',
};

/** From /api/needs cleanup: { failed, nights, since } or { silentSince }. PURE. */
export function cleanupLines(c) {
  const silent = when(c && c.silentSince);
  if (silent) {
    return [{ key: 'cleanup', n: 1, tone: 'warn', words: `The nightly clean-up has not come to its end since ${silent}. Old records may stay longer than our privacy notice promises. Tell Claude: nightly clean-up, stopped.`, href: '#needs' }];
  }
  const parts = c && Array.isArray(c.failed) ? c.failed.filter((p) => Object.hasOwn(CLEANUP_PARTS, p)) : [];
  if (!parts.length || !when(c.since) || !(Number(c.nights) > 1)) return [];
  return [{
    key: 'cleanup',
    n: 1,
    tone: 'warn',
    words: `The nightly clean-up has not worked for ${Number(c.nights)} nights in a row (since ${when(c.since)}). Not deleted: ${parts.map((p) => CLEANUP_PARTS[p]).join('; ')}. `
      + `They stay longer than our privacy notice promises. Tell Claude: nightly clean-up, ${parts.join(', ')}.`,
    href: '#needs',
  }];
}

const AI_COST_PARTS = [
  ['assist', 'AI Assistant', 'request'],
  ['columns', 'Matching the columns of member lists', 'read'],
  ['help', 'Answers to help questions', 'answer'],
  ['english', 'English helper in HQ', 'use'],
];

/** R-1236 (audit D-60): this month's AI cost on System, from /api/system aiCost: { total, rows: [{ name, words }] }; a part that could not be read says so. PURE. */
export function aiCostRows(cost) {
  const c = cost || {};
  const read = AI_COST_PARTS.filter(([key]) => c[key]);
  return {
    total: `${read.length < AI_COST_PARTS.length ? 'at least' : 'about'} ${rupeesExact(read.reduce((n, [key]) => n + (Number(c[key].rupees) || 0), 0))}`,
    rows: AI_COST_PARTS.map(([key, name, one]) => ({
      name,
      words: c[key] ? `about ${rupeesExact(c[key].rupees)}, ${count(c[key].calls, one)}${c[key].failed ? `, ${c[key].failed} failed` : ''}` : 'could not be read right now',
    })),
  };
}

/**
 * R-1405, R-1409: the card "Plus for life" on System, from /api/system plusLife; null when HQ could not read it. `lines` = the
 * places, `limit` = the form for the most gifts of each phone type. A gym server without 0231 has one pool and no limit. PURE.
 */
export function plusLifeWords(p) {
  if (!p || !Number.isFinite(p.places) || !Number.isFinite(p.taken) || typeof p.on !== 'boolean') return null;
  const pools = Array.isArray(p.pools) && p.pools.length ? p.pools : null;
  const one = `${p.taken} of ${p.places} places given. ${Math.max(0, p.places - p.taken)} left.`;
  const switchWords = p.on
    ? { state: 'The offer is on.', button: 'Stop the offer', no: 'Keep it on',
      question: 'Stop the offer? No new member gets MettleUp Plus for life. The members who have it keep it.' }
    : { state: 'The offer is off.', button: 'Start the offer', no: 'Not now',
      question: pools
        ? `Start the offer? Members who finish 4 workouts get MettleUp Plus for life. People with a gym plan or pass, and gym staff, cannot get it until that ends: they have Plus from the gym. Free places now: ${pools.map((x) => `${x.free} on ${phoneName(x.phone)}`).join(', ')}.`
        : `Start the offer? The next members with 4 workouts get MettleUp Plus for life, until ${p.places} places are given.` };
  return pools ? { lines: poolLines(pools), limit: limitWords(pools), ...switchWords } : { lines: [one], limit: null, ...switchWords };
}
const phoneName = (phone) => (phone === 'iphone' ? 'iPhone' : 'Android');
function poolLines(pools) {
  const asleep = pools.reduce((n, x) => n + x.asleep, 0);
  return [
    ...pools.map((x) => `${phoneName(x.phone)}: ${x.inUse} of ${x.places} places in use, ${x.free} free.`),
    ...(asleep === 1 ? ['1 gift is paused, because this member now has a gym plan. The place is free for others.'] : []),
    ...(asleep > 1 ? [`${asleep} gifts are paused, because these members now have a gym plan. Their places are free for others.`] : []),
    `Gifts given in all: ${pools.map((x) => `${phoneName(x.phone)} ${x.given}${Number.isInteger(x.most) ? ` of ${x.most}` : ''}`.replaceAll(' ', '\u00a0')).join(', ')}.`, // one phone type never breaks over two lines
  ];
}
function limitWords(pools) {
  // Never under the places that the page and the terms promise (0231 refuses it too).
  const least = Math.max(1, ...pools.map((x) => Math.max(x.given, x.places)));
  const now = pools[0].most;
  return {
    least, now: Number.isInteger(now) ? now : null, button: 'Change the gift limit', label: 'Most gifts in all, for each phone type',
    hint: `The same number for Android and iPhone. The smallest number is ${least}.`,
    save: 'Save the limit', no: 'Cancel', wrong: `Type a whole number from ${least} to 100,000.`,
    failed: `The limit is not saved. It is still ${now}. Try again.`,
  };
}

/** The lines under the storage bar on System, from /api/system room: none before a check worked. PURE. */
export function roomSystemLines(record) {
  const at = when(record && record.at);
  if (!at) return [];
  const files = Number.isFinite(record.fileMb) && Number.isFinite(record.fileLimitMb);
  return [`Checked every hour. Last good check: ${at}.`, ...(files ? [`Pictures: ${record.fileMb} of ${record.fileLimitMb} MB.`] : [])];
}

/**
 * The red number on the menu: only what needs the owner to DO something (reply, call, check, confirm).
 * New feedback to read is listed on Needs you but not counted (fresh eyes, 8 Nov 2026: 51 messages to read
 * buried the 6 real jobs in "57"). The same for emails of robots and of senders that failed the check. PURE.
 */
export function needsTotal(d, now = Date.now()) {
  if (!d) return 0;
  return [d.callsWaiting, d.mailsWaiting, d.mailFull, d.helpNeedsReply, d.leadsNew, d.gymsNew, d.paymentsWaiting, d.paymentsToCheck, d.feedReports && d.feedReports.open, usageLine(d.usageAlert) ? 1 : 0, backupLine(d.backupAlert) ? 1 : 0,
    [...whatsappLines(d.whatsapp), ...readLogLines(d.readLog)].filter((l) => l.n > 0).length, aiLines(d.ai).length, roomLines(d.room).length, faultLines(d.faults, now).length, pushDownLines(d.pushDown).length, cleanupLines(d.cleanup).length, outageLines(d.outage).length].reduce((a, n) => a + (Number(n) || 0), 0);
}

/** "(3) MettleUp HQ" - the number first in the browser tab, nothing when 0. PURE. */
export function titleWithCount(base, n) {
  const clean = String(base || '').replace(/^\(\d+\+?\)\s*/, '');
  if (!(Number(n) > 0)) return clean;
  return `(${n > 99 ? '99+' : n}) ${clean}`;
}

/** Which counts went UP since the last look (for the sound and the pop-up), never 'mail-quiet'. First look: none. PURE. */
export function needsRose(before, now) {
  if (!before || !now) return [];
  // R-1187: each storage level has its own key, so 60% to 80% rings; 80% down to 60% is no new line.
  const same = (key, k) => k === key || (/^room-(store|files)-60$/.test(key) && k === key.replace('60', '80'));
  const was = (key) => (['usage', 'backup', 'readlog', 'readlog-key', 'whatsapp', 'whatsapp-replies', 'ai', 'room-store-60', 'room-store-80', 'room-files-60', 'room-files-80', 'room-blind', 'room-unreadable', 'faults', 'push-down', 'cleanup', 'outage'].includes(key) ? (needsLines(before).some((l) => same(key, l.key)) ? 1 : 0)
    : key === 'feed-reports' ? Number(before.feedReports?.open) || 0
    : Number(before[{ calls: 'callsWaiting', mails: 'mailsWaiting', 'mail-full': 'mailFull', help: 'helpNeedsReply', leads: 'leadsNew', gyms: 'gymsNew', feedback: 'feedbackNew', payments: 'paymentsWaiting', checks: 'paymentsToCheck' }[key]]) || 0);
  return needsLines(now).filter((l) => l.key !== 'mail-quiet' && l.n > was(l.key));
}

// ------------------------------------------------------------------ Payments to MettleUp (T79, 0060)
/**
 * The new paid-until after a confirmed payment, as the database counts it (0060 _mettleup_extend): from the
 * LATER of today and the current paid-until (India days), 1 or 12 months on (31 Jan + 1 = 28/29 Feb), to the
 * end of that India day. ISO; null for a billing that is not monthly or yearly. PURE.
 */
export function extendPaidUntil(paidUntil, billing, now = Date.now()) {
  if (billing !== 'monthly' && billing !== 'yearly') return null;
  const today = indiaDayOf(new Date(now).toISOString());
  const current = indiaDayOf(paidUntil);
  const base = current && current > today ? current : today;
  const [y, m, d] = base.split('-').map(Number);
  const month = m - 1 + (billing === 'yearly' ? 12 : 1);
  const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return endOfIndiaDay(new Date(Date.UTC(y, month, Math.min(d, last))).toISOString().slice(0, 10));
}

export const PAY_STATUS_CHOICES = [['pending', 'Waiting'], ['confirmed', 'Confirmed'], ['rejected', 'Not confirmed'], ['all', 'All']];
const PAY_METHOD_WORDS = { upi: 'UPI', bank: 'bank transfer' };

/** One payment's facts in words: "Pro, monthly · ₹1,499 by UPI · reference 123456789012 · sent 6 Nov 2026". PURE. */
export function paymentWords(p) {
  const plan = `${PLAN_WORDS[p.plan] || p.plan}, ${BILLING_WORDS[p.billing] || p.billing}`;
  const half = p.halfPrice === true ? ', half price (extra branch)' : '';
  const off = p.pricePaise && p.amountPaise !== p.pricePaise ? ` (the price is ${rupees(p.pricePaise)})` : '';
  return `${plan}${half} · ${rupees(p.amountPaise)} by ${PAY_METHOD_WORDS[p.method] || p.method}${off} · reference ${p.reference} · sent ${dateWords(p.reportedAt)}`;
}

/**
 * A payment below the plan's price, in words (fresh eyes, 6 Nov 2026: one tap must not give a year for half
 * the money unnoticed): "Underpaid: ₹4,990 less than the price of Starter, yearly (₹9,990)." '' otherwise. PURE.
 */
export function underpaidWords(p) {
  if (!Number.isInteger(p.pricePaise) || !Number.isInteger(p.amountPaise) || p.amountPaise >= p.pricePaise) return '';
  return `Underpaid: ${rupees(p.pricePaise - p.amountPaise)} less than the price of ${PLAN_WORDS[p.plan] || p.plan}, ${BILLING_WORDS[p.billing] || p.billing} (${rupees(p.pricePaise)}).`;
}

/** A payment above the price, in words: our terms promise that it is given back (R-1313). '' otherwise. PURE. */
export function overpaidWords(p) {
  if (!Number.isInteger(p.pricePaise) || !Number.isInteger(p.amountPaise) || p.pricePaise <= 0 || p.amountPaise <= p.pricePaise) return '';
  return `Overpaid: ${rupees(p.amountPaise - p.pricePaise)} more than the price of ${PLAN_WORDS[p.plan] || p.plan}, ${BILLING_WORDS[p.billing] || p.billing} (${rupees(p.pricePaise)}). Give it back.`;
}

/** What Confirm will do, in words, before the tap. PURE. */
export function confirmWords(p, now = Date.now()) {
  if (p.gymBilling === 'lifetime') return 'This gym has a lifetime plan: nothing to add.';
  // 0063: during a running free trial the paid time starts when the trial ends (no trial day is lost).
  const trialOn = p.gymTrialEndsAt && Date.parse(p.gymTrialEndsAt) > now;
  const paidLater = p.gymPaidUntil && (!trialOn || Date.parse(p.gymPaidUntil) >= Date.parse(p.gymTrialEndsAt));
  const base = trialOn && !paidLater ? p.gymTrialEndsAt : p.gymPaidUntil;
  const to = p.extendsTo || extendPaidUntil(base, p.billing, now);
  const was = paidLater && Date.parse(p.gymPaidUntil) > now
    ? ` (now paid until ${dateWords(p.gymPaidUntil)})`
    : trialOn ? ` (it starts when the free trial ends on ${dateWords(p.gymTrialEndsAt)})` : '';
  // Fresh eyes (6 Nov 2026): a different plan than the gym has now is said, never silent.
  const change = p.gymPlan && p.gymPlan !== p.plan ? ` This changes the gym from ${PLAN_WORDS[p.gymPlan] || p.gymPlan} to ${PLAN_WORDS[p.plan] || p.plan}.` : '';
  return `Confirm sets ${PLAN_WORDS[p.plan] || p.plan}, ${BILLING_WORDS[p.billing] || p.billing}, paid until ${dateWords(to)}${was}.${change}`;
}

/** One payment's outcome in words, for the Confirmed / Not confirmed lists. PURE. */
export function outcomeWords(p) {
  if (p.status === 'confirmed') return `Confirmed ${dateWords(p.decidedAt)}: paid until ${dateWords(p.paidUntil)}.`;
  if (p.status === 'rejected') return `Not confirmed ${dateWords(p.decidedAt)}. Reason: ${p.rejectReason || ''}`;
  return 'Waiting for you.';
}

// ------------------------------------------------------------------ Online payments to check (0064)
export const CHECK_LIST_CHOICES = [['open', 'To check'], ['done', 'Done'], ['all', 'All']];
const CHECK_REASON_WORDS = {
  AMOUNT_MISMATCH: 'the amount paid is not the price we asked for',
  LIFETIME: 'the gym already has a lifetime plan',
  BAD_DATE: 'the plan would run more than 3 years ahead',
  GONE: 'the gym no longer exists',
  NOT_UPGRADABLE: 'the gym’s plan changed before the payment came',
  BAD_PLAN: 'that plan cannot be bought',
};
const PROVIDER_WORDS = { razorpay: 'Razorpay', cashfree: 'Cashfree' };

/** Why an online payment did not become a plan, in words. PURE. */
export function checkReasonWords(code) {
  return CHECK_REASON_WORDS[code] || 'it could not be added to the plan';
}

/** One payment to check: "₹100 by Razorpay (asked ₹1,499) · payment pay_X · paid 6 Nov 2026". PURE. */
export function checkWords(c) {
  const asked = Number.isInteger(c.askedPaise) && c.askedPaise !== c.paidPaise ? ` (asked ${rupees(c.askedPaise)})` : '';
  const paid = Number.isInteger(c.paidPaise) ? rupees(c.paidPaise) : 'An amount';
  const cur = c.paidCurrency && c.paidCurrency !== 'INR' ? ` ${c.paidCurrency}` : '';
  return `${paid}${cur} by ${PROVIDER_WORDS[c.provider] || c.provider}${asked} · payment ${c.paymentId || 'unknown'} · paid ${dateWords(c.paidAt) || 'unknown'}`;
}

/** What was done about it, for the Done list. PURE. */
export function checkDoneWords(c) {
  if (!c.checkedAt) return 'Not checked yet.';
  const how = c.checkedHow === 'refunded' ? 'Refunded' : 'Added to the plan by hand';
  return `${how} ${dateWords(c.checkedAt)} by ${c.checkedBy || 'HQ'}. Note: ${c.checkedNote || ''}`;
}

/**
 * R-563 (owner, 15 Nov 2026): the "Web page" card on a gym's page. `webPage` is hq_web_page's answer (0090) or null
 * before 0090; `pagesLive` is the panel's GYM_PAGES (true / false / null when it could not be asked). Plain sentences:
 * { global, state, page, button } (global and page may be null). PURE.
 */
export function webPageWords(webPage, pagesLive, gymName = 'this gym') {
  const global =
    pagesLive === true
      ? null
      : pagesLive === false
        ? 'Gym web pages are switched off for every gym until you approve the page words.'
        : 'Could not check whether gym web pages are switched on for every gym. Try again in a minute.';
  if (!webPage) return { global, state: ERRORS.PAGE_NOT_READY, page: null, button: null };
  const on = webPage.pageOn !== false;
  const state = on
    ? `On. ${gymName} can make its free web page, and it is a step in Set up your gym.`
    : `Off. ${gymName}’s web page does not open, and the owner does not see “Your web page”. The join link still works.`;
  const page = webPage.slug
    ? webPage.published
      ? `${webPage.hiddenByHq ? 'Taken down by MettleUp' : 'Published'} at join.mettleup.fit/${webPage.slug}.`
      : `Not published yet (its address will be join.mettleup.fit/${webPage.slug}).`
    : 'The owner has not made the page yet.';
  return { global, state, page, button: on ? 'Switch the web page off' : 'Switch the web page on' };
}

/**
 * R-945 (D-20, 9 Dec 2026): the System page's feedback and lead totals, worded with what they count. The nightly
 * clean-up deletes feedback after 12 months and leads after 12 months unless won (web.js nightlyWeb), so a total that
 * drops overnight now carries its reason. -> { feedback: [value, note], leads: [value, note] } PURE.
 */
export function webTotalWords(web) {
  const f = (web && web.feedback) || {};
  const l = (web && web.leads) || {};
  return {
    feedback: [`${Number(f.new) || 0} new`, `${Number(f.all) || 0} in the last 12 months`],
    leads: [`${Number(l.new) || 0} new`, `${Number(l.all) || 0} in all (won leads stay; others are deleted after 12 months)`],
  };
}

/** R-1248: where a demo request came from, after the line of its day; '' when the gym found the page by itself. PURE. */
export function leadFrom(source) {
  const words = { 'member-referral': ' · from a member’s shared link', 'paper-en': ' · from the English pamphlet', 'paper-hi': ' · from the Hinglish pamphlet' };
  return Object.hasOwn(words, source) ? words[source] : '';
}
