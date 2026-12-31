// R-861 (B-08 + A-21 + A-03, owner 11 Dec 2026 night: "fixing the AI requests concern whether the personal data can go into
// AI request ... ensure that it will be used only for the intended purpose"). Design: docs/designs/R-861.md, section
// "12 Dec night slice"; review docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md.
//   P1  the shared filter (packages/theme/src/aiPrivacy.ts): phones, emails, Aadhaar, PAN, card numbers hidden; amounts,
//       dates, times and already-masked digits kept; put back; the fixed instructions untouched (prompt cache).
//   P2  THE BUILD CHECK: every source file that calls an AI company passes each request through guardAiRequest, or is on
//       the allow-list below with its reason. The member coach may stay on that list only while it is switched off (A-33).
//   P3  seeded made-up data through each server route with a fake network: no planted value in any outgoing body, and
//       the person gets their own number back.
//   P4  the import never sends a guardian's name, a remark or a health note (Q2 A, server side).
//   P5  per-caller limits: one trial gym cannot use up every trial gym's assistant (A-03); every card field is capped.
// All values below are made up (the repo is public).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { guardAiRequest, hideForAi, personalDetailsIn, putBack } from '../../packages/theme/src/aiPrivacy.ts';
import { checkRequest, privateCells, runChain } from './aiMatch.js';
import { MAX_FIELD, TRIAL_CAP_USD, TRIAL_GYM_SHARE, capFields, deleteOldOwnerRows, handleAssist, readActions, trialOwnerRow, trialRow } from './assist.js';
import { answerFor } from './help.js';
import { clearEnglishMemo, rewrite } from '../hq/english.js';
import { sqliteD1 } from './sqliteD1.mjs';

const PHONE = '9876501234';
const PHONE_SPACED = '+91 98765 01234';
const PHONE_HINDI = '९८७६५०१२३४';
const EMAIL = 'riya.test@example.com';
const AADHAAR = '2345 6789 0123';
const PAN = 'ABCPE1234F';
const CARD = '4111 1111 1111 1111';
const PLANTED = [PHONE, PHONE_SPACED, PHONE_HINDI, EMAIL, AADHAAR, PAN, CARD];
const SEEDED = `Call me on ${PHONE} or ${PHONE_SPACED} (${PHONE_HINDI}), mail ${EMAIL}, Aadhaar ${AADHAAR}, PAN ${PAN}, card ${CARD}.`;
const NONE_LEFT = (body, label) => {
  const s = typeof body === 'string' ? body : JSON.stringify(body);
  for (const v of PLANTED) assert.ok(!s.includes(v), `${label}: "${v}" reached the AI request`);
};

// ------------------------------------------------------------------ P1 the filter

test('P1: every kind of personal number and email is hidden, and comes back', () => {
  const h = hideForAi(SEEDED);
  NONE_LEFT(h.text, 'hideForAi');
  assert.match(h.text, /\[PHONE_1\].*\[PHONE_2\].*\[PHONE_3\].*\[EMAIL_1\].*\[ID_\d\].*\[ID_\d\].*\[ID_\d\]/);
  assert.equal(putBack(h.text, h.map), SEEDED);
  assert.deepEqual(personalDetailsIn(SEEDED).sort(), [...PLANTED].sort());
});

test('P1: amounts, dates, date ranges, times and masked digits stay as written', () => {
  for (const s of [
    '4500 cash, 2026-11-12, 1500 2000 3000',
    'fees 500 1000 1500 2000',
    'from 15-08-2026 15-11-2026 and 01/09/2026',
    'Rs 12,000 or ₹1,500/-, Morning 6-8, 7:30 pm',
    'mobile 98XXXXXX45, ID 23XXXXXXXX23',
    'Gold 3 months 4500, PT 12 sessions',
  ]) {
    assert.equal(hideForAi(s).text, s, s);
  }
});

