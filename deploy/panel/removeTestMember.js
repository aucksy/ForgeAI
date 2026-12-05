// R-915 G2 A5 (5 Dec 2026): "Remove test member" (supabase 0132) also clears that person's online-payment rows on this
// Worker's own database (D1 forgeai-web: pay_requests and the rows hanging off them). Written; NOT deployed until the
// owner says so (until then the panel's call answers 404 and the panel carries on: the gym server already removed the
// person; only these payment rows wait).
//
// POST /api/pay/remove-test-member {key}. The Worker deletes ONLY the ids the gym server says were removed at THIS
// owner's TEST gym in the last 30 days (owner_test_removed_ids: owner only, test gym only), and only that gym's rows:
// a fee by the list id or membership id, a shop payment by the app member or order id, a join payment by the enquiry id.
// No name or number is sent or kept.
import { answer } from './feedback.js';

const MAX_IDS = 2000;
const str = (v) => (typeof v === 'string' ? v : '');

/** owner_test_removed_ids, with the server's refusal code kept (BAD_KEY, OWNER_ONLY, NOT_TEST_GYM). */
async function removedIds(gym, key, f) {
  let res;
  try {
    res = await f(`${gym.url}/rest/v1/rpc/owner_test_removed_ids`, {
      method: 'POST',
      headers: { apikey: gym.anon, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ p_key: key }),
    });
  } catch {
    return { error: 'OFFLINE' };
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (res.ok && body && body.ok === true && typeof body.gymId === 'string' && Array.isArray(body.ids)) {
    return { gymId: body.gymId, ids: body.ids.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 64).slice(0, MAX_IDS) };
  }
  if (body && body.code === 'PGRST202') return { error: 'NOT_READY' };
  const msg = str(body && body.message);
  for (const code of ['NOT_TEST_GYM', 'OWNER_ONLY', 'BAD_KEY']) if (msg.includes(code)) return { error: code };
  return { error: res.status >= 500 ? 'OFFLINE' : 'BAD_KEY' };
}

/** Deletes the removed person's payment rows. `gym` = {url, anon} of the gym server. Answers {ok, removed}. */
export async function removeTestPayments(env, db, body, f, gym) {
  const key = str(body && body.key);
  if (key.length < 16 || key.length > 200) return answer(400, { error: 'BAD_KEY' });
  const who = await removedIds(gym, key, f);
  if (who.error) return answer(who.error === 'OFFLINE' ? 503 : who.error === 'NOT_READY' ? 404 : 403, { error: who.error });
  if (who.ids.length === 0) return answer(200, { ok: true, removed: 0 });
  const list = JSON.stringify(who.ids);
  // One request's rows by its id; the requests themselves last. json_each keeps the id list one bound value.
  const mine = `SELECT id FROM pay_requests WHERE gym_id = ?1 AND (
      member_id IN (SELECT value FROM json_each(?2)) OR app_member IN (SELECT value FROM json_each(?2))
      OR (ref <> '' AND ref IN (SELECT value FROM json_each(?2))))`;
  const rows = (await db.prepare(mine).bind(who.gymId, list).all()).results || [];
  if (rows.length === 0) return answer(200, { ok: true, removed: 0 });
  const reqs = JSON.stringify(rows.map((r) => r.id));
  const inReqs = 'IN (SELECT value FROM json_each(?1))';
  await db.batch([
    db.prepare(`DELETE FROM pay_events WHERE request_id ${inReqs}`).bind(reqs),
    db.prepare(`DELETE FROM pay_said WHERE request_id ${inReqs}`).bind(reqs),
    db.prepare(`DELETE FROM pay_link_holds WHERE request_id ${inReqs}`).bind(reqs),
    db.prepare(`DELETE FROM pay_requests WHERE gym_id = ?2 AND id ${inReqs}`).bind(reqs, who.gymId),
  ]);
  console.log('[pay] test member removed: payment rows deleted', rows.length);
  return answer(200, { ok: true, removed: rows.length });
}
