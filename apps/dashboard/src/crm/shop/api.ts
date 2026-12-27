/**
 * The owner's calls to the cloud shop — thin wrappers over the Supabase RPCs in
 * `supabase/migrations/0002_shop.sql`. Every call carries the owner key; the
 * database checks it before anything else. Errors are thrown as-is (a Postgres
 * message such as BAD_KEY) and turned into plain words by `errorWords`.
 */

import { parseGymBrand, type GymBrand, type HeadingStyle } from '@forgeai/theme';

import { isDemoLocked } from '../../lib/demoLock';
import { demoServer } from '../../lib/demoServerSlot';
import { supabase } from '../../lib/supabase';
import {
  appMemberFromRow,
  orderFromRow,
  productFromRow,
  type AppMember,
  type Order,
  type OrderStatus,
  type Product,
  type SavePayload,
} from './logic';

import { sentFromRow, sentFromRows, type MessageDraft, type SentMessage } from './messages';
import { marksFromAnswer, type MarkKind, type MessageMark } from '../logic/messageMarks';
import { isNoSuchFunction } from '../logic/workoutOffer';
import { reminderPayload, remindersFromAnswer, type ReminderSettings, type RemindersAnswer } from '../logic/autoReminders';
import {
  giveFromAnswer,
  offerFromRow,
  offersFromAnswer,
  undoFromAnswer,
  type CheckedDraft,
  type GiveAnswer,
  type OffersAnswer,
  type WorkoutOffer,
} from '../logic/workoutOffer';

type Row = Record<string, unknown>;

/** Give up on a call after this long — a hung request must not freeze a button. */
const TIMEOUT_MS = 15_000;

