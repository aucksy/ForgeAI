// R-1234 (F568, 24 Dec 2026): do the pop-ups for members' phones still leave? Plan: openspec/changes/failed-alerts-are-seen.
// Google sends them with our key (secret FCM_SERVICE_ACCOUNT, push.js). When the key is gone or refused, every run stopped with
// one line in the server log, and nobody was told. The phones look by themselves about every 15 minutes, so the news comes late.
// One small KV entry (binding BACKUP), `alarm/push`: { since, why, times, bad } = pop-ups do not leave. No entry = all is well.
//   since  the first bad run (ms); bad = a later one, written at most every 5 minutes
//   why    key      the key is not there, or is no key
//          google   Google gave no pass for the key (refused, or Google is down)
//          refused  Google took the key, but not for pop-ups
//   times  only for 'refused': 1 or 2
// Told: 'refused' after the second time (one can be chance); the others when bad runs are 10 minutes apart with no good one between.
// Good: a pop-up that left; for 'key' and 'google' also a NEW pass from Google. A Worker keeps a pass for 55 minutes, so a run
// with a kept pass and no pop-up says nothing. Written only when something changes: a normal day writes nothing.
// Never throws. No person, no phone, no key.

export const PUSH_KEY = 'alarm/push';
const APART_MS = 10 * 60 * 1000;
const WRITE_EVERY_MS = 5 * 60 * 1000;
const WHY = { 'no-secret': 'key', 'bad-secret': 'key', google: 'google' };

const reason = (e) => (e instanceof Error ? e.message : 'error');

/** The word for a bad run, or undefined. PURE. */
function badWord(run) {
  return run.refused ? 'refused' : WHY[run.skipped];
}

/** The entry after a run: the same object = nothing to write, null = all is well. PURE. */
export function nextEntry(entry, run, now) {
  const bad = badWord(run);
  if (!bad) {
    // F444: `apple` = those of `sent` that left through Apple with another key; they say nothing about Google's.
    const good = run.sent - (run.apple || 0) > 0 || (run.fresh === true && !(entry && entry.why === 'refused'));
    return good ? null : entry;
  }
  const first = { since: now, why: bad, times: 1, bad: now };
  if (!entry) return first;
  if (entry.why === 'refused') {
    if (bad === 'refused') return entry.times > 1 ? entry : { ...entry, times: 2, bad: now };
    return entry.times > 1 ? entry : first; // told: only a pop-up that leaves ends it
  }
  if (bad === 'refused') return first;
  return entry.why !== bad || now - entry.bad >= WRITE_EVERY_MS ? { ...entry, why: bad, bad: now } : entry;
}

/** After each run of push.js: the every-minute one, and the one that a message starts at once. */
export async function notePushRun(env, run, now) {
  if (!env.BACKUP || !run || !(badWord(run) || run.sent > 0 || run.fresh)) return;
  try {
    const entry = await env.BACKUP.get(PUSH_KEY, 'json');
    const next = nextEntry(entry, run, now);
    if (next === entry) return;
    if (next) await env.BACKUP.put(PUSH_KEY, JSON.stringify(next));
    else await env.BACKUP.delete(PUSH_KEY);
  } catch (e) {
    console.error('[push-health] not noted', reason(e));
  }
}

/** For HQ and the email: { since, why } once he is to be told, else null. Never throws. */
export async function pushDown(env) {
  if (!env.BACKUP) return null;
  try {
    const entry = await env.BACKUP.get(PUSH_KEY, 'json');
    const told = entry && Number(entry.since) > 0 && (entry.why === 'refused' ? entry.times > 1 : entry.bad - entry.since >= APART_MS);
    return told ? { since: entry.since, why: entry.why } : null;
  } catch (e) {
    console.error('[push-health] not readable', reason(e));
    return null;
  }
}
