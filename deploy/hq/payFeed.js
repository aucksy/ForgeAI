// R-507/R-510 (14 Nov 2026): fee requests reach the member's phone. The desk's "please pay" requests live in
// Cloudflare D1 (forgeai-web pay_requests, made by the gym panel's Worker, deploy/panel/pay.js), not on the gym
// server, so no database trigger can see them. Every minute (worker.js, before the phone pop-ups) this reads the
// fee requests made in the last FEED_WINDOW_MS that are still open, and hands them to the gym server
// (supabase 0073 hq_fee_request_notes), which writes one note per member; push.js sends it in the same run.
// The server's tag makes each request one note only, so handing the same request again (the next minute, or
// another run) changes nothing. Names and phone numbers never leave D1: only the request id, the gym, the gym's own
// list id and the plan's label (and for a paid fee its plan id, amount and time: R-1312 below).
// Off, quietly: no D1 binding (WEB), no server key, D1 0011 not there, or 0073 not on the gym server (NOT_READY,
// warned once).
//
// R-506 (same day): what members paid ONLINE (the payment company said paid: status 'paid' with a provider) goes
// the same way to the gym's alerts (supabase 0075 hq_paid_alerts, tag 'paid:<id>'): "Asha paid online for
// Monthly plan. See it on Money." on the admin app. The desk's own "Paid" taps (no provider) are not news to the gym.
// R-945 (G2, 9 Dec 2026): only LIVE payments. A test-card payment is no money, and "paid online" would make the desk
// hand over the plan or the goods for it (pay.js isRealMoney).
//
// R-1312 (gym server 0210, 26 Dec 2026): a paid fee that has no receipt yet also carries its plan id, its amount and its
// time, so the fee alert and the fee reminder count that money. The answer names the ids whose row was not written
// (rowsFailed): they are not marked, so the next minute hands them again. feedPaidDone then says which receipts are saved.

import { rpc } from './db.js';

/** How far back a run looks before D1 0019 (no marks yet). A run that fails is caught up within this window. */
export const FEED_WINDOW_MS = 15 * 60 * 1000;
/**
 * R-945 part 2: with D1 0019 each request carries its own mark (fee_fed_at, paid_fed_at), so the feed looks back
 * 7 days at unmarked rows only: an outage of hours or days is caught up, and nothing is handed twice.
 */
export const MARKED_WINDOW_MS = 7 * 86400000;
/** A fee note older than this is not sent to the member (the desk may have settled it); it is marked 'late'. */
export const LATE_NOTE_MS = 86400000;
/** A request with no UPI ID and no payment page yet waits this long: its link, made right after it, may be a test link. */
export const LINK_WAIT_MS = 30_000;
const MAX_ITEMS = 100;
/** Ids handed already by this copy of the Worker (saves a call; the server's tag is the real guard). */
const handed = new Map();
const handedPaid = new Map();
let warnedNotReady = false;
let warnedPaidNotReady = false;
let warnedDoneNotReady = false;
/** R-1312: how far back a saved receipt is still said to the gym server (that server counts a payment for 3 days). */
export const DONE_WINDOW_MS = 14 * 86400000;
/** R-1312: the gym server counts a payment with no receipt for this long (0210); an older row that fails has no use. */
export const WAITING_MS = 3 * 86400000;

/** Tests only. */
export function resetPayFeed() {
  handed.clear();
  handedPaid.clear();
  warnedNotReady = false;
  warnedPaidNotReady = false;
  warnedDoneNotReady = false;
}

/** Is this D1 error "0019 is not applied yet" (no mark column)? */
function noMarks(e) {
  return /no such column/i.test(e instanceof Error ? e.message : String(e));
}

/** Writes one mark on these requests, 90 at a time (D1 allows 100 values per query). Never throws. */
async function mark(db, column, ids, value) {
  for (let i = 0; i < ids.length; i += 90) {
    const part = ids.slice(i, i + 90);
    try {
      await db.prepare(`UPDATE pay_requests SET ${column} = ? WHERE id IN (${part.map(() => '?').join(', ')})`).bind(value, ...part).run();
    } catch (e) {
      console.error('[pay-feed] could not mark', column, e instanceof Error ? e.message : 'error');
    }
  }
}

