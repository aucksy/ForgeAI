// HQ's English helper (owner, 12 Nov 2026): the owner types a rough reply to a help question, Gemini
// rewrites it clear, warm and short, and the text comes back into the reply box. Nothing is sent to the
// person here: the owner still taps "Send reply" (api.js POST /api/feedback/reply).
//
// Key: Worker secret HQ_GEMINI_KEY (its own key, the owner's own Google project; never logged, echoed or
// sent to the browser). Model: var GEMINI_MODEL, else DEFAULT_MODEL; Google retires models without
// warning, so a 404 moves on to the next model in BACKUP_MODELS and is logged.
// Privacy: member text goes to Google only from a BILLED project (paid tier: Google does not train on it).
// Before the first rewrite of the day a tiny probe with no member text asks a Pro model, which the free
// tier does not serve (it answers 429 RESOURCE_EXHAUSTED with a "FreeTier" quota): 200 = billed. The answer
// is kept in KV (binding BACKUP, key english/tier) for a day; a "free tier" answer only 15 minutes, so
// turning billing on works again soon after. Any 429 naming the free tier on a real call also refuses.
// Use per month (calls, tokens, rough rupees) is kept in the same KV (english/month/YYYY-MM).
// The instructions to Gemini live in englishPrompt.js (easy to edit). Tests: english.test.mjs.

import { cleanUntrusted, fence, ownWords, stripMarkers } from '../../packages/theme/src/untrustedText.ts';
// R-861: the one shared privacy filter: a person's numbers and emails in the question never reach Google.
import { guardAiRequest, putBack } from '../../packages/theme/src/aiPrivacy.ts';
import { HELP_ARTICLES } from '../panel/helpArticles.js';
import { codeIn } from '../panel/voice.js';
import { ENGLISH_SYSTEM } from './englishPrompt.js';

/**
 * Owner, 12 Nov 2026: Pro with the whole help library cost about Rs 2 a rewrite. Now a small model with a
 * short name list (measured on made-up questions with the owner's key: see the commit message).
 * Picked from the models the key lists; var GEMINI_MODEL overrides it.
 */
export const DEFAULT_MODEL = 'gemini-3.1-flash-lite';
/** After the default: Google's moving Flash names (they outlive a retired model), then Pro as the last resort. */
export const BACKUP_MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-pro-latest'];
/** The lowest thinking first; a model that refuses a level (HTTP 400 naming thinking) gets the next, then none. */
export const THINKING_LEVELS = ['minimal', 'low'];
/** Low, so the rewrite stays close to the draft's facts (see rewrite()). */
export const TEMPERATURE = 0.3;
/** Pro models only: the free tier has no Pro allowance, so a 200 from one proves the project is billed. */
export const PROBE_MODELS = ['gemini-3.1-pro-preview', 'gemini-pro-latest'];
export const TIMEOUT_MS = 25_000;
export const TIER_KEY = 'english/tier';
export const PAID_TTL_S = 24 * 60 * 60;
export const FREE_TTL_S = 15 * 60;
export const DRAFT_MAX = 1500;
const PART_MAX = 2000;

/**
 * US dollars per million tokens, paid tier, text prompts under 200k tokens (Google's pricing page,
 * aistudio.google.com/docs/pricing, read 12 Nov 2026). Thinking tokens are billed as output.
 * A model not listed is priced by its family (lite / flash / pro). 3.8 Flash doubles on 1 Jan 2027.
 */
export const PRICES = {
  'gemini-3.1-flash-lite': { in: 0.25, out: 1.5 },
  'gemini-3.5-flash-lite': { in: 0.3, out: 2.5 },
  'gemini-2.5-flash-lite': { in: 0.1, out: 0.4 },
  'gemini-3-flash-preview': { in: 0.5, out: 3 },
  'gemini-3.6-flash': { in: 0.75, out: 3.75 },
  'gemini-3.8-flash': { in: 0.75, out: 3.75 },
  'gemini-3.1-pro-preview': { in: 2, out: 12 },
  lite: { in: 0.3, out: 2.5 },
  flash: { in: 0.75, out: 3.75 },
  pro: { in: 2, out: 12 },
};

/** The price row for a model: its own, else its family's. PURE. */
export function priceOf(model) {
  const m = String(model || '');
  return PRICES[m] || (/lite/i.test(m) ? PRICES.lite : /flash/i.test(m) ? PRICES.flash : PRICES.pro);
}
export const USD_TO_INR = 88;

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models';

export function keyOn(env) {
  return typeof env?.HQ_GEMINI_KEY === 'string' && env.HQ_GEMINI_KEY.trim() !== '';
}

/** Rupees for one call. PURE. */
export function costRupees(model, tokensIn, tokensOut) {
  const p = priceOf(model);
  return ((Number(tokensIn) || 0) * p.in + (Number(tokensOut) || 0) * p.out) / 1e6 * USD_TO_INR;
}

