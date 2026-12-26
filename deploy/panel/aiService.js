// R-1263 (25 Dec 2026): does the AI service (Claude) answer? The Help chat (help.js) and the AI Assistant (assist.js) say here
// how each REAL question ended; no test question is ever sent. HQ reads it every 10 minutes and tells the owner
// (deploy/hq/aiAlarm.js). Plan: openspec/changes/ai-stop-is-told/design.md.
//
// The two parts are counted apart ('help', 'assist'): each can have its own Claude key, and a good answer of one says nothing about
// the key of the other. When both use the same key, a refused key is a stop of both, and a good answer of either ends a stop by the key, the credit or the model for both.
// Kept in the table assist_usage (D1 forgeai-web, migrations/0015), beside its month rows, one row for each part and cause:
//   month       'service:<part>:<cause>', cause = key | credit | model | busy | down   (month rows are read by their exact name)
//   failed      failed questions of this cause since the last good answer of this part (a good answer sets it to 0)
//   tokens_in   when the first of them failed, tokens_out  when the last of them failed (ms). No tokens in these rows.
//   calls       all failed questions of this cause, ever
// A good answer writes only when there is something to set to 0, so a normal day writes nothing.
// Nothing about the question, the person or the gym is kept or logged. noteService never throws.

import Anthropic from '@anthropic-ai/sdk';

/** What Claude's docs say in a 400 for "no money left" (api/errors, api/rate-limits, read 25 Dec 2026): it has no code of its own. */
const NO_MONEY = /credit balance is too low|reached your specified (workspace )?API usage limits/i;

/**
 * Why the service gave no answer: 'key' | 'credit' | 'model' | 'busy' | 'down', or null when this is no failure of the service (an answer
 * that we could not use, a request that it did not accept, a fault of our own). PURE.
 */
export function serviceFault(e) {
  if (e instanceof Anthropic.APIConnectionError) return 'down'; // also a time-out
  if (!(e instanceof Anthropic.APIError) || !Number.isInteger(e.status)) return null;
  const { type, message, details } = e.error?.error ?? {};
  if (e.status === 402 || type === 'billing_error' || details?.error_code === 'enforced_spend_limit_reached') return 'credit';
  if (e.status === 400) return NO_MONEY.test(String(message ?? '')) ? 'credit' : null;
  // A 403 of another kind comes from something between us and the service, not from our key.
  if (e.status === 401 || (e.status === 403 && type === 'permission_error')) return 'key';
  if (e.status === 404) return 'model'; // the address never changes, so it is the model: retired, or not for our account
  if (e.status === 429 || e.status === 529 || type === 'overloaded_error') return 'busy';
  return e.status >= 500 || e.status === 408 || e.status === 403 ? 'down' : null;
}

/** Do Help and the Assistant use one key? (assist.js claudeKey: without a key of its own the Assistant takes that of Help.) */
function sameKey(env) {
  const [help, assist] = [env.CLAUDE_HELP_KEY, env.CLAUDE_ASSIST_KEY].map((k) => (typeof k === 'string' ? k.trim() : ''));
  return Boolean(help) && (!assist || assist === help);
}

/**
 * How one question of `part` ('help' | 'assist') ended: `good` = the AI gave an answer that we could use; `error` = what the call threw. Neither = an answer
 * that we could not use: it says nothing, so nothing is written. Never throws. `now` in ms.
 */
export async function noteService(env, part, { good = false, error = null }, now = Date.now()) {
  try {
    if (good) {
      // One key for both: the answer also proves the key, the credit and the model ([kcm]) of the other part.
      await env.WEB.prepare('UPDATE assist_usage SET failed = 0 WHERE (month GLOB ?1 OR month GLOB ?2) AND failed > 0')
        .bind(`service:${part}:*`, sameKey(env) ? 'service:*:[kcm]*' : `service:${part}:*`)
        .run();
      return;
    }
    const why = error ? serviceFault(error) : null;
    if (!why) return;
    for (const p of why === 'key' && sameKey(env) ? ['assist', 'help'] : [part]) {
      await env.WEB.prepare(
        'INSERT INTO assist_usage (month, calls, failed, tokens_in, tokens_out) VALUES (?1, 1, 1, ?2, ?2) ' +
          'ON CONFLICT(month) DO UPDATE SET calls = calls + 1, failed = failed + 1, tokens_in = CASE WHEN failed = 0 THEN ?2 ELSE tokens_in END, tokens_out = ?2',
      )
        .bind(`service:${p}:${why}`, now)
        .run();
    }
  } catch (e) {
    console.warn('[ai-service] not counted', e instanceof Error ? e.name : 'error');
  }
}