test('P1 (R-861 G5 A1): a mobile, an Aadhaar or a card next to a short number or a date is still hidden', () => {
  for (const [s, gone] of [
    [`Add Riya ${PHONE} 3 months`, PHONE],
    [`Riya ${PHONE} 500 cash`, PHONE],
    [`joined 15-08-2026 ${PHONE}`, PHONE],
    [`${PHONE_SPACED} 2 PT`, PHONE_SPACED],
    ['call 98765 01234 12 sessions', '98765 01234'],
    [`Aadhaar ${AADHAAR} 3 months`, AADHAAR],
    [`card ${CARD} 12 months`, CARD],
  ]) {
    const h = hideForAi(s);
    assert.ok(!h.text.includes(gone), `${s} -> ${h.text}`);
    assert.equal(putBack(h.text, h.map), s);
  }
  // The amounts and dates around it stay as written.
  assert.equal(hideForAi(`Add Riya ${PHONE} 3 months`).text, 'Add Riya [PHONE_1] 3 months');
  assert.equal(hideForAi(`joined 15-08-2026 ${PHONE}`).text, 'joined 15-08-2026 [PHONE_1]');
  for (const s of ['fees 700 1000 1500 2000', 'from 6-08-2026 9-11-2026', 'plans 1500 2000 3000 12 months']) {
    assert.equal(hideForAi(s).text, s, s);
  }
});

test('P1 (R-1255): ID numbers and mobiles with long dashes, wide gaps, slashes or commas are hidden, and come back', () => {
  for (const gone of [
    'ABCPE 1234 F', 'ABCPE 1200 F', 'ABCPE-1234-F', 'ABCPE–1234–F', 'ABCPE / 1234 / F', 'ABCPE१२३४F',
    '2345–6789–0124', '2345 — 6789 — 0124', '2345 - 6789 - 0124', '2345  6789  0124', '2345/6789/0124', '2345,6789,0124',
    '2345_6789_0124', '2345\t6789\t0124', '२३४५–६७८९–०१२४', '2345\u200b6789\u200b0124', '2345–6789 0124', '2345 6789–0124',
    '4111–1111–1111–1111', '4111 - 1111 - 1111 - 1111', '4111–1111–1111–1112',
    '98765–43210', '98765 - 43210', '98765 — 43210', '98765  43210', '98765\t43210', '98765/43210', '098765–43210',
    '+91 98765–43210', '987–654–3210', '९८७६५–४३२१०',
  ]) {
    for (const s of [`Note: ${gone}`, `${gone}, 3 months`, `Riya (${gone}) paid 4500`]) {
      const h = hideForAi(s);
      assert.ok(!h.text.includes(gone), `${s} -> ${h.text}`);
      assert.equal(Object.keys(h.map).length, 1, `${s} -> ${h.text}`);
      assert.equal(/[0-9]{3}/.test(h.text.replace('4500', '')), false, `${s} -> ${h.text}`);
      assert.equal(putBack(h.text, h.map), s);
    }
  }
});

test('P1 (R-1255): two numbers side by side are both hidden, each one whole', () => {
  for (const [a, b] of [['98765 63210', '98111 72233'], ['2345–6789–0124', '2345-6789-0124'], ['98765–63210', '98111–72233'], ['2345 6789 0124', '98765 63210']]) {
    for (const between of ['\n', '\n\n', '\r\n\r\n', '  ', ' - ', ' – ', ', ', ' / ', '\t']) {
      const s = `${a}${between}${b}`;
      const h = hideForAi(s);
      assert.match(h.text, /^\[(?:PHONE|ID)_1\]\s*[-–,/]?\s*\[(?:PHONE|ID)_[12]\]$/, `${JSON.stringify(s)} -> ${h.text}`);
      assert.equal(putBack(h.text, h.map), s);
    }
  }
});

test('P1 (R-1255): a year or a fee beside such a number does not save it', () => {
  assert.equal(hideForAi('2345–6789–0124 2026').text, '[ID_1] 2026');
  assert.equal(hideForAi('2345–6789–0124 4500 paid').text, '[ID_1] 4500 paid');
  assert.equal(hideForAi('98765–43210 500 cash').text, '[PHONE_1] 500 cash');
  assert.equal(hideForAi('98765–43210-3 months').text, '[PHONE_1]-3 months');
  assert.equal(hideForAi('98765 63210 - 75250 paid').text, '[PHONE_1] - 75250 paid');
  assert.equal(hideForAi('987 654 3210, 4999, 2499').text, '[PHONE_1], 4999, 2499');
});

