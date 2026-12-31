/**
 * MettleUp HQ (#51, migration 0028): the gym owner's "MettleUp access" list and the button that lets
 * MettleUp support look at the gym's records for one hour. The owner always sees every time MettleUp support
 * opened the records (either door), what was looked at, and every other MettleUp action on the gym
 * (paused, new sign-in code, signed out everywhere; with 0221 also payments, delete requests, AI limits and the gym's web page).
 * Nobody can hide or delete these lines.
 * Reads and changes made without support access are not in this list, and the card says so (R-1250).
 * Server: owner_hq_access / owner_hq_grant / owner_hq_end (owner only; a front-desk key gets OWNER_ONLY).
 */

import { trialFromRow, type GymTrial } from '../logic/trial';
import { call } from '../shop/api';

export type HqStatus = 'trial' | 'active' | 'suspended' | null;

export interface HqLook {
  at: string;
  what: string;
  rows: number;
}

export interface HqGrant {
  grantId: string;
  openedBy: 'gym' | 'hq';
  openedByName: string;
  reasonKind: string;
  reason: string;
  startsAt: string;
  endsAt: string;
  endedEarly: boolean;
  open: boolean;
  looked: HqLook[];
}

export interface HqAction {
  at: string;
  action: string;
  reason: string | null;
}

export interface HqAccess {
  status: HqStatus;
  grants: HqGrant[];
  actions: HqAction[];
  /** The free trial and plan (0030, R-97); null before 0030 is applied. */
  trial: GymTrial | null;
}

type Row = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const rowsOf = (v: unknown): Row[] => (Array.isArray(v) ? v.filter((x): x is Row => !!x && typeof x === 'object') : []);

/** The server's answer, checked field by field (anything odd is dropped, never shown raw). PURE. */
export function hqAccessFromRow(raw: unknown): HqAccess {
  const r = raw && typeof raw === 'object' ? (raw as Row) : {};
  const status = r.status === 'trial' || r.status === 'active' || r.status === 'suspended' ? r.status : null;
  const grants = rowsOf(r.grants)
    .filter((g) => str(g.startsAt) && str(g.endsAt))
    .map((g) => ({
      grantId: str(g.grantId),
      openedBy: g.openedBy === 'hq' ? ('hq' as const) : ('gym' as const),
      openedByName: str(g.openedByName),
      reasonKind: str(g.reasonKind),
      reason: str(g.reason),
      startsAt: str(g.startsAt),
      endsAt: str(g.endsAt),
      endedEarly: g.endedEarly === true,
      open: g.open === true,
      looked: rowsOf(g.looked).map((l) => ({ at: str(l.at), what: str(l.what), rows: typeof l.rows === 'number' ? l.rows : 0 })),
    }));
  const actions = rowsOf(r.actions)
    .filter((a) => str(a.at) && str(a.action))
    .map((a) => ({ at: str(a.at), action: str(a.action), reason: str(a.reason) || null }));
  return { status, grants, actions, trial: trialFromRow(r.trial) };
}

const IST = 'Asia/Kolkata';

const yearOf = (d: Date): string => d.toLocaleDateString('en-GB', { timeZone: IST, year: 'numeric' });

/** "23 Oct, 14:05" in India time, "23 Oct 2025, 14:05" when it is not this year. */
export function dayTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const year = yearOf(d) === yearOf(new Date()) ? {} : { year: 'numeric' as const };
  const day = d.toLocaleDateString('en-IN', { timeZone: IST, day: 'numeric', month: 'short', ...year });
  return `${day}, ${clock(iso)}`;
}