/** Reads with the marks (0019), else the old 15-minute window. -> {rows, marked} */
async function readFeed(db, marked, old) {
  try {
    return { rows: (await marked()).results || [], marked: true };
  } catch (e) {
    if (!noMarks(e)) throw e;
    return { rows: (await old()).results || [], marked: false };
  }
}

/**
 * R-1368 (A-13): the requests that may ring a phone. When the only way to pay is a TEST page of the payment company (no gym UPI
 * ID), the desk is trying it out and no money can move: it is not read, so no phone gets "please pay". It gets no mark, so it
 * goes by itself when the gym's UPI ID or a live link comes later. With the gym's UPI ID it can really be paid: it goes.
 */
const CAN_PAY = "(upi <> '' OR mode = 'live' OR (provider = '' AND created_at <= ?))";

/** The items for hq_fee_request_notes from D1 rows. PURE. */
export function feeItems(rows) {
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const id = String((r && r.id) || '');
    const gymId = String((r && r.gym_id) || '');
    const rosterId = String((r && r.member_id) || '');
    if (!/^pr_[A-Za-z0-9_-]{4,60}$/.test(id) || !/^[0-9a-f-]{36}$/i.test(gymId) || !rosterId || rosterId.length > 64) continue;
    out.push({ id, gymId, rosterId, label: String((r && r.label) || '').slice(0, 120) });
  }
  return out;
}

/**
 * Hand the new fee requests to the gym server. Never throws. Uses at most 2 outside calls (one D1 read, one
 * server call). -> { skipped } | { fees, notes }
 */
export async function feedFeeRequests(env, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (!env || !env.WEB || !env.SUPABASE_URL || !env.SUPABASE_HQ_KEY) return { skipped: 'off' };
  let rows;
  let marked;
  try {
    ({ rows, marked } = await readFeed(
      env.WEB,
      () =>
        env.WEB.prepare(
          `SELECT id, gym_id, member_id, label, created_at FROM pay_requests
            WHERE kind = 'fee' AND status = 'open' AND member_id <> '' AND fee_fed_at = '' AND created_at >= ?
              AND ${CAN_PAY}
            ORDER BY created_at LIMIT ${MAX_ITEMS}`,
        )
          .bind(new Date(now - MARKED_WINDOW_MS).toISOString(), new Date(now - LINK_WAIT_MS).toISOString())
          .all(),
      () =>
        env.WEB.prepare(
          `SELECT id, gym_id, member_id, label FROM pay_requests
            WHERE kind = 'fee' AND status = 'open' AND member_id <> '' AND created_at >= ?
              AND ${CAN_PAY}
            ORDER BY created_at LIMIT ${MAX_ITEMS}`,
        )
          .bind(new Date(now - FEED_WINDOW_MS).toISOString(), new Date(now - LINK_WAIT_MS).toISOString())
          .all(),
    ));
  } catch (e) {
    console.warn('[pay-feed] could not read the fee requests', e instanceof Error ? e.message : 'error');
    return { skipped: 'd1' };
  }
  for (const [id, at] of handed) if (at < now - FEED_WINDOW_MS) handed.delete(id);
  const readable = feeItems(rows);
  let items = readable.filter((it) => !handed.has(it.id));
  if (marked) {
    const good = new Set(readable.map((it) => it.id));
    const lateBefore = new Date(now - LATE_NOTE_MS).toISOString();
    const late = new Set(rows.filter((r) => good.has(r.id) && !handed.has(r.id) && String(r.created_at) < lateBefore).map((r) => r.id));
    await mark(env.WEB, 'fee_fed_at', rows.map((r) => String(r.id)).filter((id) => !good.has(id)), 'skipped');
    await mark(env.WEB, 'fee_fed_at', [...late], 'late');
    items = items.filter((it) => !late.has(it.id));
  }
  if (!items.length) return { fees: 0, notes: 0 };
  try {
    const r = await rpc(env, 'hq_fee_request_notes', { p_items: items }, { fetchImpl });
    for (const it of items) handed.set(it.id, now);
    if (marked) await mark(env.WEB, 'fee_fed_at', items.map((it) => it.id), new Date(now).toISOString());
    const notes = Number(r && r.notes) || 0;
    console.log('[pay-feed] fee requests handed', items.length, 'notes', notes);
    return { fees: items.length, notes };
  } catch (e) {
    if (e && e.code === 'NOT_READY') {
      if (!warnedNotReady) console.warn('[pay-feed] the gym server has no hq_fee_request_notes yet (migration 0073 not applied)');
      warnedNotReady = true;
      return { skipped: 'not-ready' };
    }
    console.error('[pay-feed] could not hand the fee requests', e instanceof Error ? e.message : 'error');
    return { skipped: 'error' };
  }
}