test('P1 (R-1255): fees, years, prices and names that look like it stay as written', () => {
  for (const s of [
    'BATCH 2024 B', 'DEEPA/1500/M', 'DEEPA 1250 F', 'Deepa 1250 F', 'DEEPA 1499 a month', 'STEPS 8000 A DAY', 'steps 7550 a day',
    'HAPPY 1500 a month', 'Happy 1999 a year', 'KEEPS 7550 A DAY',
    'fees 2500 - 3000 - 3500', '2500, 3000, 3500', '4500,1500,3000', 'receipt 2025/2026/0124', '2024–2025–2026', '2021–2022–2023–2024',
    '2499, 4999, 8999', '2499/4999/8999', '2999/5499/7999', '2499\n4999\n8999', 'member ids 3012, 3013, 3014',
    'income 65000 – 75000', '65000 - 75000', '65230\n\n72450', 'from 15–08–2026 to 15–11–2026', '6–8 pm, 10–12 reps', '1500–2500',
    '₹10,000–15,000',
  ]) {
    assert.equal(hideForAi(s).text, s, s);
  }
});

test('P1 (R-1255): a very long text without a space, or a long list of numbers, takes no long time', () => {
  const t0 = performance.now();
  hideForAi('a'.repeat(60000));
  hideForAi('1 - '.repeat(15000));
  hideForAi(Array.from({ length: 5000 }, (_, i) => 100 + (i % 900)).join(' '));
  hideForAi('ABCPE  '.repeat(8000));
  hideForAi('1 1 '.repeat(5000));
  hideForAi('15-08-2026 '.repeat(3000));
  hideForAi(Array.from({ length: 5000 }, (_, i) => String(9000000001 + i)).join('\n'));
  assert.ok(performance.now() - t0 < 2000, `${Math.round(performance.now() - t0)} ms`);
});

test('P1: numbering goes on after the browser, the same number gets one placeholder, an unknown one stays', () => {
  const h = hideForAi(`[PHONE_1] aur ${PHONE}, phir ${PHONE}`, { '[PHONE_1]': '9000000001' });
  assert.equal(h.text, '[PHONE_1] aur [PHONE_2], phir [PHONE_2]');
  assert.equal(putBack('x [PHONE_2] [PHONE_9]', h.map), `x ${PHONE} [PHONE_9]`);
});

test('P1: the guard hides only the turns; the fixed instructions keep the same bytes (prompt cache)', () => {
  const system = [{ type: 'text', text: 'Rules. Write to contact@mettleup.fit', cache_control: { type: 'ephemeral' } }];
  const a = guardAiRequest({ system, tools: [{ name: 'x', description: 'y' }], messages: [{ role: 'user', content: SEEDED }] });
  const b = guardAiRequest({ system, tools: [{ name: 'x', description: 'y' }], messages: [{ role: 'user', content: 'nothing private' }] });
  assert.deepEqual(a.payload.system, system);
  assert.deepEqual(b.payload.system, system);
  NONE_LEFT(a.payload.messages, 'guard messages');
  assert.equal(a.payload.messages[0].role, 'user');
  // Gemini's shape too; and a body with no turns is refused, never passed through.
  const g = guardAiRequest({ systemInstruction: { parts: [{ text: 'Rules' }] }, contents: [{ role: 'user', parts: [{ text: SEEDED }] }] });
  NONE_LEFT(g.payload.contents, 'guard contents');
  assert.throws(() => guardAiRequest({ prompt: SEEDED }), /no messages or contents/);
});

// ------------------------------------------------------------------ P2 the build check

