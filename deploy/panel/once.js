// R-946 slice 1 (docs/designs/R-946.md, "Revised slice after G2"): the Workers' once-only store (D1 migrations/0020).
// A write that carries a once-only id (made by the screen from the action and what it sends) runs once; a retry with
// the same id after a lost answer gets the first try's small answer instead of saving again.
//
// withOnce(db, { scope, gym, actor, key, paid }, fn)
//   fn(saved) returns { done: true, answer, value } for a success (answer = ids, status, numbers only: it is stored) or
//   { done: false, value } for a refusal (nothing is stored). It may throw (nothing is stored; the error goes on).
//   Answers: { kind: 'new', value }       the write ran now;
//            { kind: 'again', answer }    the same id already saved: write nothing, answer from `answer`;
//            { kind: 'busy' }             the first try of this id is still running (under 60 s): "still saving";
//            { kind: 'invalid' }          the id is malformed;
//            { kind: 'down' }             the store cannot be reached and the write is paid: refuse, try in a minute.
//   fn may call saved(answer) as soon as its write is saved and before a slow part (a paid AI answer): if that try is
//   then cut off, a retry after 60 s gets `answer` ('again') instead of saving and paying twice (G5 review A1).
//   No id (an old app) = fn runs as before. Store down + free write = fn runs, and a warning is logged.

export const ONCE_RUNNING_MS = 60_000;
export const ONCE_KEEP_MS = 2 * 86_400_000;
const KEY_RE = /^[A-Za-z0-9_-]{8,80}$/;

export async function withOnce(db, { scope, gym, actor, key, paid = false }, fn) {
  const k = typeof key === 'string' ? key.trim() : '';
  if (!k) return { kind: 'new', value: (await fn()).value };
  if (!KEY_RE.test(k)) return { kind: 'invalid' };
  const who = [scope, String(gym), String(actor), k];
  const now = Date.now();
  let claimed;
  try {
    claimed = await claim(db, who, now);
  } catch (e) {
    console.warn('[once] store not reachable', scope, e instanceof Error ? e.message : 'error');
    if (paid) return { kind: 'down' };
    return { kind: 'new', value: (await fn()).value };
  }
  if (claimed.kind !== 'go') return claimed;
  let r;
  try {
    r = await fn((answer) => saved(db, who, answer));
  } catch (e) {
    await forget(db, who);
    throw e;
  }
  if (r && r.done) {
    try {
      await db
        .prepare("UPDATE once_keys SET state = 'done', answer = ?, at = ? WHERE scope = ? AND gym_id = ? AND actor = ? AND key = ?")
        .bind(JSON.stringify(r.answer ?? {}), new Date().toISOString(), ...who)
        .run();
    } catch (e) {
      console.warn('[once] could not mark done', scope, e instanceof Error ? e.message : 'error');
    }
  } else {
    await forget(db, who);
  }
  return { kind: 'new', value: r ? r.value : undefined };
}

async function claim(db, who, now) {
  const ins = await db
    .prepare("INSERT INTO once_keys (scope, gym_id, actor, key, state, at) VALUES (?, ?, ?, ?, 'running', ?) ON CONFLICT DO NOTHING")
    .bind(...who, new Date(now).toISOString())
    .run();
  if (ins.meta && ins.meta.changes === 1) return { kind: 'go' };
  const row = await db
    .prepare('SELECT state, answer, at FROM once_keys WHERE scope = ? AND gym_id = ? AND actor = ? AND key = ?')
    .bind(...who)
    .first();
  if (!row) return claim(db, who, now);
  if (row.state === 'done') return { kind: 'again', answer: parse(row.answer) };
  if (now - Date.parse(row.at) < ONCE_RUNNING_MS) return { kind: 'busy' };
  // R-946 G5 review A1: an unfinished try that already saved (fn called saved(answer) before its slow, paid part, and
  // then the Worker was cut or could not mark it done) is NOT run again: the retry gets what was saved.
  if (row.answer) {
    await db
      .prepare("UPDATE once_keys SET state = 'done', at = ? WHERE scope = ? AND gym_id = ? AND actor = ? AND key = ? AND state = 'running'")
      .bind(new Date(now).toISOString(), ...who)
      .run();
    return { kind: 'again', answer: parse(row.answer) };
  }
  // A try that never finished: this one takes it over (only one taker wins the update).
  const took = await db
    .prepare("UPDATE once_keys SET at = ? WHERE scope = ? AND gym_id = ? AND actor = ? AND key = ? AND state = 'running' AND at = ?")
    .bind(new Date(now).toISOString(), ...who, row.at)
    .run();
  return took.meta && took.meta.changes === 1 ? { kind: 'go' } : { kind: 'busy' };
}

/** R-946 G5 A1: the write is saved; its slow part (the paid AI answer) still runs. A take-over answers from this. */
async function saved(db, who, answer) {
  try {
    await db
      .prepare("UPDATE once_keys SET answer = ? WHERE scope = ? AND gym_id = ? AND actor = ? AND key = ? AND state = 'running'")
      .bind(JSON.stringify(answer ?? {}), ...who)
      .run();
  } catch (e) {
    console.warn('[once] could not note the save', who[0], e instanceof Error ? e.message : 'error');
  }
}

async function forget(db, who) {
  try {
    await db.prepare('DELETE FROM once_keys WHERE scope = ? AND gym_id = ? AND actor = ? AND key = ?').bind(...who).run();
  } catch (e) {
    console.warn('[once] could not clear a failed try', who[0], e instanceof Error ? e.message : 'error');
  }
}

function parse(s) {
  try {
    return s ? JSON.parse(s) : {};
  } catch {
    return {};
  }
}

/** The nightly clean-up: ids older than 2 days. Returns how many rows went. */
export async function deleteOldOnceKeys(db, now = Date.now()) {
  const r = await db.prepare('DELETE FROM once_keys WHERE at < ?').bind(new Date(now - ONCE_KEEP_MS).toISOString()).run();
  return (r.meta && r.meta.changes) || 0;
}

/** The once-only id a page sent with a form (`body.once`), or null when there is none or it is malformed. PURE. */
export function onceOf(body) {
  const v = body && typeof body === 'object' ? body.once : null;
  if (typeof v !== 'string') return null;
  const k = v.trim();
  return KEY_RE.test(k) ? k : null;
}

/**
 * The gym server refused because the first try of this once-only id is still running (supabase 0139 raises
 * STILL_SAVING for under 60 s). The page then shows the owner-approved "Still saving" line, never its general error. PURE.
 */
export function stillSaving(r) {
  if (!r || !(r.status >= 400)) return false;
  const d = r.data;
  const text = d && typeof d === 'object' ? [d.message, d.details, d.hint].filter((x) => typeof x === 'string').join(' ') : String(d ?? '');
  return /\bSTILL_SAVING\b/.test(text);
}

/**
 * A gym-server call that carries the page's once-only id as p_once (supabase 0139/0140 twins). A gym server without
 * the twin answers "no such function" (404 / PGRST202) and ran nothing: the call is sent once more without the id.
 */
export async function rpcOnce(rpc, fn, args, once) {
  if (!once) return rpc(fn, args);
  const r = await rpc(fn, { ...args, p_once: once });
  if (r && (r.status === 404 || (r.data && r.data.code === 'PGRST202'))) {
    console.warn(`[once] the gym server has no ${fn} with p_once yet (apply supabase 0140): sent without the id`);
    return rpc(fn, args);
  }
  return r;
}