/** "14:05" in India time; midnight is 00:00. PURE. */
export function clock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { timeZone: IST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

const WHAT: Record<string, string> = {
  member: 'members',
  plan: 'plans',
  membership: 'memberships',
  payment: 'receipts',
  visit: 'check-ins',
  order: 'shop orders',
  staff: 'staff list',
  access_log: 'sign-in history',
};

const REASON: Record<string, string> = {
  gym_asked: 'you asked MettleUp support to look',
  leak: 'a suspected data leak',
  legal: 'a legal demand',
  erase: 'a member asked MettleUp to erase their details',
  locked_out: 'the owner was locked out',
  other: 'other',
};

/** What was looked at, in words: "members and receipts". PURE. */
export function lookedWords(looked: readonly HqLook[]): string {
  const kinds = [...new Set(looked.map((l) => WHAT[l.what] ?? 'records'))];
  if (kinds.length <= 1) return kinds[0] ?? '';
  return `${kinds.slice(0, -1).join(', ')} and ${kinds[kinds.length - 1]}`;
}

/**
 * One line of the owner's list, for example "MettleUp support viewed your members and receipts on
 * 23 Oct, 14:05-14:35. Reason: you asked MettleUp support to look." PURE.
 */
export function grantLine(g: HqGrant): string {
  const who = g.openedBy === 'gym' ? 'you opened it' : 'MettleUp opened it in an emergency';
  const reason = g.openedBy === 'gym' ? REASON.gym_asked : `${REASON[g.reasonKind] ?? 'other'}: ${g.reason}`;
  if (g.open) {
    const seen = g.looked.length ? ` So far MettleUp support viewed your ${lookedWords(g.looked)}.` : ' Nothing looked at yet.';
    return `Support access is open until ${clock(g.endsAt)} (${who}).${seen} Reason: ${reason}.`;
  }
  const span = `${dayTime(g.startsAt)}-${clock(g.endsAt)}`;
  if (!g.looked.length) {
    // R-1224 (F552): the owner got an alert that says "See why", so the reason is here also when nobody looked.
    const why = g.openedBy === 'hq' ? ` Reason: ${reason}.` : '';
    return `Support access was open ${span} (${who}). Nothing was looked at.${why}`;
  }
  const first = g.looked[0].at;
  const last = g.looked[g.looked.length - 1].at;
  return `MettleUp support viewed your ${lookedWords(g.looked)} on ${dayTime(first)}-${clock(last)} (${who}). Reason: ${reason}.`;
}

const ACTION: Record<string, string> = {
  approve_gym: 'MettleUp checked and approved your gym',
  suspend_gym: 'MettleUp paused your gym',
  restore_gym: 'MettleUp switched your gym back on',
  reset_owner_signin: 'MettleUp made a new sign-in code for the owner and cleared the old PIN, after a call with your gym',
  support_signin_code: 'MettleUp support made a new sign-in code for the owner. The code works once and ends after 30 minutes. If nobody at your gym asked for it, tell us in Help and feedback',
  restore_owner: 'MettleUp brought back an owner who was removed, after a call with your gym',
  sign_out_gym: 'MettleUp signed every phone and computer of your gym out',
  create_gym: 'MettleUp set up your gym',
  ai_limit_set: 'MettleUp changed your daily AI matches',
  set_trial: 'MettleUp changed the end of your free trial',
  set_plan: 'MettleUp updated your plan',
  // R-1368 (0221): these changes were made before also, and the list did not name them.
  delete_request_added: 'MettleUp wrote down a request to delete your gym. If nobody at your gym asked for it, tell us in Help and feedback',
  delete_request_added_member: 'MettleUp wrote down a request to delete the details of one member. We call your gym before we do it',
  delete_request_called: 'MettleUp called your gym about the delete request',
  delete_request_reminded: 'MettleUp reminded your gym to download its data before the delete',
  delete_request_cancel: 'MettleUp closed the delete request and deleted nothing for it',
  delete_request_member_done: 'MettleUp erased the details of one member, after a call with your gym',
  confirm_payment: 'MettleUp confirmed your payment to MettleUp',
  reject_payment: 'MettleUp did not confirm your payment to MettleUp',
  billing_refunded: 'MettleUp noted that your online payment to MettleUp was given back',
  billing_applied_by_hand: 'MettleUp added your online payment to your plan',
  ai_credits_added: 'MettleUp changed your AI credits',
  assist_limit_set: 'MettleUp changed the daily limit of your AI Assistant',
  hide_gym_page: 'MettleUp took down the web page of your gym',
  show_gym_page: 'MettleUp put the web page of your gym back',
  gym_page_on: 'MettleUp switched the web page of your gym on',
  gym_page_off: 'MettleUp switched the web page of your gym off',
};

/** One other MettleUp action on the gym, in words. PURE. */
export function actionLine(a: HqAction): string {
  const what = ACTION[a.action] ?? 'MettleUp made a change to your gym';
  return `${dayTime(a.at)}: ${what}.${a.reason ? ` Reason: ${a.reason}` : ''}`;
}

export interface AccessEntry {
  key: string;
  at: string;
  line: string;
}

/** Support access and other MettleUp actions in one list, newest first. */
export function accessEntries(a: HqAccess): AccessEntry[] {
  return [
    ...a.grants.map((g) => ({ key: `grant|${g.grantId}`, at: g.startsAt, line: grantLine(g) })),
    ...a.actions.map((x, i) => ({ key: `action|${i}`, at: x.at, line: actionLine(x) })),
  ].sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
}

/** Older entries can exist: the server sends at most 100 openings and 50 other actions. PURE. */
export function listIsFull(a: HqAccess): boolean {
  return a.grants.length >= 100 || a.actions.length >= 50;
}

/** The open grant, if any. PURE. */
export function openGrant(access: HqAccess): HqGrant | null {
  return access.grants.find((g) => g.open) ?? null;
}

/** A server without migration 0028 (the function is not there yet). PURE. */
export function notLiveYet(e: unknown): boolean {
  const o = e && typeof e === 'object' ? (e as { code?: unknown; message?: unknown }) : {};
  return o.code === 'PGRST202' || /could not find the function/i.test(typeof o.message === 'string' ? o.message : String(e ?? ''));
}

export async function loadHqAccess(key: string): Promise<HqAccess> {
  return hqAccessFromRow(await call<unknown>('owner_hq_access', { p_key: key }));
}

export async function letSupportLook(key: string): Promise<void> {
  await call<unknown>('owner_hq_grant', { p_key: key });
}

export async function closeSupportAccess(key: string): Promise<void> {
  await call<null>('owner_hq_end', { p_key: key });
}