/** Files that call an AI company but are allowed to skip the filter, and why. */
const ALLOWED = {
  'deploy/panel/voice.js': 'audio only: a recording cannot be filtered (the notice names Groq)',
  // A-33: the member coach sends the member's own data with the member's OWN key. It is switched off for members;
  // these lines hold only while FEATURES.coach is false (checked below). Switching it on needs the filter first.
  'apps/mobile/src/ai/providers/anthropic.ts': 'coach (off)',
  'apps/mobile/src/ai/providers/openai.ts': 'coach (off)',
  'apps/mobile/src/ai/providers/groq.ts': 'coach (off)',
  'apps/mobile/src/tracker/services/coachNote.ts': 'coach (off)',
};
/** A real call to an AI company (not a prompt builder). */
const CALL = /messages\.create\(|messages\.stream\(|:generateContent|chat\/completions|audio\/transcriptions|api\.anthropic\.com|api\.openai\.com|api\.groq\.com|api\.sarvam\.ai|openrouter\.ai|\bai\.run\(|chatGroq\(|chatAnthropic\(|chatOpenAi\(/g;
/** The calls that carry a request body the filter must see. */
const BODY_CALL = /messages\.create\(|messages\.stream\(|:generateContent/g;

test('P2: every AI call passes the shared privacy filter (a new call without it fails the build)', () => {
  const root = new URL('../../', import.meta.url);
  const files = execFileSync('git', ['ls-files', 'apps', 'deploy', 'supabase', 'packages', 'tools', 'scripts'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((f) => /\.(ts|tsx|js|mjs|cjs)$/.test(f) && !/(^|\/)(test|tests|__tests__|__mocks__|e2e)\/|\.test\.|\.spec\.|node_modules|\/dist\//.test(f));
  const callers = files.filter((f) => new RegExp(CALL.source).test(readFileSync(new URL(f, root), 'utf8')));
  for (const f of Object.keys(ALLOWED)) assert.ok(callers.includes(f), `${f} is on ALLOWED but no longer calls an AI: take it off the list`);
  assert.ok(callers.length >= 8, `the scan found only ${callers.length} AI callers: is it looking in the right place?`);
  const guarded = [];
  for (const f of callers) {
    if (Object.hasOwn(ALLOWED, f)) continue;
    const src = readFileSync(new URL(f, root), 'utf8');
    const calls = (src.match(BODY_CALL) || []).length;
    const guards = (src.match(/guardAiRequest\(/g) || []).length;
    assert.match(src, /aiPrivacy/, `${f} calls an AI but does not use the shared privacy filter (packages/theme/src/aiPrivacy.ts guardAiRequest). Pass every request body through it, or add the file to ALLOWED in deploy/panel/aiPrivacy.test.mjs with a reason.`);
    assert.ok(guards >= calls, `${f}: ${calls} AI calls but only ${guards} guardAiRequest( — every call's body must pass the filter`);
    guarded.push(f);
  }
  for (const f of ['deploy/panel/assist.js', 'deploy/panel/help.js', 'deploy/panel/pageChat.js', 'deploy/panel/aiMatch.js', 'deploy/hq/english.js']) {
    assert.ok(guarded.includes(f), `${f} should be found by the scan and guarded`);
  }
});

test('P2 / A-33: the member coach stays on the allow-list only while it is switched off', () => {
  const src = readFileSync(new URL('../../apps/mobile/src/lib/features.ts', import.meta.url), 'utf8');
  assert.match(
    src,
    /export const FEATURES = \{ coach: false,/,
    'FEATURES.coach was switched on: first route the coach through the privacy filter, add its notice line, a report button and the delete confirm (A-33, R-809), then remove its lines from ALLOWED here',
  );
});

// ------------------------------------------------------------------ P3 seeded data through each route

const NOW = new Date('2026-11-12T06:00:00Z');
const OWNER = 'owner-key-1234567890abcd';

/** A fake network: the gym server says OWNER is an owner of `gym`, `paid` or not; Claude answers with `claude`. */
function net({ paid = true, gym = 'gym-a', phone, claude } = {}) {
  const sent = [];
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/rest/v1/rpc/staff_me')) return Response.json({ gymId: gym, person: { role: 'owner', ...(phone ? { staffId: `s-${gym}`, phone } : {}) }, hasPeople: true });
    if (u.includes('/rest/v1/rpc/owner_ai_status')) return Response.json({ ok: true, paid, trial: !paid });
    if (u.startsWith('https://api.anthropic.com')) {
      sent.push(init.body);
      return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: claude, stop_reason: claude?.[0]?.type === 'tool_use' ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: 10 } });
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      sent.push(init.body);
      return Response.json({ candidates: [{ content: { parts: [{ text: '{"columns": []}' }] }, finishReason: 'STOP' }] });
    }
    throw new Error(`unexpected fetch ${u}`);
  };
  return { sent, fetchImpl };
}
const assistAsk = (text) =>
  new Request('https://app.mettleup.fit/api/assist', {
    method: 'POST',
    headers: { 'X-Forge-Key': OWNER },
    body: JSON.stringify({ text, spoken: false, lang: 'en', ctx: { gym: 'Iron Gym', today: '2026-11-12', plans: [], batches: [], trainers: [], messageLang: 'en' } }),
  });

test('P3: the AI Assistant: no planted value leaves, the card gets them back', async () => {
  const card = { type: 'tool_use', id: 't1', name: 'add_enquiry', input: { name: 'Riya', phone: '[PHONE_1]', note: 'Aadhaar [ID_2]' } };
  const n = net({ claude: [card] });
  const res = await handleAssist(assistAsk(SEEDED), { WEB: sqliteD1(), CLAUDE_ASSIST_KEY: 'sk-ant-test-1234567890' }, { now: NOW, fetchImpl: n.fetchImpl });
  assert.equal(n.sent.length, 1);
  NONE_LEFT(n.sent[0], 'assist');
  assert.equal(res.status, 200);
  const j = JSON.stringify(await res.json());
  assert.ok(!j.includes('[PHONE_1]') && j.includes(PHONE), 'the card should carry the real number back, not a placeholder');
});

test('P3: Help: no planted value leaves; the answer shows the person their own number', async () => {
  const n = net({ claude: [{ type: 'text', text: JSON.stringify({ answer: 'We will call you on [PHONE_1].', covered: true }) }] });
  const reply = await answerFor({ CLAUDE_HELP_KEY: 'sk-ant-help-1234567890', WEB: sqliteD1() }, { source: 'member', text: SEEDED, screen: 'Settings', app: '0.83.0' }, NOW, { fetchImpl: n.fetchImpl });
  assert.equal(n.sent.length, 1);
  NONE_LEFT(n.sent[0], 'help');
  assert.equal(reply?.text, `We will call you on ${PHONE}.`);
});

test('P3: HQ English helper: the question quoted to Google holds no planted value; the reply gets them back', async () => {
  clearEnglishMemo();
  const sent = [];
  const fetchImpl = async (url, init = {}) => {
    const body = String(init.body ?? '');
    sent.push(body);
    const text = body.includes('single word OK') ? 'OK' : 'Hi, we will call you on [PHONE_1].';
    return Response.json({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } });
  };
  const r = await rewrite({ HQ_GEMINI_KEY: 'gemini-test-key-123' }, { source: 'member', question: SEEDED, aiAnswer: '', earlierReply: '', draft: `We will call ${PHONE}` }, { fetchImpl, now: NOW, log: () => {} });
  assert.ok(sent.length >= 2);
  for (const b of sent) NONE_LEFT(b, 'english');
  assert.equal(r.text, `Hi, we will call you on ${PHONE}.`);
});

test('P3: member import: no planted value leaves for Gemini', async () => {
  const columns = checkRequest({ columns: [{ header: 'Notes', examples: [SEEDED] }, { header: 'Mobile', examples: [PHONE, PHONE_SPACED] }] }).value.columns;
  const n = net();
  await runChain({ GEMINI_API_KEY: 'gemini-test-key-123' }, columns, { fetchImpl: n.fetchImpl, timeoutMs: 5000, log: () => {}, pauseMs: 0 });
  assert.ok(n.sent.length >= 1);
  for (const b of n.sent) NONE_LEFT(b, 'import');
});

// ------------------------------------------------------------------ P4 the import's example cells

test('P4: a guardian, a remark, a health note or a full name in a "keep" column never goes out; plans, money, dates do', () => {
  const body = {
    columns: [
      { header: 'Father / Guardian name and contact no', examples: ['Ramesh Gupta 9829050001', 'Sita Devi'] },
      { header: 'Emergency contact (name & no)', examples: ['Mohan', '9829050002'] },
      { header: 'Remarks', examples: ['BP patient since 2020', 'knee surgery, no squats', 'ok'] },
      { header: 'Trainer', examples: ['Vikram Singh', 'Ravi'] },
      { header: 'Plan', examples: ['Gold Monthly', 'Annual + PT', 'Quarterly'] },
      { header: 'Fees', examples: ['1500', 'Rs. 12,000'] },
      { header: 'Joining Date', examples: ['15-08-2026', '01/09/2026'] },
      { header: 'Gender', examples: ['M', 'Female'] },
      { header: 'Batch', examples: ['Morning 6-8', 'Ladies Batch'] },
      { header: 'Mode', examples: ['UPI', 'Cash'] },
    ],
  };
  const cols = checkRequest(body).value.columns;
  const sent = JSON.stringify(cols);
  for (const who of ['Ramesh', 'Sita', 'Mohan', 'BP patient', 'knee', 'Vikram Singh']) assert.ok(!sent.includes(who), `"${who}" would reach the AI`);
  assert.deepEqual(cols[0].examples, ['[name]', '[name]']);
  assert.deepEqual(cols[2].examples, ['[text]', '[text]', '[text]']);
  assert.deepEqual(cols[4].examples, ['Gold Monthly', 'Annual + PT', 'Quarterly']);
  assert.deepEqual(cols[5].examples, ['1500', 'Rs. 12,000']);
  assert.deepEqual(cols[6].examples, ['15-08-2026', '01/09/2026']);
  assert.deepEqual(cols[7].examples, ['M', 'Female']);
  assert.deepEqual(cols[8].examples, ['Morning 6-8', 'Ladies Batch']);
  assert.deepEqual(cols[9].examples, ['UPI', 'Cash']);
  // Headings still go (matching needs them).
  assert.deepEqual(cols.map((c) => c.header).slice(2, 5), ['Remarks', 'Trainer', 'Plan']);
  // R-861 G5 A2: one-word health notes under a notes heading, and short notes beside longer ones.
  assert.deepEqual(privateCells('Medical', ['Diabetic', 'BP 140/90', 'Asthma', '']).examples, ['[text]', '[text]', '[text]', '']);
  assert.deepEqual(privateCells('Remarks', ['Pregnant', '15-08-2026', '1500']).examples, ['[text]', '15-08-2026', '1500']);
  assert.deepEqual(privateCells('Column 7', ['knee surgery, no squats', 'Thyroid', 'BP patient']).examples, ['[text]', '[text]', '[text]']);
  // A plan column with one odd cell keeps its plan names (matching needs them).
  assert.deepEqual(privateCells('Plan', ['Gold Monthly', 'Quarterly', 'Annual + PT', 'Diwali offer special']).examples.slice(0, 3), ['Gold Monthly', 'Quarterly', 'Annual + PT']);
  // Hindi remarks too.
  assert.deepEqual(privateCells('टिप्पणी', ['बीपी की दवा लेते हैं']).examples, ['[text]']);
});

test('P4b: a trainer\'s or staff member\'s name, even a first name alone, goes as [name] like a member\'s; "Yes", "PT" and dates stay', () => {
  // The home page promise "AI never sees names" (R-861 G5 review B4, main chat decision 12 Dec 2026).
  const body = {
    columns: [
      { header: 'Trainer', examples: ['Ravi', 'Vikram Singh', 'Rohit sir', ''] },
      { header: 'Coach', examples: ['Sunil'] },
      { header: 'PT Trainer', examples: ['Yes', 'No', 'Neha'] },
      { header: 'ट्रेनर', examples: ['राहुल'] },
      { header: 'Instructor', examples: ['Pooja', '15-08-2026'] },
      { header: 'Staff', examples: ['Amit'] },
    ],
  };
  const cols = checkRequest(body).value.columns;
  const sent = JSON.stringify(cols);
  for (const who of ['Ravi', 'Vikram', 'Rohit', 'Sunil', 'Neha', 'राहुल', 'Pooja', 'Amit']) assert.ok(!sent.includes(who), `trainer name "${who}" would reach the AI`);
  assert.deepEqual(cols[0].examples, ['[name]', '[name]', '[name]', '']);
  assert.deepEqual(cols[1].examples, ['[name]']);
  assert.deepEqual(cols[2].examples, ['Yes', 'No', '[name]']);
  assert.deepEqual(cols[3].examples, ['[name]']);
  assert.deepEqual(cols[4].examples, ['[name]', '15-08-2026']);
  assert.deepEqual(cols[5].examples, ['[name]']);
  // Headings still go (matching needs them).
  assert.deepEqual(cols.map((c) => c.header), ['Trainer', 'Coach', 'PT Trainer', 'ट्रेनर', 'Instructor', 'Staff']);
});

test('P4c: a file with no header row: the first member\'s note sent as a "header" goes as [text]; real headings stay', () => {
  const body = {
    columns: [
      { header: 'knee surgery, no squats', examples: ['Thyroid', 'BP patient since 2020'] },
      { header: 'Gold Monthly', examples: ['Quarterly', 'Annual + PT'] },
      { header: 'Mobile', examples: ['9829050001'] },
      { header: 'Remarks', examples: ['ok'] },
      { header: 'Age', examples: ['24', '31'] },
    ],
  };
  const cols = checkRequest(body).value.columns;
  const sent = JSON.stringify(cols);
  for (const what of ['knee', 'squats', 'Thyroid', 'BP patient']) assert.ok(!sent.includes(what), `"${what}" would reach the AI`);
  assert.deepEqual(cols.map((c) => c.header), ['[text]', 'Gold Monthly', 'Mobile', 'Remarks', 'Age']);
});

// ------------------------------------------------------------------ P5 per-caller limits and purpose

test(`P5 (A-03): one trial gym may use only ${TRIAL_GYM_SHARE * 100}% of the trial pot a month; other gyms and HQ's own allowance are not held`, async () => {
  const shareUsd = TRIAL_CAP_USD * TRIAL_GYM_SHARE;
  // Haiku 5.5 is $0.10 in per million tokens: this many input tokens this month is just over the share.
  const overTokens = Math.ceil((shareUsd / 0.1) * 1e6) + 1000;
  const card = [{ type: 'tool_use', id: 't1', name: 'how_to', input: { question: 'How do I add a member?' } }];
  const e = { WEB: sqliteD1(), CLAUDE_ASSIST_KEY: 'sk-ant-test-1234567890' };
  e.WEB.sqlite.prepare("INSERT INTO ai_usage (day, gym_id, kind, calls, tokens_in) VALUES ('2026-11-03', 'gym-a', 'assist', 3, ?)").run(overTokens);
  // Last month's spend and another gym's spend do not count.
  e.WEB.sqlite.prepare("INSERT INTO ai_usage (day, gym_id, kind, calls, tokens_in) VALUES ('2026-10-30', 'gym-b', 'assist', 3, ?)").run(overTokens);
  const over = await handleAssist(assistAsk('How do I add a member?'), e, { now: NOW, fetchImpl: net({ paid: false, claude: card }).fetchImpl });
  assert.equal(over.status, 503);
  assert.equal((await over.json()).reason, 'cap');
  const other = net({ paid: false, gym: 'gym-b', claude: card });
  assert.equal((await handleAssist(assistAsk('How do I add a member?'), e, { now: NOW, fetchImpl: other.fetchImpl })).status, 200);
  // A paying gym is never held to it (R-475).
  assert.equal((await handleAssist(assistAsk('How do I add a member?'), e, { now: NOW, fetchImpl: net({ paid: true, claude: card }).fetchImpl })).status, 200);
  // HQ gave gym-a its own allowance: the share no longer applies.
  e.WEB.sqlite.prepare("INSERT INTO assist_limits (gym_id, per_day, voice_minutes, set_at) VALUES ('gym-a', 30, 10, 'x')").run();
  assert.equal((await handleAssist(assistAsk('How do I add a member?'), e, { now: NOW, fetchImpl: net({ paid: false, claude: card }).fetchImpl })).status, 200);
});

test("P5 (R-1327): all trial gyms of one owner number share one part of the pot; another owner, a paying gym and HQ's own allowance are not held", async () => {
  const over = Math.ceil(((TRIAL_CAP_USD * TRIAL_GYM_SHARE) / 0.1) * 1e6) + 1000; // input tokens just over the share
  const card = [{ type: 'tool_use', id: 't1', name: 'how_to', input: { question: 'How do I add a member?' } }];
  const e = { WEB: sqliteD1(), CLAUDE_ASSIST_KEY: 'sk-ant-test-1234567890', PHONE_CODE_SECRET: 'a-secret-only-for-this-test' };
  const mine = '919800000001';
  const go = (o) => handleAssist(assistAsk('How do I add a member?'), e, { now: NOW, fetchImpl: net({ paid: false, claude: card, ...o }).fetchImpl });
  const rows = () => e.WEB.sqlite.prepare("SELECT month, calls, tokens_in FROM assist_usage WHERE month LIKE '%owner%'").all();
  // Two gyms of one owner: both calls are added up in one row. The number itself is nowhere in the table.
  assert.equal((await go({ gym: 'gym-1', phone: mine })).status, 200);
  assert.equal((await go({ gym: 'gym-2', phone: `+${mine}` })).status, 200);
  assert.equal(rows().length, 1);
  assert.equal(rows()[0].calls, 2);
  assert.equal(rows()[0].tokens_in, 200);
  assert.equal(rows()[0].month, await trialOwnerRow(e, mine, '2026-11'));
  assert.ok(rows()[0].month.startsWith(`${trialRow('2026-11')}-owner:`));
  assert.equal(JSON.stringify(e.WEB.sqlite.prepare('SELECT * FROM assist_usage').all()).includes(mine.slice(2)), false);
  // The owner's gyms together used the share: a third gym that asked nothing yet is held too.
  e.WEB.sqlite.prepare("UPDATE assist_usage SET tokens_in = ? WHERE month LIKE '%owner%'").run(over);
  const third = net({ paid: false, claude: card, gym: 'gym-3', phone: mine });
  const held = await handleAssist(assistAsk('How do I add a member?'), e, { now: NOW, fetchImpl: third.fetchImpl });
  assert.equal(third.sent.length, 0); // the AI is not asked
  assert.equal(held.status, 503);
  assert.equal((await held.json()).reason, 'cap');
  // Not held: another owner, an old owner key with no number, a paying gym of the same owner, a gym with HQ's own allowance.
  assert.equal((await go({ gym: 'gym-4', phone: '919800000002' })).status, 200);
  assert.equal((await go({ gym: 'gym-5' })).status, 200);
  assert.equal(rows().length, 2); // only the other owner's row is new
  assert.equal((await go({ gym: 'gym-6', phone: mine, paid: true })).status, 200);
  e.WEB.sqlite.prepare("INSERT INTO assist_limits (gym_id, per_day, voice_minutes, set_at) VALUES ('gym-3', 30, 10, 'x')").run();
  assert.equal((await go({ gym: 'gym-3', phone: mine })).status, 200);
  assert.equal(rows().find((r) => r.calls === 2).tokens_in, over); // neither of the two was added to the owner's share
  // Next month: free again under another coded number. The nightly clean-up takes only the owners' rows of the old month.
  const next = await handleAssist(assistAsk('How do I add a member?'), e, { now: new Date('2026-12-01T06:00:00Z'), fetchImpl: net({ paid: false, claude: card, gym: 'gym-1', phone: mine }).fetchImpl });
  assert.equal(next.status, 200);
  assert.equal(await deleteOldOwnerRows(e.WEB, NOW), 0); // within the month nothing goes
  await deleteOldOwnerRows(e.WEB, new Date('2026-12-01T06:00:00Z'));
  assert.deepEqual(rows().map((r) => r.month), [await trialOwnerRow(e, mine, '2026-12')]);
  assert.equal(e.WEB.sqlite.prepare("SELECT COUNT(*) AS n FROM assist_usage WHERE month = '2026-11:trial'").get().n, 1);
});

test('P5 (F10): every text field of every card is capped on the server, whatever the tool', () => {
  const long = 'x'.repeat(5000);
  const { actions } = readActions([{ type: 'tool_use', id: 't', name: 'how_to', input: { question: long } }], {});
  assert.equal(actions[0].input.question.length, MAX_FIELD);
  assert.deepEqual(capFields({ a: [long], b: 3, c: { d: 'ok' } }), { a: ['x'.repeat(MAX_FIELD)], b: 3, c: { d: 'ok' } });
});