/** The India month, YYYY-MM. PURE. */
export function indiaMonth(now) {
  return new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

/** The models to ask, in order (the chosen one first, then the backups, no repeats). PURE. */
export function modelChain(env) {
  const first = typeof env?.GEMINI_MODEL === 'string' && env.GEMINI_MODEL.trim() ? env.GEMINI_MODEL.trim() : DEFAULT_MODEL;
  return [first, ...BACKUP_MODELS.filter((m) => m !== first)];
}

/**
 * The real names for whoever asked (the admin app's for a gym, the member app's for a member), built from
 * the help articles so it never drifts: their topics, and every quoted screen or button name. Not the
 * articles themselves: a fraction of the tokens, and no steps for Gemini to copy into a reply. PURE.
 */
export function namesFor(source) {
  const want = source === 'admin' ? 'owner' : 'member';
  const arts = HELP_ARTICLES.filter((a) => a.who === want || a.who === 'both');
  const names = new Set();
  for (const a of arts) {
    // Every pair of quotes, then the short ones: a long line in quotes must not turn the words after it into a "name".
    for (const m of String(a.text).matchAll(/"([^"]+)"/g)) {
      // A worked example ("Next: 42.5 kg x 7") or a placeholder ("Add ... members") is not a name.
      // A name that a topic title already says (alone, or in brackets or quotes) is not said again: the list stays small.
      const name = m[1].trim();
      if (name.length < 2 || name.length > 40) continue;
      const inTitle = arts.some((x) => x.title === name || x.title.includes(`(${name})`) || x.title.includes(`("${name}")`));
      if (!/\d|\.\.\./.test(name) && !inTitle) names.add(name);
    }
  }
  // "Save" is inside "Save details", so the longer name says it too: each name stands one time only.
  const all = [...names, ...arts.map((a) => a.title)];
  const inLonger = (name) => all.some((x) => x !== name && ` ${x.replace(/[()"]/g, ' ')} `.includes(` ${name} `));
  const said = [...names].filter((name) => !inLonger(name));
  return `Topics: ${arts.map((a) => a.title).join('; ')}.\nNames: ${said.join(' | ')}`;
}

/** Gemini's instructions: englishPrompt.js, then the name list. PURE. */
export function systemText(source) {
  return `${ENGLISH_SYSTEM}\n${namesFor(source)}`;
}

/**
 * The user turn: ONE question (the row HQ read by its id), its earlier AI answer and team reply when
 * there are any, and the owner's draft. Nothing from any other message. PURE.
 * R-795 (A-37): the person's question, the earlier AI answer and the earlier team reply are context written by others:
 * each sits in its own fence (packages/theme/src/untrustedText.ts), cleaned and capped. The draft is our own team's
 * words to rewrite: not fenced, cleaned and capped, so a typed marker can open or close nothing.
 */
export function userText({ source, question, aiAnswer, earlierReply, draft }) {
  const who = source === 'admin' ? 'a gym owner or front-desk staff member (admin app)' : 'a gym member (member app)';
  const lines = [`The person who asked: ${who}.`, '', 'Their question:', fence('question', question, PART_MAX)];
  if (cleanUntrusted(aiAnswer, PART_MAX)) lines.push('', 'The earlier AI answer:', fence('answer', aiAnswer, PART_MAX));
  if (cleanUntrusted(earlierReply, PART_MAX)) lines.push('', 'The earlier team reply:', fence('reply', earlierReply, PART_MAX));
  lines.push('', ownWords("Our team's draft (rewrite this):", draft, DRAFT_MAX), '', 'Rewrite the draft. Output only the reply text.');
  return lines.join('\n');
}

/** A 429 from Google that names the free tier (QuotaFailure quotaId "...FreeTier..."). PURE. */
export function isFreeTier(status, body) {
  return status === 429 && /free[_ -]?tier/i.test(String(body || ''));
}

/** Google refused the key itself (wrong, deleted, or its API is off). PURE. */
export function isBadKey(status, body) {
  return status === 401 || status === 403 || (status === 400 && /API_KEY_INVALID|API key not valid/i.test(String(body || '')));
}

