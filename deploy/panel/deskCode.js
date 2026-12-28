// R-1403 (28 Dec 2026): while WhatsApp is down, the front desk types the number of a new member and the code on her phone.
// Plan: openspec/changes/desk-types-the-code/design.md. The door: deskDoor.js. The gym server's part: supabase 0227.
//
//   POST /api/desk-code  {key, phone, code, person?}
//     -> {ok: true, name}
//      | {error: 'OFF' | 'SIGN_IN' | 'PAUSED' | 'TOO_MANY' | 'NO_MATCH' | 'WRONG_PAGE' | 'NOT_ON_LIST' | 'IN_USE' | 'LATER' | 'FAILED' | 'BAD_REQUEST'}
//        TOO_MANY = wrong codes of this gym; LATER = the gym server's count for the day or for this number is full.
//      | {error: 'OLD', id, name} | {error: 'WHO', people: [{id, name}]}
//
// The order: the door; who asks (the gym server knows the sign-in); the wrong tries of this gym (10 in one hour); the waiting
// row with this code AND this number; the gym server's yes; only then the row says "verified". So a stop half-way keeps the
// member waiting, and the next tap finishes it: the nonce comes from the row, so the same question gets the same yes.
// Logs hold the word of the answer only: never a number, a code, a key or a name.

import { hmacHex, indianMobile, phoneKey } from './phoneCode.js';
import { LIVE, inboundCodeKey, inboundConfigured, sealPhone } from './phoneInbound.js';
import { markRobot } from './robotPhones.mjs';
import { deskDoor } from './deskDoor.js';

const HOUR = 60 * 60_000;
export const WRONG_AN_HOUR = 10;
/** This long the same number and code get the same yes again: a lost answer, a second tap, a second desk. */
export const SAME_YES_MS = 2 * 60_000;
const WORDS = ['SIGN_IN', 'PAUSED', 'NOT_ON_LIST', 'IN_USE', 'LATER', 'NO_MATCH'];

/** The nonce of a desk's yes, from the row of the try. The app's proof and the gym server's row hold the same one. */
export const deskNonce = async (secret, idKey) => (await hmacHex(secret, `desk:${idKey}`)).slice(0, 32);

function answer(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

async function readQuestion(request) {
  if (request.method !== 'POST') return { status: 405 };
  const raw = await request.text();
  if (raw.length > 1000) return { status: 413 };
  let b = null;
  try {
    b = JSON.parse(raw);
  } catch {
    b = null; // quiet: answered as a bad request
  }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { status: 400 };
  const phone = indianMobile(b.phone);
  const code = String(b.code ?? '').replace(/\s/g, '');
  const person = b.person == null || b.person === '' ? null : b.person;
  if (typeof b.key !== 'string' || !b.key || !phone || !/^\d{6}$/.test(code)) return { status: 400 };
  if (person !== null && (typeof person !== 'string' || person.length > 64)) return { status: 400 };
  return { key: b.key, phone, code, person };
}

/** `rpc(fn, args)` calls the gym server ({status, data}, may throw). `now` in ms. */
export async function handleDeskCode(request, env, rpc, { now = Date.now(), fetcher = fetch, cache = globalThis.caches?.default, log = console } = {}) {
  const say = (error, more = {}, status = error === 'SIGN_IN' ? 401 : error === 'FAILED' ? 503 : 200) => {
    log.log(`[desk-code] ${error}`);
    return answer(status, { error, ...more });
  };
  const q = await readQuestion(request);
  if (q.status) return say('BAD_REQUEST', {}, q.status);
  if (!inboundConfigured(env) || !(await deskDoor(env, { now, fetcher, cache, log })).open) return say('OFF');
  const secret = env.PHONE_CODE_SECRET;
  const at = Math.floor(now / 1000);
  try {
    const who = (await rpc('desk_code_who', { p_key: q.key, p_at: at, p_sig: await hmacHex(secret, `desk.who.${at}.${q.key}`) })).data;
    if (!who?.ok || typeof who.gymId !== 'string') return say(who?.error === 'SIGN_IN' || who?.error === 'PAUSED' ? who.error : 'FAILED');
    const gym = who.gymId;

    // The try is written first and taken back when number and code belong together, so tries in the same moment all count.
    const wrote = await env.WEB.prepare('INSERT INTO desk_tries (gym_id, at) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM desk_tries WHERE gym_id = ?1 AND at > ?3) < ?4')
      .bind(gym, now, now - HOUR, WRONG_AN_HOUR)
      .run();
    if (Number(wrote?.meta?.changes ?? 0) !== 1) return say('TOO_MANY');
    const row = await env.WEB.prepare(
      `SELECT id_key, page FROM phone_inbound WHERE code_key = ?1 AND phone_key = ?2
        AND ((purpose = 'member' AND state IN ${LIVE} AND expires_at > ?3) OR (purpose = 'desk' AND state = 'verified' AND desk_gym = ?4 AND verified_at > ?5)) ORDER BY created_at DESC LIMIT 1`,
    )
      .bind(await inboundCodeKey(secret, q.code), markRobot(q.phone, await phoneKey(secret, q.phone)), now, gym, now - SAME_YES_MS)
      .first();
    if (!row) {
      await env.WEB.prepare('DELETE FROM desk_tries WHERE at < ?').bind(now - 24 * HOUR).run();
      return say('NO_MATCH');
    }
    await env.WEB.prepare('DELETE FROM desk_tries WHERE rowid = ?').bind(wrote.meta.last_row_id).run();
    if (row.page && row.page !== 'join') return say('WRONG_PAGE');

    const nonce = await deskNonce(secret, row.id_key);
    const sig = await hmacHex(secret, `desk.yes.${at}.${nonce}.${q.phone}.${q.person ?? ''}.${q.key}`);
    const said = (await rpc('desk_confirm_number', { p_key: q.key, p_phone: q.phone, p_person: q.person, p_nonce: nonce, p_at: at, p_sig: sig })).data;
    if (!said?.ok) {
      if (said?.error === 'WHO' && Array.isArray(said.people)) return say('WHO', { people: said.people.map((p) => ({ id: String(p.id), name: String(p.name) })) });
      if (said?.error === 'OLD') return say('OLD', { id: said.id, name: said.name });
      return say(WORDS.includes(said?.error) ? said.error : 'FAILED');
    }
    const box = await sealPhone(secret, row.id_key, q.phone);
    const done = await env.WEB.prepare(`UPDATE phone_inbound SET state = 'verified', purpose = 'desk', verified_at = ?, sender_box = ?, desk_gym = ? WHERE id_key = ? AND state IN ${LIVE}`)
      .bind(now, box, gym, row.id_key)
      .run();
    if (Number(done?.meta?.changes ?? 0) !== 1) {
      // A second tap, a second desk, or her WhatsApp message in the same moment: verified in any way is a yes.
      const again = await env.WEB.prepare('SELECT state FROM phone_inbound WHERE id_key = ?').bind(row.id_key).first();
      if (again?.state !== 'verified') return say('NO_MATCH');
    }
    log.log('[desk-code] verified at the desk');
    return answer(200, { ok: true, name: said.name });
  } catch (e) {
    log.error('[desk-code] not finished', e instanceof Error ? e.message : 'error');
    return say('FAILED');
  }
}