/**
 * R-1312: what the gym server needs to count this payment: the plan, the amount and the time. Only a fee with no receipt
 * yet; {} when one of them is missing or broken (the alert goes without them). PURE.
 */
function waitingFields(r) {
  if (r.kind !== 'fee' || String(r.recorded_at || '') !== '') return {};
  const membershipId = String(r.ref || '');
  const paidP = r.paid_p;
  const at = Date.parse(String(r.paid_at || ''));
  // Plain letters only: one broken id would make the gym server refuse the whole hand.
  if (!/^[\x21-\x7e]{1,64}$/.test(membershipId) || !Number.isSafeInteger(paidP) || paidP <= 0 || !Number.isFinite(at)) return {};
  return { membershipId, paidP, paidAt: new Date(at).toISOString() };
}

/** The items for hq_paid_alerts from D1 rows. PURE. */
export function paidItems(rows) {
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const id = String((r && r.id) || '');
    const gymId = String((r && r.gym_id) || '');
    const kind = String((r && r.kind) || '');
    if (!/^pr_[A-Za-z0-9_-]{4,60}$/.test(id) || !/^[0-9a-f-]{36}$/i.test(gymId) || !['fee', 'shop'].includes(kind)) continue;
    const rosterId = String((r && r.member_id) || '').slice(0, 64);
    const appMember = String((r && r.app_member) || '');
    out.push({
      id,
      gymId,
      kind,
      rosterId,
      appMember: /^[0-9a-f-]{36}$/i.test(appMember) ? appMember : '',
      label: String((r && r.label) || '').slice(0, 120),
      ...waitingFields(r),
    });
  }
  return out;
}

/**
 * Hand what members paid online in the last FEED_WINDOW_MS to the gym's alerts. Never throws. At most 2 outside
 * calls (one D1 read, one server call). -> { skipped } | { paid, alerts }
 */