/** The reply text out of Gemini's answer: its non-thought parts, trimmed, outer quotes off. PURE. */
export function replyText(data) {
  const cand = data?.candidates?.[0];
  if (!cand || (cand.finishReason && cand.finishReason !== 'STOP')) return '';
  let t = (cand.content?.parts ?? []).filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join('').trim();
  const q = /^(["“'])([\s\S]*)(["”'])$/.exec(t);
  if (q) t = q[2].trim();
  return stripMarkers(t).replace(/\n{3,}/g, '\n\n').slice(0, DRAFT_MAX); // R-795: never a fence marker in a reply
}

// ------------------------------------------------------------------ the small KV store

const memo = new Map(); // without KV (tests, local): kept in this Worker instance only

async function kvGet(kv, key) {
  if (!kv) {
    const m = memo.get(key);
    return m && m.until > Date.now() ? m.value : null;
  }
  try {
    return await kv.get(key, 'json');
  } catch (e) {
    console.warn('[hq-english] KV read failed', key, e instanceof Error ? e.message : 'error');
    return null;
  }
}

async function kvPut(kv, key, value, ttlS) {
  if (!kv) {
    memo.set(key, { value, until: Date.now() + (ttlS || 400 * 24 * 60 * 60) * 1000 });
    return;
  }
  try {
    await kv.put(key, JSON.stringify(value), ttlS ? { expirationTtl: ttlS } : undefined);
  } catch (e) {
    console.warn('[hq-english] KV write failed', key, e instanceof Error ? e.message : 'error');
  }
}

export function clearEnglishMemo() {
  memo.clear();
}

const monthKey = (now) => `english/month/${indiaMonth(now)}`;

/** This month's use: { calls, tokensIn, tokensOut, rupees }. */
export async function monthUse(env, now) {
  return useOf(await kvGet(env?.BACKUP, monthKey(now)));
}

/** The same for the cost list on System: throws when it cannot be read, so HQ never shows 0 for "not known" (R-1236). */
export async function monthUseOrThrow(env, now) {
  return useOf(await env.BACKUP.get(monthKey(now), 'json'));
}

function useOf(v) {
  return { calls: Number(v?.calls) || 0, tokensIn: Number(v?.tokensIn) || 0, tokensOut: Number(v?.tokensOut) || 0, rupees: Number(v?.rupees) || 0 };
}

async function addUse(env, now, r) {
  const m = await monthUse(env, now);
  const next = { calls: m.calls + 1, tokensIn: m.tokensIn + r.tokensIn, tokensOut: m.tokensOut + r.tokensOut, rupees: Math.round((m.rupees + r.rupees) * 100) / 100 };
  await kvPut(env?.BACKUP, monthKey(now), next, 400 * 24 * 60 * 60);
  return next;
}

// ------------------------------------------------------------------ Google

async function ask(env, model, body, fetchImpl, timeoutMs) {
  const res = await fetchImpl(`${GEMINI}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.HQ_GEMINI_KEY },
    // R-861: every body passes the filter here, the one place this Worker talks to Google (already-hidden text is unchanged).
    body: JSON.stringify(guardAiRequest(body).payload),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text().catch(() => ''); // quiet: an unreadable body is handled by its status
  return { status: res.status, text };
}

/**
 * Is the key's project billed? 'paid' | 'free' | 'badkey' | 'unknown'. A tiny probe (no member text) to
 * a Pro model; the answer is kept a day ('paid') or 15 minutes ('free'); 'unknown' is never kept.
 */
export async function checkTier(env, { fetchImpl = fetch, timeoutMs = TIMEOUT_MS, log = console.warn } = {}) {
  const kept = await kvGet(env.BACKUP, TIER_KEY);
  if (kept && (kept.tier === 'paid' || kept.tier === 'free')) return kept.tier;
  const probe = { contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }], generationConfig: { maxOutputTokens: 256 } };
  for (const model of PROBE_MODELS) {
    let r;
    try {
      r = await ask(env, model, probe, fetchImpl, timeoutMs);
    } catch (e) {
      log(`[hq-english] tier probe ${model} did not answer: ${e instanceof Error ? e.name : 'error'}`);
      return 'unknown';
    }
    if (r.status === 200) {
      await kvPut(env.BACKUP, TIER_KEY, { tier: 'paid', model }, PAID_TTL_S);
      return 'paid';
    }
    if (isFreeTier(r.status, r.text)) {
      log(`[hq-english] the key is on Google's free tier (${model} answered 429 free-tier quota); refusing`);
      await kvPut(env.BACKUP, TIER_KEY, { tier: 'free', model }, FREE_TTL_S);
      return 'free';
    }
    if (isBadKey(r.status, r.text)) {
      log(`[hq-english] Google refused the key (${r.status})`);
      return 'badkey';
    }
    if (r.status === 404) {
      log(`[hq-english] tier probe model ${model} not found (404), trying the next: code ${codeIn(r.text)}`);
      continue;
    }
    log(`[hq-english] tier probe ${model} answered ${r.status}: code ${codeIn(r.text)}`);
    return 'unknown';
  }
  return 'unknown';
}

/**
 * Rewrite the owner's draft. input: { source, question, aiAnswer, earlierReply, draft }.
 * -> { text, model, fellBack, tokensIn, tokensOut, rupees, month } | { error: CODE }
 * CODE: GEMINI_KEY_MISSING, GEMINI_FREE_TIER, GEMINI_KEY_BAD, GEMINI_TIER_UNKNOWN, GEMINI_BUSY, GEMINI_FAILED.
 */
export async function rewrite(env, input, { fetchImpl = fetch, now = new Date(), timeoutMs = TIMEOUT_MS, log = console.warn } = {}) {
  if (!keyOn(env)) return { error: 'GEMINI_KEY_MISSING' };
  const tier = await checkTier(env, { fetchImpl, timeoutMs, log });
  if (tier === 'free') return { error: 'GEMINI_FREE_TIER' };
  if (tier === 'badkey') return { error: 'GEMINI_KEY_BAD' };
  if (tier !== 'paid') return { error: 'GEMINI_TIER_UNKNOWN' };

  // R-861: hidden once here so the same placeholders can be put back in the reply below.
  const safe = guardAiRequest({
    systemInstruction: { parts: [{ text: systemText(input.source) }] },
    contents: [{ role: 'user', parts: [{ text: userText(input) }] }],
    // 0.3: measured 12 Nov 2026, Flash-Lite at its default sometimes dropped a small fact ("top right", "save").
    generationConfig: { maxOutputTokens: 2048, temperature: TEMPERATURE },
  });
  const base = safe.payload;
  const chain = modelChain(env);
  // R-1416 (D-60): Google counts an answer without usable text too. One write at the end: the store takes about one a second for each key.
  let lost = { tokensIn: 0, tokensOut: 0, rupees: 0 };
  let busy = false;
  for (const model of chain) {
    let r;
    try {
      // The lowest thinking level the model takes; a refusal (400 naming thinking) moves to the next, then none.
      for (const level of [...THINKING_LEVELS, null]) {
        const gen = level ? { ...base.generationConfig, thinkingConfig: { thinkingLevel: level } } : base.generationConfig;
        r = await ask(env, model, { ...base, generationConfig: gen }, fetchImpl, timeoutMs);
        if (!(r.status === 400 && /thinking/i.test(r.text))) break;
        log(`[hq-english] ${model} refused thinking level ${level || 'none'}, trying the next`);
      }
    } catch (e) {
      log(`[hq-english] ${model} did not answer (${e instanceof Error ? e.name : 'error'}), trying the next`);
      busy = true;
      continue;
    }
    if (r.status === 404) {
      log(`[hq-english] model ${model} not found (404; Google may have retired it), trying the next: code ${codeIn(r.text)}`);
      continue;
    }
    if (isFreeTier(r.status, r.text)) {
      log(`[hq-english] ${model} answered 429 free-tier quota; refusing`);
      await kvPut(env.BACKUP, TIER_KEY, { tier: 'free', model }, FREE_TTL_S);
      return { error: 'GEMINI_FREE_TIER' };
    }
    if (isBadKey(r.status, r.text)) {
      log(`[hq-english] Google refused the key (${r.status})`);
      return { error: 'GEMINI_KEY_BAD' };
    }
    if (r.status === 429 || r.status >= 500) {
      log(`[hq-english] ${model} busy (${r.status}), trying the next`);
      busy = true;
      continue;
    }
    if (r.status !== 200) {
      log(`[hq-english] ${model} answered ${r.status}: code ${codeIn(r.text)}`);
      return { error: 'GEMINI_FAILED' };
    }
    let data = null;
    try {
      data = JSON.parse(r.text);
    } catch {
      data = null; // quiet: logged below as an empty answer
    }
    const text = putBack(replyText(data), safe.map);
    const u = data?.usageMetadata ?? {};
    const tokensIn = Number(u.promptTokenCount) || 0;
    const tokensOut = (Number(u.candidatesTokenCount) || 0) + (Number(u.thoughtsTokenCount) || 0);
    const rupees = costRupees(model, tokensIn, tokensOut);
    if (!text) {
      log(`[hq-english] ${model} gave no usable text (finish ${data?.candidates?.[0]?.finishReason || 'none'}), trying the next`);
      lost = { tokensIn: lost.tokensIn + tokensIn, tokensOut: lost.tokensOut + tokensOut, rupees: lost.rupees + rupees };
      continue;
    }
    if (model !== chain[0]) log(`[hq-english] answered by the backup model ${model} (wanted ${chain[0]})`);
    const month = await addUse(env, now, { tokensIn: lost.tokensIn + tokensIn, tokensOut: lost.tokensOut + tokensOut, rupees: lost.rupees + rupees });
    return { text, model, fellBack: model !== chain[0], tokensIn, tokensOut, rupees, month };
  }
  if (lost.rupees > 0) await addUse(env, now, lost);
  return { error: busy ? 'GEMINI_BUSY' : 'GEMINI_FAILED' };
}