export async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  // R-540: the demo gym's calls are answered by its pretend server in this page (lib/demoLock.ts); nothing leaves it.
  const demo = isDemoLocked() ? demoServer() : null;
  if (demo) return (await demo.answer(fn, args)) as T;
  let timer: number | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error('timed out')), TIMEOUT_MS);
  });
  try {
    const res = await Promise.race([supabase.rpc(fn, args), timeout]);
    if (res.error) throw res.error;
    return res.data as T;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * R-946: a write that carries the screen's once-only id (lib/onceId.ts) as p_once, so a retry after a lost answer
 * saves nothing twice (supabase 0139/0140). A server without that twin answers "no such function", which ran nothing:
 * the call is then sent once more without the id, as before. No id = the plain call.
 */
export async function callOnce<T>(fn: string, args: Record<string, unknown>, once?: string | null): Promise<T> {
  if (!once) return call<T>(fn, args);
  try {
    return await call<T>(fn, { ...args, p_once: once });
  } catch (e) {
    if (!isNoSuchFunction(e)) throw e;
    return call<T>(fn, args);
  }
}

export interface CloudGymInfo {
  gymId: string;
  name: string;
  joinCode: string;
  /** Gym branding (0005): null when the gym has none, or the server predates branding. */
  brand?: GymBrand | null;
}

export async function startDemoGym(name: string): Promise<CloudGymInfo & { ownerKey: string }> {
  const r = await call<Row>('demo_start_gym', { p_name: name });
  return {
    gymId: String(r.gymId),
    name: String(r.name),
    joinCode: String(r.joinCode),
    ownerKey: String(r.ownerKey),
  };
}

/**
 * R-653 (supabase 0120): "Start demo" marks the gym it just made as a demo gym, so MettleUp HQ never counts it as a
 * real gym. Not for "Turn on the member app" (a real gym). Best effort: a server before 0120 has no such call.
 */
export async function markDemoGym(key: string): Promise<void> {
  try {
    await call<Row>('owner_mark_demo_gym', { p_key: key });
  } catch (e) {
    // The demo still works without the mark; only HQ's list shows it as a gym.
    console.warn('[shop] could not mark the demo gym', e);
  }
}

/**
 * F484 (supabase 0177): a private link to one receipt for the number it is sent to. The answer as it comes: {ok, ticket,
 * endsOn} or {error}; ui/useReceiptLink.ts reads it. The ticket is a secret: never log it.
 */
export function ownerReceiptLink(key: string, paymentId: string, phone: string): Promise<unknown> {
  return call('owner_receipt_link', { p_key: key, p_payment: paymentId, p_phone: phone });
}

export async function ownerGym(key: string): Promise<CloudGymInfo> {
  const r = await call<Row>('owner_gym', { p_key: key });
  return { gymId: String(r.gymId), name: String(r.name), joinCode: String(r.joinCode), brand: parseGymBrand(r.brand) };
}

/**
 * Gym branding: save the gym's whole look (owner_set_brand, 0005). Nulls clear; all nulls and
 * 'normal' are MettleUp's own look. Members get it on their next app launch (new members at once).
 */
export async function setBrand(
  key: string,
  args: { p_accent: string | null; p_bg: string | null; p_logo_url: string | null; p_heading: HeadingStyle },
): Promise<GymBrand | null> {
  const r = await call<Row>('owner_set_brand', { p_key: key, ...args });
  return parseGymBrand(r.brand);
}

export async function renameGym(key: string, name: string): Promise<CloudGymInfo> {
  const r = await call<Row>('owner_rename_gym', { p_key: key, p_name: name });
  return { gymId: String(r.gymId), name: String(r.name), joinCode: String(r.joinCode) };
}

export async function listProducts(key: string): Promise<Product[]> {
  const rows = await call<Row[]>('owner_products', { p_key: key });
  return (rows ?? []).map(productFromRow);
}

export async function saveProduct(key: string, p: SavePayload, once?: string | null): Promise<Product> {
  const r = await callOnce<Row>('owner_save_product', { p_key: key, p }, once);
  return productFromRow(r);
}

export async function deleteProduct(key: string, productId: string): Promise<void> {
  await call<null>('owner_delete_product', { p_key: key, p_product: productId });
}

export async function listOrders(key: string): Promise<Order[]> {
  const rows = await call<Row[]>('owner_orders', { p_key: key });
  return (rows ?? []).map(orderFromRow);
}

export async function setOrderStatus(key: string, orderId: string, status: OrderStatus): Promise<Order> {
  const r = await call<Row>('owner_set_order_status', { p_key: key, p_order: orderId, p_status: status });
  return orderFromRow(r);
}

export async function listAppMembers(key: string): Promise<AppMember[]> {
  const rows = await call<Row[]>('owner_app_members', { p_key: key });
  return (rows ?? []).map(appMemberFromRow);
}

/**
 * R-914 (0146): the owner removes the older of a "Possible duplicate" pair (it leaves the gym; nothing moves), or keeps
 * both. Refusals come back as the server's word (OWNER_ONLY, NOT_QUIET, DIFFERENT, NOT_FOUND, GONE, NOT_A_REPEAT).
 */
export async function appMemberTwin(key: string, olderId: string, newerId: string, action: 'remove' | 'keep'): Promise<void> {
  await call<unknown>('owner_app_member_twin', { p_key: key, p_older: olderId, p_newer: newerId, p_action: action });
}

// ---------------------------------------------------------------- "Remove test member" (0132, R-915)

/**
 * True only for the OWNER of the owner's test gym (gyms.owner_test_gym). False for a real gym, the front desk, a
 * trainer, the demo gym, and a server without 0132 (PGRST202): the button then stays hidden.
 */
export async function testGymStatus(key: string): Promise<boolean> {
  try {
    return (await call<boolean>('owner_test_gym_status', { p_key: key })) === true;
  } catch (e) {
    console.warn('[ForgeErr] test gym status not read; the remove button stays hidden', e);
    return false;
  }
}

/** Who to remove: their list id (member page), or their app member id ("Joined in the app"), or an enquiry id. */
export type RemoveTarget = { memberId: string } | { appMemberId: string } | { enquiryId: string };

export interface RemoveAnswer {
  version: number | null;
  removed: { appLinks: number; records: number; alerts: number; orders: number };
}

/**
 * Removes one person completely (test gyms only). Throws NOT_TEST_GYM / OWNER_ONLY / NOT_FOUND / ... as-is.
 * `sure` (F476, supabase 0175): the owner typed REMOVE. Sent only when true, so a server before 0175 still answers.
 */
export async function removeTestMember(key: string, target: RemoveTarget, sure = false): Promise<RemoveAnswer> {
  const r = await call<Row>('owner_remove_test_member', {
    p_key: key,
    p_member: 'memberId' in target ? target.memberId : null,
    p_app_member: 'appMemberId' in target ? target.appMemberId : null,
    p_enquiry: 'enquiryId' in target ? target.enquiryId : null,
    ...(sure ? { p_sure: true } : {}),
  });
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const removed = (r?.removed ?? {}) as Row;
  return {
    version: typeof r?.version === 'number' ? r.version : null,
    removed: { appLinks: n(removed.appLinks), records: n(removed.records), alerts: n(removed.alerts), orders: n(removed.orders) },
  };
}

/**
 * F395 "Start as a new member" (supabase 0165): removed as removeTestMember, plus the app accounts reset and the
 * codes of those kept (STAFF, PLUS, REAL_GYM, OTHER_MEMBER, OLDER). `again`: a second tap after a lost answer got
 * the first answer back (nothing more was deleted).
 */
export interface StartFreshAnswer extends RemoveAnswer {
  accounts: { reset: number; kept: string[] };
  again: boolean;
}

/** Reads a stored or live 0165 answer. PURE (exported for the tests). */
export function readStartFreshAnswer(r: Row | null | undefined): StartFreshAnswer {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const removed = (r?.removed ?? {}) as Row;
  const accounts = (r?.accounts ?? {}) as Row;
  const kept = Array.isArray(accounts.kept) ? accounts.kept.filter((k): k is string => typeof k === 'string') : [];
  return {
    version: typeof r?.version === 'number' ? r.version : null,
    removed: { appLinks: n(removed.appLinks), records: n(removed.records), alerts: n(removed.alerts), orders: n(removed.orders) },
    accounts: { reset: n(accounts.reset), kept },
    again: r?.again === true,
  };
}

/**
 * Starts one test member again as new (Crispy Curves only). Throws NOT_TEST_GYM / OWNER_ONLY / NOT_FOUND / ... as-is.
 * `sure`: as removeTestMember.
 */
export async function startTestMemberFresh(key: string, target: RemoveTarget, sure = false): Promise<StartFreshAnswer> {
  const r = await call<Row>('owner_start_test_member_fresh', {
    p_key: key,
    p_member: 'memberId' in target ? target.memberId : null,
    p_app_member: 'appMemberId' in target ? target.appMemberId : null,
    p_enquiry: 'enquiryId' in target ? target.enquiryId : null,
    ...(sure ? { p_sure: true } : {}),
  });
  return readStartFreshAnswer(r);
}

// ---------------------------------------------------------------- gym messages (0008)

/**
 * Send one message to every app member of the gym, or (0025) only to `to` (app member ids) and/or
 * at `sendAt` (an ISO time). The two new keys go only when set, so an older server still answers
 * the four-argument call. Throws OFFER_TODAY / OFFER_WEEK / TOO_MANY / NO_ONE / BAD_TIME.
 */
export async function sendMessage(
  key: string,
  d: MessageDraft,
  opts: { to?: readonly string[] | null; sendAt?: string | null; once?: string | null } = {},
): Promise<SentMessage> {
  const args: Record<string, unknown> = { p_key: key, p_kind: d.kind, p_title: d.title.trim(), p_body: d.body.trim() };
  if (opts.to) args.p_to = [...opts.to];
  if (opts.sendAt) args.p_send_at = opts.sendAt;
  // R-946: the once-only twin (0140) has no defaults, so it is sent every argument. A server without 0140 gets the
  // call exactly as before (no p_once, and no empty p_to / p_send_at: a server before 0025 has neither argument).
  let r: Row;
  if (!opts.once) r = await call<Row>('owner_send_message', args);
  else {
    try {
      r = await call<Row>('owner_send_message', { p_to: null, p_send_at: null, ...args, p_once: opts.once });
    } catch (e) {
      if (!isNoSuchFunction(e)) throw e;
      r = await call<Row>('owner_send_message', args);
    }
  }
  const m = sentFromRow(r);
  if (!m) throw new Error('UNKNOWN');
  return m;
}

// ---------------------------------------------------------------- the workout offer (0025)

/** The gym's offers and their members (owner and front desk). Throws PGRST202 on a server without 0025. */
export async function listOffers(key: string): Promise<OffersAnswer> {
  return offersFromAnswer(await call<unknown>('owner_offers', { p_key: key }));
}

/** Start an offer (no id), or change a running one's giving mode / last day to join (with id). Owner only. */
export async function saveOffer(
  key: string,
  offer: Partial<CheckedDraft> & { id?: string },
): Promise<WorkoutOffer> {
  const o = offerFromRow(await call<unknown>('owner_save_offer', { p_key: key, p_offer: offer }));
  if (!o) throw new Error('UNKNOWN');
  return o;
}

/** Stop an offer: nobody new joins; members in it keep their window. Owner only. */
export async function stopOffer(key: string, offerId: string): Promise<WorkoutOffer> {
  const o = offerFromRow(await call<unknown>('owner_stop_offer', { p_key: key, p_offer: offerId }));
  if (!o) throw new Error('UNKNOWN');
  return o;
}

/** The desk's one tap: give an earned reward (owner and front desk). */
export async function giveReward(key: string, offerId: string, rosterId: string): Promise<GiveAnswer> {
  const r = giveFromAnswer(await call<unknown>('staff_give_reward', { p_key: key, p_offer: offerId, p_roster: rosterId }));
  if (!r) throw new Error('UNKNOWN');
  return r;
}

/**
 * R-1369 (0222): the desk gave this reward by hand already: mark it, and add no day. `days` null takes such a mark back.
 */
export async function markRewardByHand(key: string, offerId: string, rosterId: string, days: number | null): Promise<void> {
  await call<unknown>('staff_reward_by_hand', { p_key: key, p_offer: offerId, p_roster: rosterId, p_days: days, p_undo: days === null });
}

/** The owner takes a reward back (while the plan still ends where the reward put it). */
export async function undoReward(key: string, offerId: string, rosterId: string): Promise<{ endsOn: string }> {
  const r = undoFromAnswer(await call<unknown>('owner_undo_reward', { p_key: key, p_offer: offerId, p_roster: rosterId }));
  if (!r) throw new Error('UNKNOWN');
  return r;
}

// ---------------------------------------------------------------- automatic reminders (0029, R-86)

/** The owner's switches (owner and front desk read). Throws PGRST202 on a server without 0029. */
export async function getAutoReminders(key: string): Promise<RemindersAnswer> {
  return remindersFromAnswer(await call<unknown>('owner_auto_reminders', { p_key: key }));
}

/** Save every switch and its days. Owner only (the desk gets OWNER_ONLY). */
export async function saveAutoReminders(key: string, settings: ReminderSettings): Promise<RemindersAnswer> {
  return remindersFromAnswer(await call<unknown>('owner_save_auto_reminders', { p_key: key, p_settings: reminderPayload(settings) }));
}

// ---------------------------------------------------------------- who opened WhatsApp (0196, R-1199)

/** The newest "opened WhatsApp" line of each member, 3 days back. Throws PGRST202 on a server without 0196. */
export async function listMessageMarks(key: string): Promise<MessageMark[]> {
  return marksFromAnswer(await call<unknown>('desk_message_marks', { p_key: key }));
}

/**
 * Write one line down; the same `once` twice writes it once. False: the server does not keep it (the member is not on
 * its list yet, or 3,000 lines in 24 hours).
 */
export async function markMessage(key: string, m: { memberId: string; kind: MarkKind; once: string; agoS: number }): Promise<boolean> {
  const r = await call<Row | null>('desk_mark_message', { p_key: key, p_member: m.memberId, p_kind: m.kind, p_once: m.once, p_ago_s: m.agoS });
  return r?.ok !== false;
}

/** The Sent list, newest first, with how many members have seen each. */
export async function listMessages(key: string): Promise<SentMessage[]> {
  return sentFromRows(await call<unknown>('owner_messages', { p_key: key }));
}

/** Take a sent message back out of every member's inbox. */
export async function withdrawMessage(key: string, messageId: string): Promise<void> {
  await call<null>('owner_withdraw_message', { p_key: key, p_message: messageId });
}

/** Add (or with a negative delta, take away) stock on the cloud — never an absolute number. */
export async function addStock(
  key: string,
  productId: string,
  optionId: string | null,
  delta: number,
  once?: string | null,
): Promise<Product> {
  const r = await callOnce<Row>(
    'owner_add_stock',
    { p_key: key, p_product: productId, p_option: optionId, p_delta: delta },
    once,
  );
  return productFromRow(r);
}

/** Show or hide a product in the app without touching anything else on it. */
export async function setProductActive(key: string, productId: string, active: boolean): Promise<Product> {
  const r = await call<Row>('owner_set_product_active', { p_key: key, p_product: productId, p_active: active });
  return productFromRow(r);
}

/** A one-time upload ticket (48 hex, 15 minutes): the folder a new photo goes into. */
export async function photoTicket(key: string): Promise<string> {
  const t = await call<string>('owner_photo_ticket', { p_key: key });
  return String(t);
}

/** Point a product at a photo (null removes it). No CHANGED check: only the photo moves. */
export async function setProductPhoto(key: string, productId: string, url: string | null): Promise<Product> {
  const r = await call<Row>('owner_set_product_photo', { p_key: key, p_product: productId, p_url: url });
  return productFromRow(r);
}

/**
 * R-1367 (0220): the ids of the people on the gym's list whom the server knows: they use the MettleUp app, were measured, have
 * a door number, a trainer and so on. "Undo this import" keeps them. Owner only. Never an empty list by mistake: an answer
 * that cannot be read is an error, and a server without 0220 answers PGRST202.
 */
export async function peopleInUse(key: string): Promise<ReadonlySet<string>> {
  const r = await call<{ ids?: unknown } | null>('owner_people_in_use', { p_key: key });
  if (!Array.isArray(r?.ids)) throw new Error('UNKNOWN');
  return new Set(r.ids.filter((id): id is string => typeof id === 'string'));
}