export async function feedPaidOnline(env, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (!env || !env.WEB || !env.SUPABASE_URL || !env.SUPABASE_HQ_KEY) return { skipped: 'off' };
  let rows;
  let marked;
  const paidSql = (extra) =>
    `SELECT id, gym_id, kind, member_id, app_member, label, ref, paid_p, paid_at, recorded_at FROM pay_requests
      WHERE status = 'paid' AND provider <> '' AND mode = 'live' ${extra} AND paid_at >= ?
      ORDER BY paid_at LIMIT ${MAX_ITEMS}`;
  try {
    ({ rows, marked } = await readFeed(
      env.WEB,
      () => env.WEB.prepare(paidSql("AND paid_fed_at = ''")).bind(new Date(now - MARKED_WINDOW_MS).toISOString()).all(),
      () => env.WEB.prepare(paidSql('')).bind(new Date(now - FEED_WINDOW_MS).toISOString()).all(),
    ));
  } catch (e) {
    console.warn('[pay-feed] could not read the online payments', e instanceof Error ? e.message : 'error');
    return { skipped: 'd1' };
  }
  for (const [id, at] of handedPaid) if (at < now - FEED_WINDOW_MS) handedPaid.delete(id);
  const readablePaid = paidItems(rows);
  const items = readablePaid.filter((it) => !handedPaid.has(it.id));
  if (marked) {
    const good = new Set(readablePaid.map((it) => it.id));
    await mark(env.WEB, 'paid_fed_at', rows.map((r) => String(r.id)).filter((id) => !good.has(id)), 'skipped');
  }
  if (!items.length) return { paid: 0, alerts: 0 };
  try {
    const r = await rpc(env, 'hq_paid_alerts', { p_items: items }, { fetchImpl });
    // R-1312: a payment whose row was not written goes again in the next minute (the alert's tag stops a second alert).
    const failed = new Set(Array.isArray(r && r.rowsFailed) ? r.rowsFailed : []);
    const good = items.filter((it) => !failed.has(it.id) || !(Date.parse(it.paidAt) >= now - WAITING_MS)).map((it) => it.id);
    if (failed.size) console.warn('[pay-feed] waiting payments not written on the gym server:', failed.size);
    for (const id of good) handedPaid.set(id, now);
    if (marked) await mark(env.WEB, 'paid_fed_at', good, new Date(now).toISOString());
    const alerts = Number(r && r.alerts) || 0;
    console.log('[pay-feed] online payments handed', items.length, 'alerts', alerts);
    return { paid: items.length, alerts };
  } catch (e) {
    if (e && e.code === 'NOT_READY') {
      if (!warnedPaidNotReady) console.warn('[pay-feed] the gym server has no hq_paid_alerts yet (migration 0075 not applied)');
      warnedPaidNotReady = true;
      return { skipped: 'not-ready' };
    }
    console.error('[pay-feed] could not hand the online payments', e instanceof Error ? e.message : 'error');
    return { skipped: 'error' };
  }
}

/**
 * R-1312: say to the gym server which handed payments have their receipt (saved by the panel, or "I saved it"), so the money
 * is not counted beside the receipt. Each request one time (mark 'done', written only after a good answer). A payment that
 * was never handed is left alone. Never throws. At most 2 outside calls. -> { skipped } | { done }
 */
export async function feedPaidDone(env, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (!env || !env.WEB || !env.SUPABASE_URL || !env.SUPABASE_HQ_KEY) return { skipped: 'off' };
  // paid_fed_at is a time here ('2026-...'); '', 'skipped', 'before-0019' and 'done' are outside the two limits. The limits
  // also let D1 use its index (0019): without them each minute would read every paid fee of every gym.
  const from = new Date(now - DONE_WINDOW_MS).toISOString();
  let ids;
  try {
    const { results } = await env.WEB.prepare(
      `SELECT id FROM pay_requests
        WHERE status = 'paid' AND paid_fed_at >= ? AND paid_fed_at < ':' AND paid_at >= ?
          AND kind = 'fee' AND mode = 'live' AND recorded_at <> ''
        ORDER BY paid_at LIMIT ${MAX_ITEMS}`,
    )
      .bind(from, from)
      .all();
    ids = (results || []).map((r) => String(r.id));
  } catch (e) {
    console.warn('[pay-feed] could not read the saved receipts', e instanceof Error ? e.message : 'error');
    return { skipped: 'd1' };
  }
  if (!ids.length) return { done: 0 };
  try {
    await rpc(env, 'hq_paid_done', { p_ids: ids }, { fetchImpl });
    await mark(env.WEB, 'paid_fed_at', ids, 'done');
    console.log('[pay-feed] saved receipts said', ids.length);
    return { done: ids.length };
  } catch (e) {
    if (e && e.code === 'NOT_READY') {
      if (!warnedDoneNotReady) console.warn('[pay-feed] the gym server has no hq_paid_done yet (migration 0210 not applied)');
      warnedDoneNotReady = true;
      return { skipped: 'not-ready' };
    }
    console.error('[pay-feed] could not say the saved receipts', e instanceof Error ? e.message : 'error');
    return { skipped: 'error' };
  }
}

/** Server calls a feed result used (D1 reads are not outside calls). PURE. */
export function feedCalls(result) {
  if (!result) return 0;
  if (result.skipped === 'error' || result.skipped === 'not-ready') return 1;
  return Number(result.fees || result.paid || result.done) > 0 ? 1 : 0;
}
