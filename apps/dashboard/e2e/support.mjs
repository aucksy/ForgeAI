// Shared steps for the admin-app journeys (UAT work package 5, 17 Oct 2026; 5b and 10 the same night).
//
// Every step taps and types on the real screen. Only three things are set by code:
//  - the clock: 17 Oct 2026, 10:00 in India (a Saturday; financial year 2026-27), unless a journey
//    picks another moment (WP10, the fixed clocks);
//  - the server: the Supabase calls are answered here, like scripts/crawl.mjs does, by a small
//    in-memory gym server (sign-in, people and their keys, the online records crm_pull / crm_push,
//    the shop's sample products), so no real server is touched and no gym is made anywhere;
//  - browser storage, only where a journey says so (two tabs, damaged storage).

import { expect, test } from '@playwright/test';

/** The fixed "now" of every journey: Saturday 17 Oct 2026, 10:00 IST. */
export const NOW = new Date('2026-10-17T10:00:00+05:30');
export const TODAY = '2026-10-17';

const DEMO_GYM = { gymId: 'g-qa', name: 'Iron Temple Fitness', joinCode: 'QA0001' };

/** The code the pretend server makes when the owner taps "Make sign-in code". */
export const SIGN_IN_CODE = '482913';

/** Wrong tries one mobile gets in 15 minutes (the server's rule, 0011); a new code clears them. */
const CODE_TRIES = 5;

/** The 12 sample products a new shop starts with (supabase/migrations/0002_shop.sql, _seed_shop). */
export const SAMPLE_PRODUCTS = [
  ['Whey protein 1 kg', 'protein', 249900, 20, 'tub'],
  ['Whey isolate 1 kg', 'protein', 379900, 6, 'tub'],
  ['Mass gainer 3 kg', 'protein', 289900, 5, 'pouch'],
  ['Protein bars, box of 12', 'protein', 119900, 15, 'barbox'],
  ['Pre-workout 300 g', 'preworkout', 179900, 11, 'jar'],
  ['Creatine monohydrate 250 g', 'creatine', 89900, 18, 'jar'],
  ['Shaker bottle 700 ml', 'gear', 39900, 25, 'shaker'],
  ['Lifting gloves', 'gear', 69900, 11, 'gloves'],
  ['Gym towel', 'gear', 29900, 30, 'towel'],
  ['Gym T-shirt', 'clothing', 59900, 18, 'tshirt'],
  ['Electrolyte drink 500 ml', 'drinks', 6000, 40, 'bottle'],
  ['Black coffee, cold brew', 'drinks', 9000, 20, 'bottle'],
];

/** A server refusal, answered the way PostgREST does (400 with the message). */
export class Refusal extends Error {}

/** A function this server does not have (PostgREST: 404, code PGRST202), e.g. before 0025. */
export class NoSuchFunction extends Error {}

/** The counts that every look of the panel reads: each one stands here (scripts/ci/e2e_lint.py, rule 6). */
export const COUNT_FNS = ['owner_talk_count', 'owner_question_count'];

/** #41 (0031): the branch calls. A FakeServer alone is a server before 0031; e2e/branchNet.mjs answers them. */
export const BRANCH_FNS = [
  'owner_branches', 'owner_add_branch', 'owner_open_branch', 'owner_rename_group',
  'branch_find_visitor', 'branch_check_in_visitor', 'branch_visitors', 'branch_undo_visitor',
];

/** R-1188 (0193): known devices. Always on: a page load calls the first and the fourth by itself. */
export const KNOWN_DEVICE_FNS = ['staff_remember_browser', 'staff_ask_new_pin', 'staff_new_pin_state', 'staff_new_pin_asks', 'staff_answer_new_pin'];

/** #38 (0033): the terms calls, answered only when `termsServer` is on. */
const TERMS_FNS = ['owner_terms', 'owner_accept_terms'];

/** R-506 (0076): alerts with the admin app closed. */
export const WEB_PUSH_FNS = [
  'owner_save_web_push', 'owner_clear_web_push', 'owner_web_push_on', 'owner_alert_settings', 'owner_save_alert_settings',
  'owner_save_stopped_alert', 'owner_stopped_new', // F658 (0230); stopped-alert.spec.mjs answers them
];
/** R-578 (0095): "Send a test alert". Not on the pretend server by default (like the live server today). */
export const TEST_ALERT_FNS = ['owner_send_test_alert', 'owner_test_alert'];
/** R-604: the bell's to-do list (0098); not on the live server yet, so a server without it is the default. */
export const ALERT_INBOX_FNS = ['owner_alert_list', 'owner_alerts_read', 'owner_alert_opened', 'owner_alert_remove'];

/** R-117 (0034): the PIN calls, answered only when `pinServer` is on. */
const PIN_FNS = ['staff_set_pin', 'staff_pin_status'];

/** R-120 (0035): measurements taken by the trainer and diet plans, answered only when `bodyServer` is on. */
const BODY_FNS = [
  'owner_member_measurements', 'owner_save_measurement', 'owner_delete_measurement',
  'owner_diet_plans', 'owner_save_diet_plan', 'owner_withdraw_diet_plan',
];
/** R-124 (0036): the gym's opening hours, answered only when `timingsServer` is on. */
const TIMINGS_FNS = ['owner_gym_timings', 'owner_save_gym_timings'];
/** F221: the gym's spot for check-in by location, answered only when `spotServer` is on. */
const SPOT_FNS = ['owner_checkin_spot', 'owner_save_checkin_spot', 'owner_set_checkin_spot_on'];
/** F147 (0056): the Settings card's count. The friends' enquiries come through crm_pull like any record. */
const FRIEND_FNS = ['owner_friend_summary'];
/** F103 step 2 (0059, NOT APPLIED): entry machines, answered only when `entryServer` is on. */
const ENTRY_FNS = ['owner_entry_machines', 'owner_add_entry_machine', 'owner_remove_entry_machine', 'owner_set_machine_numbers', 'owner_queue_machine_commands'];
/** F105 (0065, NOT APPLIED): trainer pages and personal-training bookings, answered only when `scheduleServer` is on. */
const SCHEDULE_FNS = ['owner_trainer_schedule', 'owner_save_trainer_profile', 'owner_book_pt', 'owner_cancel_pt'];
/** T79 (0060, NOT APPLIED): Pay MettleUp, answered only when `payServer` is on. */
const PAY_FNS = ['owner_pay_mettleup', 'owner_report_mettleup_payment'];
/** F484 (0177): a receipt's private link, answered only when `receiptLinks` is on. */
const RECEIPT_LINK_FNS = ['owner_receipt_link'];
const TAPE = ['neck', 'shoulders', 'chest', 'arm', 'forearm', 'waist', 'hips', 'thigh', 'calf'];

/** #49 step 2 (0025): the calls only a server with the workout offer answers. */
const OFFER_FNS = ['owner_offers', 'owner_save_offer', 'owner_stop_offer', 'staff_give_reward', 'owner_undo_reward', 'staff_reward_by_hand'];

/** F687 (0242): ready messages in the app. This server never has them, so each older test proves the page of before; app-notice.server.mjs answers them. */
const NOTICE_FNS = ['desk_notice_look', 'desk_notice_send', 'desk_notice_marks'];
/** R-86 (0029): the calls only a server with automatic reminders answers. */
const REMINDER_FNS = ['owner_auto_reminders', 'owner_save_auto_reminders'];
/** 0029's check: the cases with a number, and their ranges [min, max, most]. */
const REMINDER_NUMBERS = { plan_ends_soon: [1, 30, 3], plan_ended: [1, 60, 3], offer_ending: [1, 14, 1], pt_low: [1, 5, 1], miss_you: [5, 60, 1], fee_due: [-7, 30, 4] }; // R-893 (0126): fee_due counts from the pay-by day
const REMINDER_KEYS = ['plan_ends_soon', 'plan_ends_today', 'plan_ended', 'fee_due', 'birthday', 'welcome', 'offer_reward', 'offer_ending', 'offer_near', 'pt_low', 'miss_you', 'anniversary'];

/** 'YYYY-MM-DD' + n days. */
export function plusDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * A pretend server, shared by every phone (browser context) attached to it. Holds an online gym's
 * records the way crm_pull / crm_push do (a version number; a push built on an old version is
 * refused with STALE), the people who may sign in, their codes and their signed-in KEYS (one per
 * device), and the old owner key a shop is turned on with. A call with a key that was signed out,
 * removed or retired is refused with BAD_KEY, as the real server does.
 */
export class FakeServer {
  /** `offline`: function names whose calls never reach the server (no internet). */
  constructor({ offline = [] } = {}) {
    this.offline = new Set(offline);
    /** fn -> how many calls get through before the internet drops for that function. */
    this.dropAfter = new Map();
    this.passed = new Map();
    this.version = 0;
    /** key `${k}:${id}` -> { k, id, d, x, ver } */
    this.records = new Map();
    this.gym = { gymId: 'g-online', name: '', joinCode: 'QA0002', createdAt: NOW.toISOString() };
    /** The shop's gym (demo_start_gym: the demo, or a shop turned on), with its sample products. */
    this.shopGym = { ...DEMO_GYM };
    /** R-495: the gym's look (owner_set_brand, 0005), as owner_gym answers it; null = none. */
    this.brand = null;
    this.products = [];
    /** phone -> { staffId, name, phone, role, code, lastSeenAt } */
    this.people = new Map();
    /** R-653 (0122): every Change number call, in order ({ staffId, phone }). */
    this.phoneChanges = [];
    /** session key -> staffId: one per signed-in device. */
    this.sessions = new Map();
    /** Old owner keys (a shop turned on before sign-in) that still open the gym. */
    this.ownerKeys = new Set();
    this.retiredKeys = new Set();
    /** Keys that stopped working -> their person (for staff_key_status, 0022); removed people. */
    this.deadKeys = new Map();
    this.removedStaff = new Set();
    this.keySeq = 0;
    /** mobile -> wrong sign-in tries (cleared by a new code or a sign-in). */
    this.misses = new Map();
    this.calls = [];
    /** Every call with its arguments, for checks after a journey. */
    this.log = [];
    this.pushes = [];
    /** Messages sent to app members (owner_send_message), newest first. */
    this.messages = [];
    /** Members who joined the gym in the MettleUp app (owner_app_members rows). None by default. */
    this.appMembers = [];
    /**
     * R-653 (0121): mobile -> the "Which gym?" list. A right PIN for such a mobile answers PICK_GYM to staff_sign_in;
     * staff_sign_in_gym (the picked gym) signs in as before and records the pick in `this.picked`.
     */
    this.pickGyms = new Map();
    this.picked = [];
    /**
     * #49 step 2: does this server have 0025 (the workout offer, group and timed messages)? Off by
     * default: the calls answer PGRST202 like a server before 0025, so the older journeys see the
     * panel exactly as before.
     */
    this.offerServer = false;
    this.offers = [];
    /** offer members: { offerId, rosterId, joinedOn, windowEndsOn, counted, deskDays, appDays, ... } */
    this.offerMembers = [];
    /** #51 (0027/0028): the gym's status as MettleUp HQ set it, its support-access windows and HQ actions. */
    /**
     * R-86: does this server have 0029 (automatic reminders)? Off by default, like a server before
     * it: the calls answer PGRST202. `autoReminders`: the owner's saved switches (null = none).
     */
    this.reminderServer = false;
    this.autoReminders = null;
    this.hqStatus = 'active';
    /** A server that answers but cannot save now (busy, broken): what waits on the device keeps waiting. Not a pause of MettleUp. */
    this.savesNothing = false;
    this.hqGrants = [];
    this.hqActions = [];
    /** R-97 (0030): the gym's free trial { startsAt, endsAt, plan, billing, paidUntil }; undefined = a server before 0030. */
    this.hqTrial = undefined;
    /**
     * #38: does this server have 0033 (terms acceptance)? Off by default (PGRST202), so the older
     * journeys never see the "Before you go on" card. `terms`: what was accepted, null = nothing.
     */
    this.termsServer = false;
    this.terms = null;
    /**
     * R-117: does this server have 0034 (each person's own PIN)? Off by default, like a server before
     * it: gym_create_online with a PIN and the PIN calls answer PGRST202, and a sign-in reply has no
     * `via` / `hasPin`, so the older journeys never see the "Set your own PIN" prompt.
     */
    this.pinServer = false;
    /** session key -> 'pin' | 'code' (how that device signed in; 0034's gym_sessions.via). */
    this.sessionVia = new Map();
    /**
     * R-120: does this server have 0035 (measurements taken by the trainer, diet plans)? Off by
     * default: its calls answer PGRST202 like a server before it.
     */
    this.bodyServer = false;
    /** 0035's gym_body_measurements rows and gym_diet_plans rows. */
    this.measures = [];
    this.diets = [];
    this.bodySeq = 0;
    /** R-124: does this server have 0036 (gym timings)? Off by default (PGRST202, like a server before it). */
    this.timingsServer = false;
    /** 0036's gym_timings row: {hours, updatedByName, updatedAt}, or null. */
    this.timings = null;
    /** F221: does this server have check-in by location? Off by default (PGRST202, like a server before it). */
    this.spotServer = false;
    /** The saved spot { lat, lng, on, savedAt } or null; `spotBranches`: the gym has more than one branch. */
    this.spot = null;
    this.spotBranches = false;
    /** F147: does this server have 0056 (bring a friend)? Off by default (PGRST202, like a server before it). */
    this.friendServer = false;
    /** 0056 gym_friend_invites: how many members opened their invite. */
    this.friendLinks = 0;
    /** F103 step 2: does this server have 0059 (entry machines)? Off by default (PGRST202, like the live server today). */
    this.entryServer = false;
    /** 0058 entry_machines rows as 0059 owner_entry_machines answers them (tests set lastSeenAt, refusedToday...). */
    this.entryMachines = [];
    /** 0058 entry_machine_members: member id -> machine number. */
    this.entryNumbers = new Map();
    /** 0058 entry_machine_commands: {machineId, command, status}. */
    this.entryQueue = [];
    /** F105: does this server have 0065 (trainer pages, bookings)? Off by default (PGRST202, like the live server today). */
    this.scheduleServer = false;
    /** 0050 gym_trainers as 0065 answers them: {id, name} (tests add them; a person's staffId may be one). */
    this.ptTrainers = [];
    /** 0065 gym_trainer_profiles: trainer id -> {teaches, hours, photo}. */
    this.ptProfiles = new Map();
    /** 0050 gym_trainer_members: list member id -> trainer id. */
    this.ptAssigned = {};
    /** 0065 gym_pt_bookings: {id, trainerId, memberId, day, start, length, byName, requestId, cancelled}. */
    this.ptBookings = [];
    /** T79: does this server have 0060 (Pay MettleUp)? Off by default (PGRST202, like the live server today). */
    this.payServer = false;
    /** 0060 platform_payment_details as owner_pay_mettleup sends it (null = not set). Fake values only. */
    this.payTo = null;
    /** R-1313 (0211): true = an extra branch (half price), false = the first or only one; undefined = a server without 0211. */
    this.halfPrice = undefined;
    /** 0060 mettleup_payments of this gym, newest first. */
    this.mettlePayments = [];
    /**
     * F484: does this server have 0177 (a receipt's private link)? Off by default (PGRST202, like a server before it), so
     * every older journey sends the plain message. `receiptLinkError`: the answer a test wants instead of a link: one of
     * 0177's codes ('TOO_MANY', 'NO_MEMBER' ...), or 'FAULT' for a server that breaks. null = its real rules.
     */
    this.receiptLinks = false;
    this.receiptLinkError = null;
    /** The links it made, in order: { ticket, paymentId, phone, endsOn }. */
    this.madeLinks = [];
    /**
     * R-1188 (0193): known devices. `browser`: 'auto' = the server's rule (this browser keeps a mark, and only this
     * person signed in with it); 'known' or 'unknown' = the next asks are answered that way whatever the mark says.
     */
    this.browser = 'auto';
    /** mark of a browser -> the staffIds who signed in with it. */
    this.marks = new Map();
    /** Every ask for a new PIN that waits or waited, oldest first (see askNewPin). */
    this.newPins = [];
    /** Every call of staff_ask_new_pin, in order (its arguments). */
    this.newPinCalls = [];
    /** The server's own clock (ms) for the new PINs; a test moves it with clockOn / clockAt. */
    this.clock = NOW.getTime();
    /** When a number with too many wrong tries may come back (ms); null = the answer does not say. */
    this.tooManyUntil = null;
  }

  /** R-1188: move the server's clock on by `ms`, or to a moment (ISO with +05:30). The pages keep their own clock. */
  clockOn(ms) {
    this.clock += ms;
  }

  clockAt(iso) {
    this.clock = new Date(iso).getTime();
  }

  /** 0193 _new_pin_starts_at: 24 hours later, and only between 10:00 and 20:00 in India. */
  newPinStartsAt(asked) {
    const IST = 330 * 60_000;
    const DAY = 86_400_000;
    const local = asked + DAY + IST;
    const day = Math.floor(local / DAY) * DAY;
    const hour = (local - day) / 3_600_000;
    if (hour < 10) return day + 10 * 3_600_000 - IST;
    if (hour >= 20) return day + DAY + 10 * 3_600_000 - IST;
    return asked + DAY;
  }

  /** The state of one ask at the server's time: waiting, ready, started, stopped or over. */
  newPinState(row) {
    if (row.state === 'started' || row.state === 'stopped') return row.state;
    if (row.state !== 'waiting' || this.clock >= row.endsAt) return 'over';
    return this.clock >= row.startsAt ? 'ready' : 'waiting';
  }

  /** Close every open ask of one login: 'stopped' or 'replaced'. */
  closeNewPins(staffId, state) {
    for (const r of this.newPins) if (r.staffId === staffId && r.state === 'waiting') r.state = state;
  }

  /** 0193 _new_pin_start: the new PIN works; every other sign-in of this login ends, but `keep`. */
  startNewPin(p, pin, { row = null, keep = null, newNumber = null } = {}) {
    if (newNumber) {
      this.people.delete(p.phone);
      Object.assign(p, { phone: newNumber, phoneWaiting: null });
      this.people.set(newNumber, p);
    }
    if (row) row.state = 'started';
    this.closeNewPins(p.staffId, 'replaced');
    Object.assign(p, { pin, pinTries: 0, pinLocked: false, code: null });
    this.misses.delete(p.phone);
    for (const [k, id] of [...this.sessions]) if (id === p.staffId && k !== keep) this.endSession(k);
  }

  /** A sign-in with the digits of an ask that is open or ended; null when no ask has them. */
  newPinTry(phone, digits) {
    const row = this.newPins.findLast((r) => r.state === 'waiting' && r.phone === phone && r.pin === digits);
    const p = row ? this.personById(row.staffId) : null;
    if (!p) return null;
    const state = this.newPinState(row);
    if (state === 'over') return { error: 'PIN_OVER', role: p.role };
    if (state === 'waiting') {
      return { error: 'PIN_WAITS', startsAt: new Date(row.startsAt).toISOString(), endsAt: new Date(row.endsAt).toISOString(), hasOldPin: Boolean(p.pin), role: p.role };
    }
    this.startNewPin(p, digits, { row, newNumber: row.newNumber });
    return { person: p };
  }

  /** MettleUp helped this owner after a call (0193 hq_reset_owner_signin): everything of his login ends; a new code. */
  helpOwner(staffId) {
    const p = this.personById(staffId);
    for (const [k, id] of [...this.sessions]) if (id === staffId) this.endSession(k);
    for (const people of this.marks.values()) people.delete(staffId);
    this.closeNewPins(staffId, 'stopped');
    Object.assign(p, { pin: null, pinTries: 0, pinLocked: false, code: SIGN_IN_CODE, phoneWaiting: null });
    this.misses.delete(p.phone);
    return p.code;
  }

  /** The five calls of 0193. */
  knownDevices(fn, args) {
    const iso = (ms) => new Date(ms).toISOString();
    if (fn === 'staff_remember_browser') {
      const p = this.anyone(args.p_key);
      if (!p.staffId) return { mark: null };
      const mark = this.marks.has(args.p_mark) ? args.p_mark : (this.marks.size + 1).toString(16).padStart(64, 'b');
      if (!this.marks.has(mark)) this.marks.set(mark, new Set());
      this.marks.get(mark).add(p.staffId);
      return { mark };
    }
    if (fn === 'staff_ask_new_pin') {
      this.newPinCalls.push(args);
      const phone = String(args.p_proof ?? '').split('.')[2];
      const bad = this.pinProblem(args.p_pin, phone);
      if (bad) return { error: bad };
      const p = this.people.get(phone) ?? [...this.people.values()].find((x) => x.phoneWaiting === phone);
      if (!p) return { error: 'NO_PERSON' };
      const choices = this.pickGyms.get(phone);
      if (choices && !args.p_gym) return { error: 'PICK_GYM', gyms: choices };
      const newNumber = p.phone === phone ? null : phone;
      const by = this.marks.get(args.p_mark);
      const known = this.browser === 'auto' ? Boolean(by?.has(p.staffId) && by.size === 1) : this.browser === 'known';
      if (known) {
        this.startNewPin(p, args.p_pin, { newNumber });
        return { ok: true, now: true, people: 1 };
      }
      this.closeNewPins(p.staffId, 'replaced');
      const n = this.newPins.length + 1;
      const startsAt = this.newPinStartsAt(this.clock);
      const row = {
        waitId: `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`, waitKey: n.toString(16).padStart(64, 'a'),
        staffId: p.staffId, phone, pin: args.p_pin, device: args.p_device ?? 'Browser', newNumber,
        askedAt: this.clock, startsAt, endsAt: startsAt + 48 * 3_600_000, state: 'waiting',
      };
      this.newPins.push(row);
      return { ok: true, now: false, waitKey: row.waitKey, startsAt: iso(startsAt), endsAt: iso(row.endsAt), hasOldPin: Boolean(p.pin), role: p.role };
    }
    if (fn === 'staff_new_pin_state') {
      const row = this.newPins.find((r) => r.waitKey === args.p_wait_key);
      const p = row ? this.personById(row.staffId) : null;
      if (!row || !p) return { state: 'over' };
      return { state: this.newPinState(row), startsAt: iso(row.startsAt), endsAt: iso(row.endsAt), hasOldPin: Boolean(p.pin), role: p.role };
    }
    const me = this.anyone(args.p_key);
    const mine = (r) => r.staffId === me.staffId || me.role === 'owner';
    if (fn === 'staff_new_pin_asks') {
      return this.newPins
        .filter((r) => mine(r) && ['waiting', 'ready'].includes(this.newPinState(r)) && this.personById(r.staffId))
        .reverse()
        .map((r) => {
          const p = this.personById(r.staffId);
          return {
            waitId: r.waitId, name: p.name, me: r.staffId === me.staffId, device: r.device, askedAt: iso(r.askedAt), startsAt: iso(r.startsAt), endsAt: iso(r.endsAt),
            ready: this.newPinState(r) === 'ready', newNumberEnds: r.newNumber ? r.newNumber.slice(-2) : null, role: p.role, hasOldPin: Boolean(p.pin),
          };
        });
    }
    // staff_answer_new_pin
    const row = this.newPins.find((r) => r.waitId === args.p_wait && mine(r));
    if (!row) return { error: 'GONE' };
    if (!['waiting', 'ready'].includes(this.newPinState(row))) return { ok: false, state: this.newPinState(row) };
    const p = this.personById(row.staffId);
    if (!p) return { error: 'NO_PERSON' };
    if (args.p_yes === true) {
      this.startNewPin(p, row.pin, { row, keep: args.p_key, newNumber: row.newNumber });
      return { ok: true, state: 'started' };
    }
    row.state = 'stopped';
    if (row.newNumber) p.phoneWaiting = null;
    return { ok: true, state: 'stopped' };
  }

  /** 0035 _roster_member_ok: a live member record of this gym. */
  rosterMember(id) {
    const r = this.records.get(`member:${id}`);
    if (!r || r.x) throw new Refusal('NO_MEMBER');
    return r;
  }

  /** 0035 _measure_clean (the same ranges and codes). */
  cleanMeasure(p) {
    if (!p || typeof p !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(String(p.date ?? '')) || p.date > TODAY) throw new Refusal('BAD_DATE');
    const n01 = (v, lo, hi) => {
      if (v == null) return null;
      if (typeof v !== 'number') throw new Refusal('INVALID');
      const r = Math.round(v * 10) / 10;
      if (r < lo || r > hi) throw new Refusal('INVALID');
      return r;
    };
    const tape = {};
    for (const [k, v] of Object.entries(p.tape ?? {})) {
      if (!TAPE.includes(k)) throw new Refusal('INVALID');
      if (v != null) tape[k] = n01(v, 5, 300);
    }
    const out = { date: p.date, weightKg: n01(p.weightKg, 20, 350), bodyFat: n01(p.bodyFat, 2, 75), tape, note: p.note ? String(p.note).trim() || null : null };
    if (out.weightKg == null && out.bodyFat == null && Object.keys(tape).length === 0) throw new Refusal('EMPTY');
    return out;
  }

  /** 0035 _diet_clean, in short. */
  cleanDiet(p) {
    const title = String(p?.title ?? '').trim();
    if (!title || title.length > 80 || !Array.isArray(p.meals) || p.meals.length < 1 || p.meals.length > 10) throw new Refusal('INVALID');
    if (p.kcal != null && (p.kcal < 800 || p.kcal > 6000)) throw new Refusal('INVALID');
    if (p.proteinG != null && (p.proteinG < 20 || p.proteinG > 400)) throw new Refusal('INVALID');
    const meals = p.meals.map((m) => {
      const items = (m.items ?? []).map((i) => String(i).trim()).filter(Boolean);
      if (!String(m.name ?? '').trim() || items.length === 0) throw new Refusal('INVALID');
      return { name: String(m.name).trim(), time: m.time ? String(m.time).trim() : null, items };
    });
    const a = p.assign ?? {};
    if (!Array.isArray(a.memberIds) || !Array.isArray(a.planIds)) throw new Refusal('INVALID');
    return { title, goal: p.goal ?? null, kcal: p.kcal ?? null, proteinG: p.proteinG ?? null, meals, notes: p.notes ?? null,
      assign: { memberIds: [...new Set(a.memberIds)], planIds: [...new Set(a.planIds)] } };
  }

  /**
   * A member joins the running offer in the app and has `counted` workouts matched by the register
   * (what member_join_offer and member_offer_days would leave on the real server).
   */
  joinOffer(rosterId, counted = 0) {
    const o = this.offers.find((x) => x.stoppedAt === null);
    if (!o) throw new Error('no running offer');
    const m = {
      offerId: o.id,
      rosterId,
      joinedOn: TODAY,
      windowEndsOn: plusDays(TODAY, o.windowDays - 1),
      counted,
      deskDays: counted,
      appDays: 0,
      left: false,
      earnedAt: counted >= o.workouts ? NOW.toISOString() : null,
      givenAt: null,
      givenAuto: null,
      givenByName: null,
      givenDays: null,
      oldEnd: null,
      newEnd: null,
      undoneAt: null,
      undoneByName: null,
    };
    this.offerMembers.push(m);
    return m;
  }

  /** The owner of an old owner key (the demo's shop), or a signed-in owner; OWNER_ONLY for the desk. */
  ownerLike(key) {
    if (this.ownerKeys.has(key)) return { staffId: null, name: 'Owner (old owner key)', role: 'owner' };
    return this.ownerOnly(key);
  }

  /** A person by key for a desk-or-owner call (an old owner key is the owner). */
  anyone(key) {
    if (this.ownerKeys.has(key)) return { staffId: null, name: 'Owner (old owner key)', role: 'owner' };
    return this.who(key);
  }

  /** owner_terms' answer (0033). */
  termsJson(canAccept) {
    const t = this.terms;
    return { acceptedVersion: t ? t.version : null, acceptedAt: t ? t.at : null, acceptedByName: t ? t.by : null, how: t ? t.how : null, canAccept };
  }

  /** owner_auto_reminders' answer (0029). */
  remindersJson(canEdit) {
    const r = this.autoReminders;
    return { settings: r ? r.settings : null, updatedAt: r ? r.updatedAt : null, updatedByName: r ? r.updatedByName : null, canEdit };
  }

  offerJson(o) {
    const ms = this.offerMembers.filter((m) => m.offerId === o.id);
    return {
      ...o,
      open: o.stoppedAt === null && o.startsOn <= TODAY && o.joinUntil >= TODAY,
      joined: ms.length,
      inNow: ms.filter((m) => !m.left && !m.earnedAt && m.windowEndsOn >= TODAY).length,
      ready: ms.filter((m) => m.earnedAt && !m.givenAt && !m.undoneAt).length,
      given: ms.filter((m) => m.givenAt).length,
    };
  }

  /** 0025's _offer_give: the member's gym plan that ends last moves `rewardDays` later, with a note. */
  giveReward(o, m, by, auto) {
    if (m.givenAt) return { ok: true, alreadyGiven: true, days: m.givenDays, oldEnd: m.oldEnd, newEnd: m.newEnd, version: this.version };
    if (!m.earnedAt) throw new Refusal('NOT_EARNED');
    const plan = [...this.records.values()]
      .filter((r) => r.k === 'membership' && !r.x && r.d.memberId === m.rosterId && r.d.cancelled !== true && !(Number(r.d.ptSessions) > 0) && r.d.endsOn >= TODAY)
      .sort((a, b) => (a.d.endsOn < b.d.endsOn ? 1 : -1))[0];
    if (!plan) throw new Refusal('NO_PLAN');
    const oldEnd = plan.d.endsOn;
    const newEnd = plusDays(oldEnd, o.rewardDays);
    const line = `+${o.rewardDays} days (Reward - Workout offer): ${oldEnd} -> ${newEnd}`;
    this.version += 1;
    plan.d = { ...plan.d, endsOn: newEnd, notes: plan.d.notes ? `${plan.d.notes}\n${line}` : line, updatedAt: NOW.getTime() };
    plan.ver = this.version;
    Object.assign(m, { givenAt: NOW.toISOString(), givenAuto: auto, givenByName: by, givenDays: o.rewardDays, oldEnd, newEnd, undoneAt: null, undoneByName: null, membershipId: plan.id });
    return { ok: true, alreadyGiven: false, days: o.rewardDays, oldEnd, newEnd, membershipId: plan.id, version: this.version };
  }

  /** The internet goes off for `fn` after `n` more calls get through (n = 0: at once). */
  dropAfterCalls(fn, n) {
    this.dropAfter.set(fn, n);
    this.passed.set(fn, 0);
  }

  /** R-55: no internet at all (every call fails as the browser's offline mode would). */
  disconnect() {
    this.allOffline = true;
  }

  /** The internet is back for every function. */
  reconnect() {
    this.allOffline = false;
    this.offline.clear();
    this.dropAfter.clear();
  }

  /** A person the owner added, with the sign-in code they were given (and, 0034, their PIN). */
  addPerson({ name, phone, role, code, pin = null }) {
    const staffId = `s-${role}-${phone}`;
    this.people.set(phone, { staffId, name, phone, role, code, lastSeenAt: null, pin, pinTries: 0, pinLocked: false });
    return staffId;
  }

  /** 0034's _pin_problem. */
  pinProblem(pin, phone) {
    if (!/^\d{6}$/.test(String(pin ?? ''))) return 'BAD_PIN';
    if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'WEAK_PIN';
    if (String(phone).slice(-6) === pin) return 'WEAK_PIN';
    return null;
  }

  personById(staffId) {
    return [...this.people.values()].find((p) => p.staffId === staffId) ?? null;
  }

  /** Devices signed in as this person right now. */
  devices(staffId) {
    return [...this.sessions.values()].filter((id) => id === staffId).length;
  }

  newKey(prefix) {
    this.keySeq += 1;
    return `${prefix}-${this.keySeq}-`.padEnd(48, 'k');
  }

  signedIn(person) {
    const sessionKey = this.newKey(person.role);
    this.sessions.set(sessionKey, person.staffId);
    person.lastSeenAt = NOW.toISOString();
    return {
      gymId: this.gym.gymId,
      name: this.gym.name,
      joinCode: this.gym.joinCode,
      sessionKey,
      person: { staffId: person.staffId, name: person.name, phone: person.phone, role: person.role },
    };
  }

  /** 0034: a sign-in reply that says how the device came in and whether a PIN exists. */
  signedInVia(person, via) {
    const out = this.signedIn(person);
    if (!this.pinServer) return out;
    this.sessionVia.set(out.sessionKey, via);
    return { ...out, via, hasPin: Boolean(person.pin) };
  }

  /** A device's key stops working (kept, so staff_key_status can say why). */
  endSession(key) {
    const id = this.sessions.get(key);
    if (id) this.deadKeys.set(key, id);
    this.sessions.delete(key);
  }

  /** The person a session key belongs to; BAD_KEY when it no longer opens the gym. */
  who(key) {
    const staffId = this.sessions.get(key);
    const p = staffId ? this.personById(staffId) : null;
    if (!p) throw new Refusal('BAD_KEY');
    return p;
  }

  /** Any live key: a session, or an old owner key. */
  checkKey(key) {
    if (this.sessions.has(key) && this.personById(this.sessions.get(key))) return;
    if (this.ownerKeys.has(key)) return;
    throw new Refusal('BAD_KEY');
  }

  ownerOnly(key) {
    const p = this.who(key);
    if (p.role !== 'owner') throw new Refusal('OWNER_ONLY');
    return p;
  }

  answer(fn, args) {
    this.calls.push(fn);
    this.log.push({ fn, args });
    // Every call but the doors in (and the demo) carries this device's key.
    if (typeof args.p_key === 'string' && !['staff_sign_in', 'staff_sign_in_gym', 'gym_create_online', 'staff_key_status'].includes(fn)) this.checkKey(args.p_key);
    // A server before 0025 has neither the offer calls nor owner_send_message's two new arguments.
    if (!this.offerServer && (OFFER_FNS.includes(fn) || (fn === 'owner_send_message' && ('p_to' in args || 'p_send_at' in args)))) {
      // R-946: marked, so a journey can count only the calls the server took (the app then resends the old call).
      this.log[this.log.length - 1].refused = 'PGRST202';
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (!this.bodyServer && BODY_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (!this.spotServer && SPOT_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (!this.friendServer && FRIEND_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (!this.payServer && PAY_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (!this.receiptLinks && RECEIPT_LINK_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (!this.scheduleServer && SCHEDULE_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (!this.entryServer && ENTRY_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (!this.timingsServer && TIMINGS_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (NOTICE_FNS.includes(fn)) throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    if (!this.reminderServer && REMINDER_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    // R-506: a server before 0075 / 0076 (the live server today) has no alerts list and no alerts with the app closed;
    // alerts-uat.spec.mjs answers them itself.
    if (fn === 'owner_alerts' || WEB_PUSH_FNS.includes(fn) || TEST_ALERT_FNS.includes(fn) || ALERT_INBOX_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    // TF-622: a gym without Questions (0053) and Member messages (0069), as it always was here. installTalk, installQuestions
    // and today-calm.seed.mjs answer them themselves. No answer at all is a failed look: "Could not refresh" (R-1415).
    if (COUNT_FNS.includes(fn)) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (BRANCH_FNS.includes(fn) || (!this.termsServer && TERMS_FNS.includes(fn))) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    // A server before 0034 has neither the PIN calls nor gym_create_online's p_pin.
    if (!this.pinServer && (PIN_FNS.includes(fn) || (fn === 'gym_create_online' && 'p_pin' in args))) {
      throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    }
    if (KNOWN_DEVICE_FNS.includes(fn)) return this.knownDevices(fn, args);
    switch (fn) {
      case 'demo_start_gym': {
        // The demo, or "Turn on the shop" for a gym kept in this browser: a gym with a code, the
        // 12 sample products, and an owner key.
        const ownerKey = this.newKey('owner-key');
        this.ownerKeys.add(ownerKey);
        this.shopGym = { ...DEMO_GYM, name: String(args.p_name || DEMO_GYM.name).slice(0, 60) };
        this.products = SAMPLE_PRODUCTS.map(([name, category, price, stock, art], i) => ({
          product_id: `p-${i + 1}`,
          name,
          category,
          description: '',
          price_p: price,
          option_name: null,
          options: [],
          stock,
          active: true,
          art_kind: art,
          art_tint: '#E8661F',
          sort: i + 1,
          updated_at: NOW.toISOString(),
          image_url: null,
        }));
        return { ...this.shopGym, ownerKey };
      }
      case 'owner_gym':
        if (this.sessions.has(args.p_key)) return { gymId: this.gym.gymId, name: this.gym.name, joinCode: this.gym.joinCode, brand: this.brand };
        return { ...this.shopGym, brand: this.brand };
      case 'owner_set_brand': {
        // 0005: all nulls and 'normal' clear the look.
        const none = args.p_accent == null && args.p_bg == null && args.p_logo_url == null && (args.p_heading ?? 'normal') === 'normal';
        this.brand = none
          ? null
          : { accent: args.p_accent ?? null, bg: args.p_bg ?? null, logoUrl: args.p_logo_url ?? null, heading: args.p_heading ?? 'normal', updatedAt: NOW.toISOString() };
        return { brand: this.brand };
      }
      case 'owner_rename_gym':
        this.shopGym.name = String(args.p_name);
        return this.shopGym;
      case 'owner_products':
        return this.products;
      case 'owner_set_product_active': {
        const p = this.products.find((x) => x.product_id === args.p_product);
        if (!p) throw new Refusal('GONE');
        p.active = args.p_active;
        return p;
      }
      case 'gym_create_online': {
        // 0034: a PIN that is sent must be a good one.
        if (args.p_pin) {
          const bad = this.pinProblem(args.p_pin, args.p_phone);
          if (bad) throw new Refusal(bad);
        }
        this.gym.name = args.p_gym_name;
        const staffId = this.addPerson({ name: args.p_name, phone: args.p_phone, role: 'owner', code: null, pin: args.p_pin ?? null });
        // 0033: the box ticked at "Create my gym" is kept with the gym.
        if (this.termsServer && args.p_terms_version) {
          this.terms = { version: args.p_terms_version, at: NOW.toISOString(), by: args.p_name, how: 'create' };
        }
        return this.signedIn(this.people.get(args.p_phone) ?? { staffId });
      }
      case 'owner_pay_mettleup': {
        this.ownerOnly(args.p_key);
        return {
          ok: true, payTo: this.payTo, gymName: this.gym.name, gymCode: this.gym.joinCode,
          plan: null, billing: null, paidUntil: null, trialEndsAt: '2027-01-17T04:30:00Z', halfPrice: this.halfPrice,
          payments: this.mettlePayments.map((p) => ({ ...p })),
        };
      }
      case 'owner_report_mettleup_payment': {
        this.ownerOnly(args.p_key);
        const prices = { 'starter/monthly': 99900, 'starter/yearly': 999000, 'pro/monthly': 149900, 'pro/yearly': 1499000 };
        const list = prices[`${args.p_plan}/${args.p_billing}`];
        const price = this.halfPrice ? Math.floor(list / 200) * 100 : list;
        const ref = String(args.p_reference ?? '').replace(/[\s-]/g, '').toUpperCase();
        if (!price) throw new Refusal('BAD_PLAN');
        if (!/^[A-Z0-9]{6,30}$/.test(ref)) throw new Refusal('BAD_REFERENCE');
        if (!(args.p_amount_paise >= 100)) throw new Refusal('BAD_AMOUNT');
        if (!this.payTo) throw new Refusal('NOT_OPEN');
        if (this.mettlePayments.some((p) => p.reference === ref && p.status !== 'rejected')) throw new Refusal('DUPLICATE_REFERENCE');
        const row = {
          id: `pay-${this.mettlePayments.length + 1}`, plan: args.p_plan, billing: args.p_billing, pricePaise: price,
          amountPaise: args.p_amount_paise, reference: ref, method: args.p_method, status: 'pending',
          reportedAt: NOW.toISOString(), decidedAt: null, rejectReason: null, paidUntil: null,
        };
        this.mettlePayments.unshift(row);
        return row;
      }
      // ---- F105 (0065): trainer pages and personal-training bookings, with 0065's rules.
      case 'owner_trainer_schedule': {
        const p = this.anyone(args.p_key);
        const mon = String(args.p_week);
        const sun = plusDays(mon, 6);
        const ahead = {};
        for (const b of this.ptBookings) {
          if (b.cancelled || b.day < TODAY) continue;
          ahead[b.memberId] = (ahead[b.memberId] ?? 0) + 1;
        }
        return {
          ok: true, me: p.staffId, owner: p.role === 'owner', week: mon,
          trainers: this.ptTrainers.map((t) => ({ id: t.id, name: t.name, teaches: null, hours: {}, photo: null, ...(this.ptProfiles.get(t.id) ?? {}) })),
          assigned: Object.entries(this.ptAssigned).map(([memberId, trainerId]) => ({ memberId, trainerId })),
          bookings: this.ptBookings.filter((b) => !b.cancelled && b.day >= mon && b.day <= sun).map(({ requestId, cancelled, ...b }) => ({ ...b })),
          ahead,
        };
      }
      case 'owner_save_trainer_profile': {
        const p = this.anyone(args.p_key);
        if (p.role !== 'owner' && p.staffId !== args.p_staff) throw new Refusal('OWNER_ONLY');
        if (!this.ptTrainers.some((t) => t.id === args.p_staff)) throw new Refusal('NOT_TRAINER');
        const old = this.ptProfiles.get(args.p_staff) ?? { photo: null };
        const photo = args.p_photo === null ? old.photo : args.p_photo || null;
        if (photo && !photo.startsWith('/9j/')) throw new Refusal('BAD_PHOTO');
        const row = { teaches: String(args.p_teaches ?? '').trim().slice(0, 80) || null, hours: args.p_hours ?? {}, photo };
        this.ptProfiles.set(args.p_staff, row);
        return { id: args.p_staff, ...row };
      }
      case 'owner_book_pt': {
        const p = this.anyone(args.p_key);
        const done = args.p_request && this.ptBookings.find((b) => b.requestId === args.p_request);
        if (done) return { ...done };
        if (!this.ptTrainers.some((t) => t.id === args.p_staff)) throw new Refusal('NOT_TRAINER');
        this.rosterMember(args.p_member);
        const { p_day: day, p_start: start, p_length: length } = args;
        if (![30, 45, 60, 90].includes(length) || start % 30 !== 0 || start < 300 || start + length > 1380) throw new Refusal('BAD_TIME');
        if (day < TODAY || (day === TODAY && start <= 600)) throw new Refusal('PAST');
        const live = this.ptBookings.filter((b) => !b.cancelled && b.day === day && b.start < start + length && start < b.start + b.length);
        if (live.some((b) => b.trainerId === args.p_staff)) throw new Refusal('TRAINER_BUSY');
        if (live.some((b) => b.memberId === args.p_member)) throw new Refusal('MEMBER_BUSY');
        const hours = this.ptProfiles.get(args.p_staff)?.hours ?? {};
        const dow = ((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
        if (!args.p_outside_ok && Object.keys(hours).length && !(hours[String(dow)] ?? []).some(([a, b]) => a <= start && start + length <= b)) {
          throw new Refusal('OUTSIDE_HOURS');
        }
        const b = { id: `pt-${this.ptBookings.length + 1}`, trainerId: args.p_staff, memberId: args.p_member, day, start, length, byName: p.name, requestId: args.p_request, cancelled: false };
        this.ptBookings.push(b);
        const { requestId, cancelled, ...out } = b;
        return out;
      }
      case 'owner_cancel_pt': {
        const p = this.anyone(args.p_key);
        const b = this.ptBookings.find((x) => x.id === args.p_booking && !x.cancelled);
        if (!b) throw new Refusal('NOT_FOUND');
        if (p.role !== 'owner' && (b.day < TODAY || (b.day === TODAY && b.start <= 600))) throw new Refusal('OWNER_ONLY');
        b.cancelled = true;
        return { ok: true, id: b.id };
      }
      case 'owner_entry_machines': {
        const p = this.anyone(args.p_key);
        return {
          ok: true,
          canEdit: p.role === 'owner',
          machines: this.entryMachines.map((m) => ({ ...m })),
          numbers: Object.fromEntries(this.entryNumbers),
        };
      }
      case 'owner_add_entry_machine': {
        this.ownerLike(args.p_key);
        const serial = String(args.p_serial ?? '').trim();
        if (!/^[A-Za-z0-9_-]{1,32}$/.test(serial)) throw new Refusal('BAD_SERIAL');
        if ((args.p_family ?? 'zk-adms') !== 'zk-adms') throw new Refusal('NOT_YET');
        if (this.entryMachines.some((m) => m.serial.toUpperCase() === serial.toUpperCase()) || serial.toUpperCase() === 'OTHERGYM1') {
          throw new Refusal('DUPLICATE_SERIAL');
        }
        const id = `mac-${this.entryMachines.length + 1}`;
        this.entryMachines.push({
          id, name: String(args.p_name || 'Entry machine').slice(0, 40), family: 'zk-adms', serial, firmware: 'ta',
          caps: { canHoldExpiry: false, canDisable: false, canOpenDoor: false, canEnrollRemotely: false, canFetchMissed: true },
          paused: false, lastSeenAt: null, sweptOn: null, refusedToday: 0, unknownToday: 0, lastRefused: null,
        });
        return id;
      }
      case 'owner_remove_entry_machine': {
        this.ownerLike(args.p_key);
        const before = this.entryMachines.length;
        this.entryMachines = this.entryMachines.filter((m) => m.id !== args.p_machine);
        if (this.entryMachines.length === before) throw new Refusal('NO_MACHINE');
        this.entryQueue = this.entryQueue.filter((q) => q.machineId !== args.p_machine);
        return null;
      }
      case 'owner_set_machine_numbers': {
        this.anyone(args.p_key);
        const items = Array.isArray(args.p_numbers) ? args.p_numbers : [];
        for (const { memberId, memberNo } of items) {
          if (!/^[1-9]\d{0,8}$/.test(String(memberNo))) throw new Refusal('BAD_NUMBER');
          for (const [mid, no] of this.entryNumbers) if (no === memberNo && mid !== memberId) throw new Refusal('NUMBER_TAKEN');
        }
        for (const { memberId, memberNo } of items) {
          const old = this.entryNumbers.get(memberId);
          if (old && old !== memberNo) {
            for (const m of this.entryMachines) this.entryQueue.push({ machineId: m.id, command: { type: 'remove_member', memberNo: old }, status: 'pending' });
          }
          this.entryNumbers.set(memberId, memberNo);
        }
        return items.length;
      }
      case 'owner_queue_machine_commands': {
        this.anyone(args.p_key);
        const skip = new Set();
        if (args.p_sweep_day) {
          for (const m of this.entryMachines) {
            if (!(args.p_sweep_machines ?? []).includes(m.id)) continue;
            if (m.sweptOn && m.sweptOn >= args.p_sweep_day) skip.add(m.id);
            else m.sweptOn = args.p_sweep_day;
          }
        }
        let n = 0;
        for (const it of args.p_items ?? []) {
          if (skip.has(it.machineId)) continue;
          if (!this.entryMachines.some((m) => m.id === it.machineId)) throw new Refusal('NO_MACHINE');
          this.entryQueue = this.entryQueue.filter(
            (q) => !(q.machineId === it.machineId && q.status === 'pending' && q.command.memberNo === it.command.memberNo),
          );
          this.entryQueue.push({ machineId: it.machineId, command: it.command, status: 'pending' });
          n += 1;
        }
        return n;
      }
      case 'owner_friend_summary': {
        const asked = this.rows('enquiry').filter((e) => e.referral);
        return { ok: true, links: this.friendLinks, asked: asked.length, joined: asked.filter((e) => e.status === 'joined').length };
      }
      case 'owner_terms': {
        const p = this.anyone(args.p_key);
        return this.termsJson(p.role === 'owner');
      }
      case 'owner_accept_terms': {
        const p = this.ownerLike(args.p_key);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(args.p_version))) throw new Refusal('INVALID');
        if (!this.terms || this.terms.version < args.p_version) {
          this.terms = { version: args.p_version, at: NOW.toISOString(), by: p.name, how: 'sign_in' };
        }
        return this.termsJson(true);
      }
      case 'owner_go_online': {
        // The shop's gym (held by an old owner key) gets its owner as a person, signed in here.
        this.gym = { gymId: this.shopGym.gymId, name: this.shopGym.name, joinCode: this.shopGym.joinCode, createdAt: NOW.toISOString() };
        this.addPerson({ name: args.p_name, phone: args.p_phone, role: 'owner', code: null });
        return this.signedIn(this.people.get(args.p_phone));
      }
      case 'owner_retire_key': {
        this.ownerOnly(args.p_key);
        for (const k of this.ownerKeys) this.retiredKeys.add(k);
        this.ownerKeys.clear();
        return null;
      }
      case 'staff_sign_in_gym':
      case 'staff_sign_in': {
        // R-653 (0121): a right PIN on a mobile with two gym businesses asks "Which gym?" first.
        if (fn === 'staff_sign_in_gym') this.picked.push(args.p_gym);
        const choices = this.pickGyms.get(args.p_phone);
        const who = this.people.get(args.p_phone);
        if (fn === 'staff_sign_in' && choices && this.pinServer && who?.pin && !who.pinLocked && who.pin === args.p_code) {
          return { error: 'PICK_GYM', gyms: choices };
        }
        // 0011: every miss counts per mobile; a miss never kills the code; one reply for "no code"
        // and "wrong code"; after 5 misses even the right code waits (TOO_MANY_TRIES).
        // 0034 (pinServer): the person's own PIN first (not while it is locked after 5 wrong tries),
        // then the code; every wrong try counts against the PIN too.
        const misses = this.misses.get(args.p_phone) ?? 0;
        if (misses >= CODE_TRIES) return { error: 'TOO_MANY_TRIES', ...(this.tooManyUntil === null ? {} : { lockedUntil: new Date(this.tooManyUntil).toISOString() }) };
        const p = this.people.get(args.p_phone);
        if (this.pinServer && p?.pin && !p.pinLocked && p.pin === args.p_code) {
          p.pinTries = 0;
          this.misses.delete(args.p_phone);
          return this.signedInVia(p, 'pin');
        }
        if (!p || !p.code || p.code !== args.p_code) {
          // R-1188: the digits of a new PIN that waits, may start now, or has ended: never a wrong try.
          const asked = this.newPinTry(args.p_phone, args.p_code);
          if (asked?.person) return this.signedInVia(asked.person, 'pin');
          if (asked) return asked;
          this.misses.set(args.p_phone, misses + 1);
          if (this.pinServer && p?.pin && !p.pinLocked) {
            p.pinTries += 1;
            if (p.pinTries >= 5) Object.assign(p, { pinTries: 0, pinLocked: true });
          }
          return { error: 'WRONG_CODE', triesLeft: Math.max(0, CODE_TRIES - 1 - misses) };
        }
        p.code = null;
        p.pinTries = 0;
        p.pinLocked = false;
        this.misses.delete(args.p_phone);
        return this.signedInVia(p, 'code');
      }
      case 'staff_pin_status': {
        const p = this.who(args.p_key);
        return {
          canSet: true,
          hasPin: Boolean(p.pin),
          setAt: p.pin ? NOW.toISOString() : null,
          needsCurrent: Boolean(p.pin) && this.sessionVia.get(args.p_key) !== 'code',
          lockedUntil: p.pinLocked ? new Date(NOW.getTime() + 15 * 60_000).toISOString() : null,
        };
      }
      case 'staff_set_pin': {
        const p = this.who(args.p_key);
        const bad = this.pinProblem(args.p_pin, p.phone);
        if (bad) return { error: bad };
        if (p.pin && this.sessionVia.get(args.p_key) !== 'code') {
          if (p.pinLocked) return { error: 'TOO_MANY_TRIES' };
          if (!args.p_current) return { error: 'NEED_CURRENT' };
          if (args.p_current !== p.pin) {
            p.pinTries += 1;
            if (p.pinTries >= 5) Object.assign(p, { pinTries: 0, pinLocked: true });
            return { error: 'WRONG_PIN', triesLeft: p.pinLocked ? 0 : 5 - p.pinTries };
          }
        }
        Object.assign(p, { pin: args.p_pin, pinTries: 0, pinLocked: false });
        this.closeNewPins(p.staffId, 'replaced');
        return { ok: true, hasPin: true, setAt: NOW.toISOString() };
      }
      case 'staff_sign_out':
        this.endSession(args.p_key);
        return null;
      case 'staff_me': {
        // 0010: who this key is (an old owner key has no person).
        if (this.ownerKeys.has(args.p_key)) return { gymId: this.shopGym.gymId, name: this.shopGym.name, joinCode: this.shopGym.joinCode, person: null };
        const p = this.who(args.p_key);
        return { gymId: this.gym.gymId, name: this.gym.name, joinCode: this.gym.joinCode, person: { staffId: p.staffId, name: p.name, phone: p.phone, role: p.role } };
      }
      case 'staff_key_status': {
        if (this.sessions.has(args.p_key)) return 'live';
        const id = this.deadKeys.get(args.p_key);
        if (!id) return 'unknown';
        return this.removedStaff.has(id) ? 'removed' : 'signed_out';
      }
      // #51 (0028): the owner's "MettleUp access" list and the one-hour support access.
      case 'owner_hq_access': {
        this.ownerOnly(args.p_key);
        const t = NOW.getTime();
        return {
          status: this.hqStatus,
          ...(this.hqTrial === undefined ? {} : { trial: this.hqTrial }),
          grants: this.hqGrants.map((g) => ({ ...g, open: !g.endedEarly && Date.parse(g.startsAt) <= t && Date.parse(g.endsAt) > t })).reverse(),
          actions: this.hqActions,
        };
      }
      case 'owner_hq_grant': {
        const me = this.ownerOnly(args.p_key);
        const g = {
          grantId: `grant-${this.hqGrants.length + 1}`,
          openedBy: 'gym',
          openedByName: me.name,
          reasonKind: 'gym_asked',
          reason: 'The gym asked MettleUp support to look',
          startsAt: NOW.toISOString(),
          endsAt: new Date(NOW.getTime() + 60 * 60_000).toISOString(),
          endedEarly: false,
          looked: [],
        };
        this.hqGrants.push(g);
        return { ...g, open: true };
      }
      case 'owner_hq_end': {
        this.ownerOnly(args.p_key);
        for (const g of this.hqGrants) {
          if (!g.endedEarly && Date.parse(g.endsAt) > NOW.getTime()) Object.assign(g, { endedEarly: true, endsAt: NOW.toISOString() });
        }
        return null;
      }
      case 'owner_people': {
        const me = this.ownerOnly(args.p_key);
        return [...this.people.values()].map((p) => ({
          staffId: p.staffId,
          name: p.name,
          phone: p.phone,
          role: p.role,
          me: p.staffId === me.staffId,
          devices: this.devices(p.staffId),
          lastSeenAt: p.lastSeenAt,
          codeUntil: p.code ? new Date(NOW.getTime() + 30 * 60_000).toISOString() : null,
          ...(this.pinServer
            ? { hasPin: Boolean(p.pin), pinLockedUntil: p.pinLocked ? new Date(NOW.getTime() + 15 * 60_000).toISOString() : null }
            : {}),
          // R-653 (0122): the owner's own new number while it waits for "Forgot your PIN?".
          ...(p.phoneWaiting ? { phoneWaiting: p.phoneWaiting, phoneWaitingUntil: new Date(NOW.getTime() + 7 * 86_400_000).toISOString() } : {}),
        }));
      }
      // R-653 (0122): Change number. A desk row changes now (PIN cleared, signed out); his own row waits.
      case 'owner_change_person_phone': {
        const me = this.ownerOnly(args.p_key);
        const p = this.personById(args.p_staff);
        if (!p) throw new Refusal('GONE');
        const ph = String(args.p_phone ?? '');
        if (!/^[6-9]\d{9}$/.test(ph)) throw new Refusal('BAD_PHONE');
        this.phoneChanges.push({ staffId: p.staffId, phone: ph });
        if (p.role === 'owner') {
          if (p.phone !== me.phone) throw new Refusal('OTHER_OWNER');
          if (ph === p.phone) {
            if (!p.phoneWaiting) throw new Refusal('SAME_PHONE');
            p.phoneWaiting = null;
            return { ok: true, waiting: false };
          }
          if (this.people.has(ph)) throw new Refusal('PHONE_TAKEN');
          p.phoneWaiting = ph;
          return { ok: true, waiting: true, until: new Date(NOW.getTime() + 7 * 86_400_000).toISOString() };
        }
        if (ph === p.phone) throw new Refusal('SAME_PHONE');
        if (this.people.has(ph)) throw new Refusal('PHONE_TAKEN');
        this.people.delete(p.phone);
        Object.assign(p, { phone: ph, pin: null, pinTries: 0, pinLocked: false, code: null });
        this.people.set(ph, p);
        this.closeNewPins(p.staffId, 'stopped');
        for (const people of this.marks.values()) people.delete(p.staffId);
        for (const [k, id] of [...this.sessions]) if (id === p.staffId) this.endSession(k);
        return { ok: true, waiting: false };
      }
      case 'owner_add_person': {
        this.ownerOnly(args.p_key);
        const staffId = this.addPerson({ name: args.p_name, phone: args.p_phone, role: args.p_role, code: null });
        return { staffId, name: args.p_name, phone: args.p_phone, role: args.p_role };
      }
      case 'owner_make_signin_code': {
        this.ownerOnly(args.p_key);
        const p = this.personById(args.p_staff);
        if (!p) throw new Refusal('GONE');
        p.code = SIGN_IN_CODE;
        this.misses.delete(p.phone);
        return {
          staffId: p.staffId,
          code: p.code,
          expiresAt: new Date(NOW.getTime() + 30 * 60_000).toISOString(),
          name: p.name,
          phone: p.phone,
        };
      }
      case 'owner_sign_out_person': {
        const me = this.ownerOnly(args.p_key);
        for (const [k, id] of [...this.sessions]) {
          if (id === args.p_staff && k !== args.p_key) this.endSession(k);
        }
        const out = this.personById(args.p_staff);
        if (!out) throw new Refusal('GONE');
        // 0034: "Sign out everywhere" clears that person's PIN too.
        if (this.pinServer) Object.assign(out, { pin: null, pinTries: 0, pinLocked: false });
        // R-1188: an unused code and an open ask for a new PIN of this login end too.
        out.code = null;
        this.closeNewPins(out.staffId, 'stopped');
        void me;
        return null;
      }
      case 'owner_remove_person': {
        const me = this.ownerOnly(args.p_key);
        if (args.p_staff === me.staffId) throw new Refusal('SELF');
        const p = this.personById(args.p_staff);
        if (!p) throw new Refusal('GONE');
        this.people.delete(p.phone);
        this.removedStaff.add(p.staffId);
        this.closeNewPins(p.staffId, 'stopped');
        for (const [k, id] of [...this.sessions]) if (id === p.staffId) this.endSession(k);
        return null;
      }
      case 'crm_pull': {
        this.who(args.p_key);
        const since = Number(args.p_since) || 0;
        const records = [...this.records.values()]
          .filter((r) => r.ver > since)
          .map(({ k, id, d, x }) => ({ k, id, d, x }));
        return { version: this.version, gym: this.gym, records };
      }
      case 'crm_push': {
        this.who(args.p_key);
        // #51 (0027): a gym MettleUp paused can look but not save.
        if (this.hqStatus === 'suspended') throw new Refusal('SUSPENDED');
        if (this.savesNothing) throw new Refusal('remaining connection slots are reserved');
        if (Number(args.p_base) !== this.version) throw new Refusal('STALE');
        this.version += 1;
        for (const r of args.p_records) {
          this.records.set(`${r.k}:${r.id}`, { k: r.k, id: r.id, d: r.d, x: r.x === true, ver: this.version });
        }
        this.pushes.push(args.p_records);
        return this.version;
      }
      case 'owner_send_message': {
        // 0008 / 0018: to every app member of the gym; the same limits as the real server.
        const title = String(args.p_title ?? '').trim();
        const body = String(args.p_body ?? '').trim();
        if (!title) throw new Refusal('EMPTY');
        if ([...title].length > 60 || [...body].length > 300) throw new Refusal('TOO_LONG');
        // 0025: a group (app member ids; none left: NO_ONE) and a time to appear.
        const to = Array.isArray(args.p_to) ? args.p_to.filter((id) => this.appMembers.some((a) => a.member_id === id)) : null;
        if (to && to.length === 0) throw new Refusal('NO_ONE');
        // 0042: at most 10 a day (by the India day it was sent), and from the 3rd of the day it
        // appears on, members get it with no phone pop-up ("quiet"; taken-back ones do not count).
        const istDay = (iso) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);
        const sendAt = typeof args.p_send_at === 'string' ? new Date(args.p_send_at).toISOString() : null;
        const appears = istDay(sendAt ?? NOW.toISOString());
        if (this.messages.filter((x) => istDay(x.createdAt) === istDay(NOW.toISOString())).length >= 10) throw new Refusal('TOO_MANY');
        const sameDay = this.messages.filter((x) => !x.withdrawn && istDay(x.sendAt ?? x.createdAt) === appears).length;
        const m = {
          id: `msg-${this.messages.length + 1}`,
          kind: args.p_kind,
          title,
          body,
          createdAt: NOW.toISOString(),
          recipients: to ? to.length : this.appMembers.length,
          seen: 0,
          withdrawn: false,
          sendAt,
          toGroup: Boolean(to),
          quiet: sameDay >= 2,
        };
        this.messages.unshift(m);
        return m;
      }
      case 'owner_withdraw_message': {
        const m = this.messages.find((x) => x.id === args.p_message);
        if (m) m.withdrawn = true;
        return null;
      }
      case 'owner_messages':
        return this.messages;
      case 'owner_app_members':
        return this.appMembers;
      // ---- #49 step 2 (0025): the workout offer, only when offerServer is on (see above).
      case 'owner_offers': {
        this.anyone(args.p_key);
        return { offers: this.offers.map((o) => this.offerJson(o)), members: this.offerMembers, today: TODAY };
      }
      case 'owner_save_offer': {
        const me = this.ownerLike(args.p_key);
        const p = args.p_offer ?? {};
        if (p.id) {
          const o = this.offers.find((x) => x.id === p.id && x.stoppedAt === null);
          if (!o) throw new Refusal('GONE');
          if (typeof p.autoGive === 'boolean') o.autoGive = p.autoGive;
          if (p.joinUntil) o.joinUntil = p.joinUntil;
          return this.offerJson(o);
        }
        if (this.offers.some((o) => o.stoppedAt === null)) throw new Refusal('ONE_RUNNING');
        const w = Number(p.workouts);
        const wd = Number(p.windowDays);
        const rd = Number(p.rewardDays);
        if (!(w >= 2 && w <= 60 && wd >= 2 && wd <= 90 && rd >= 1 && rd <= 30 && w <= wd)) throw new Refusal('INVALID');
        const o = {
          id: `offer-${this.offers.length + 1}`,
          kind: 'workout',
          title: String(p.title ?? '').trim(),
          workouts: w,
          windowDays: wd,
          rewardDays: rd,
          minMinutes: 20,
          minSets: 6,
          startsOn: TODAY,
          joinUntil: p.joinUntil,
          countAppCheckins: p.countAppCheckins !== false,
          autoGive: p.autoGive === true,
          createdAt: NOW.toISOString(),
          createdByName: me.name,
          stoppedAt: null,
        };
        this.offers.unshift(o);
        return this.offerJson(o);
      }
      case 'owner_stop_offer': {
        this.ownerLike(args.p_key);
        const o = this.offers.find((x) => x.id === args.p_offer);
        if (!o) throw new Refusal('GONE');
        o.stoppedAt = o.stoppedAt ?? NOW.toISOString();
        return this.offerJson(o);
      }
      case 'staff_give_reward': {
        const p = this.anyone(args.p_key);
        const o = this.offers.find((x) => x.id === args.p_offer);
        const m = this.offerMembers.find((x) => x.offerId === args.p_offer && x.rosterId === args.p_roster);
        if (!o || !m) throw new Refusal('GONE');
        // A reward the owner took back: only the owner gives it again (0025 review fix).
        if (!m.givenAt && m.undoneAt && p.role !== 'owner') throw new Refusal('TAKEN_BACK');
        return this.giveReward(o, m, p.name, false);
      }
      case 'owner_undo_reward': {
        const p = this.ownerLike(args.p_key);
        const m = this.offerMembers.find((x) => x.offerId === args.p_offer && x.rosterId === args.p_roster);
        if (!m) throw new Refusal('GONE');
        if (!m.givenAt) throw new Refusal('NOT_GIVEN');
        const plan = this.records.get(`membership:${m.membershipId}`);
        if (!plan || plan.x || plan.d.endsOn !== m.newEnd) throw new Refusal('CHANGED');
        const line = `Reward taken back: ${m.newEnd} -> ${m.oldEnd}`;
        this.version += 1;
        plan.d = { ...plan.d, endsOn: m.oldEnd, notes: `${plan.d.notes}\n${line}`, updatedAt: NOW.getTime() };
        plan.ver = this.version;
        Object.assign(m, { givenAt: null, givenAuto: null, givenByName: null, givenDays: null, undoneAt: NOW.toISOString(), undoneByName: p.name });
        return { ok: true, endsOn: m.oldEnd, version: this.version };
      }
      // R-1369 (0222): the desk gave the days by hand before: the reward is marked, and no plan changes.
      case 'staff_reward_by_hand': {
        const p = this.anyone(args.p_key);
        const m = this.offerMembers.find((x) => x.offerId === args.p_offer && x.rosterId === args.p_roster);
        if (!m) throw new Refusal('GONE');
        if (args.p_undo) {
          if (p.role !== 'owner') throw new Refusal('OWNER_ONLY');
          if (!m.givenAt || m.oldEnd !== null) throw new Refusal('NOT_BY_HAND');
          Object.assign(m, { givenAt: null, givenAuto: null, givenByName: null, givenDays: null, newEnd: null, undoneAt: NOW.toISOString(), undoneByName: p.name });
          return { ok: true, byHand: false };
        }
        if (m.givenAt) return { ok: true, byHand: m.oldEnd === null, alreadyGiven: true };
        if (!m.earnedAt) throw new Refusal('NOT_EARNED');
        if (m.undoneAt && p.role !== 'owner') throw new Refusal('TAKEN_BACK');
        const plan = [...this.records.values()].find((r) => r.k === 'membership' && !r.x && !r.d.cancelled && r.d.memberId === args.p_roster);
        if (!plan) throw new Refusal('NO_PLAN');
        Object.assign(m, { givenAt: NOW.toISOString(), givenAuto: false, givenByName: p.name, givenDays: args.p_days, oldEnd: null, newEnd: plan.d.endsOn, undoneAt: null, undoneByName: null });
        return { ok: true, byHand: true, newEnd: plan.d.endsOn };
      }
      // ---- R-86 (0029): automatic reminders, only when reminderServer is on.
      case 'owner_auto_reminders': {
        const p = this.anyone(args.p_key);
        return this.remindersJson(p.role === 'owner');
      }
      case 'owner_save_auto_reminders': {
        const p = this.ownerLike(args.p_key);
        const s = args.p_settings;
        if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Refusal('INVALID');
        const clean = {};
        for (const [k, v] of Object.entries(s)) {
          if (!REMINDER_KEYS.includes(k) || !v || typeof v.on !== 'boolean') throw new Refusal('INVALID');
          clean[k] = { on: v.on };
          if (v.days != null) {
            const range = REMINDER_NUMBERS[k];
            if (!range || !Array.isArray(v.days)) throw new Refusal('INVALID');
            const days = [...new Set(v.days)];
            if (days.length < 1 || days.length > range[2] || days.some((d) => !Number.isInteger(d) || d < range[0] || d > range[1])) throw new Refusal('INVALID');
            clean[k].days = days.sort((a, b) => b - a);
          }
        }
        this.autoReminders = { settings: clean, updatedAt: NOW.toISOString(), updatedByName: p.name };
        return this.remindersJson(true);
      }
      // ---- R-120 (0035): measurements taken by the trainer, and diet plans (owner and desk alike).
      // 0220: who on the list uses the app, was measured and so on. A test fills `inUse` with ids of the list.
      case 'owner_people_in_use':
        return { ids: this.inUse ?? [] };
      case 'owner_member_measurements': {
        this.anyone(args.p_key);
        return this.measures.filter((m) => m.memberId === args.p_member).sort((a, b) => (a.date < b.date ? 1 : -1));
      }
      case 'owner_save_measurement': {
        const p = this.anyone(args.p_key);
        this.rosterMember(args.p_member);
        const c = this.cleanMeasure(args.p_entry);
        const id = args.p_entry?.id;
        const old = id ? this.measures.find((m) => m.id === id && m.memberId === args.p_member) : null;
        if (id && !old) throw new Refusal('NOT_FOUND');
        if (this.measures.some((m) => m.memberId === args.p_member && m.date === c.date && m.id !== id)) throw new Refusal('DAY_TAKEN');
        if (old) {
          Object.assign(old, c, { updatedAt: NOW.getTime() });
          return old;
        }
        this.bodySeq += 1;
        const row = { id: `00000000-0000-4000-8000-${String(this.bodySeq).padStart(12, '0')}`, memberId: args.p_member, ...c, byName: p.staffId ? p.name : null, createdAt: NOW.getTime(), updatedAt: NOW.getTime() };
        this.measures.push(row);
        return row;
      }
      case 'owner_delete_measurement': {
        this.anyone(args.p_key);
        const i = this.measures.findIndex((m) => m.id === args.p_id);
        if (i < 0) throw new Refusal('NOT_FOUND');
        this.measures.splice(i, 1);
        return null;
      }
      case 'owner_diet_plans': {
        this.anyone(args.p_key);
        return [...this.diets].sort((a, b) => b.updatedAt - a.updatedAt);
      }
      case 'owner_save_diet_plan': {
        const p = this.anyone(args.p_key);
        const c = this.cleanDiet(args.p_plan);
        const id = args.p_plan?.id;
        if (id) {
          const old = this.diets.find((d) => d.id === id);
          if (!old) throw new Refusal('NOT_FOUND');
          if (old.withdrawn) throw new Refusal('WITHDRAWN');
          this.bodySeq += 1;
          Object.assign(old, c, { updatedAt: NOW.getTime() + this.bodySeq });
          return old;
        }
        this.bodySeq += 1;
        const row = { id: `00000000-0000-4000-9000-${String(this.bodySeq).padStart(12, '0')}`, ...c, withdrawn: false, byName: p.staffId ? p.name : null, createdAt: NOW.getTime(), updatedAt: NOW.getTime() + this.bodySeq };
        this.diets.push(row);
        return row;
      }
      case 'owner_withdraw_diet_plan': {
        this.anyone(args.p_key);
        const d = this.diets.find((x) => x.id === args.p_id);
        if (!d) throw new Refusal('NOT_FOUND');
        this.bodySeq += 1;
        Object.assign(d, { withdrawn: true, updatedAt: NOW.getTime() + this.bodySeq });
        return d;
      }
      // ---- R-124 (0036): the gym's opening hours (the desk reads; only the owner saves).
      case 'owner_gym_timings': {
        const p = this.anyone(args.p_key);
        return { hours: this.timings?.hours ?? null, updatedByName: this.timings?.updatedByName ?? null, updatedAt: this.timings?.updatedAt ?? null, canEdit: p.role === 'owner' };
      }
      case 'owner_save_gym_timings': {
        const p = this.ownerLike(args.p_key);
        if (args.p_hours == null) {
          this.timings = null;
          return { hours: null, updatedByName: null, updatedAt: null, canEdit: true };
        }
        const h = args.p_hours;
        const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
        const okDay = (d) => d && ['closed', 'hours', 'allDay'].includes(d.kind) && Array.isArray(d.ranges ?? []) &&
          (d.kind !== 'hours' || (d.ranges.length >= 1 && d.ranges.length <= 2 && d.ranges.every((r) => /^([01]\d|2[0-3]):[0-5]\d$/.test(r.open) && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.close))));
        if (!h || typeof h !== 'object' || !DAYS.every((k) => okDay(h.week?.[k])) || DAYS.every((k) => h.week[k].kind === 'closed')) throw new Refusal('INVALID');
        if (!(h.special ?? []).every((s) => /^\d{4}-\d{2}-\d{2}$/.test(s.date) && okDay(s))) throw new Refusal('INVALID');
        const hours = { week: h.week, special: (h.special ?? []).filter((s) => s.date >= plusDays(TODAY, -1)), note: h.note ?? null };
        this.timings = { hours, updatedByName: p.staffId ? p.name : null, updatedAt: NOW.getTime() };
        return { ...this.timings, canEdit: true };
      }
      // ---- F221: the gym's one spot (design D2: the owner only, the same refusals).
      case 'owner_checkin_spot':
        this.ownerLike(args.p_key);
        return { spot: this.spot, branches: this.spotBranches };
      case 'owner_save_checkin_spot': {
        this.ownerLike(args.p_key);
        const { p_lat: lat, p_lng: lng, p_accuracy_m: m, p_how: how } = args;
        if (this.spotBranches) throw new Refusal('BRANCHES');
        if (typeof lat !== 'number' || typeof lng !== 'number' || lat < 6 || lat > 38 || lng < 68 || lng > 98) throw new Refusal('BAD_SPOT');
        if (how === 'here' && !(Number.isInteger(m) && m >= 0 && m <= 50)) throw new Refusal('NOT_EXACT');
        this.spot = { lat, lng, on: true, savedAt: NOW.toISOString() };
        return { spot: this.spot, branches: false };
      }
      case 'owner_set_checkin_spot_on':
        this.ownerLike(args.p_key);
        if (!this.spot) throw new Refusal('NO_SPOT');
        this.spot = { ...this.spot, on: args.p_on === true };
        return { spot: this.spot, branches: this.spotBranches };
      case 'owner_receipt_link': {
        // 0177's order of checks, on the records this server holds now (another desk's change counts at once).
        if (this.receiptLinkError === 'FAULT') throw new Refusal('the server broke');
        if (this.receiptLinkError) return { error: this.receiptLinkError };
        const p = this.rows('payment').find((x) => x.id === args.p_payment);
        if (!p) return { error: 'NOT_SAVED' };
        if (p.voided) return { error: 'CANCELLED' };
        const m = this.rows('member').find((x) => x.id === p.memberId);
        const digits = (n) => String(n ?? '').replace(/\D/g, '').slice(-10);
        if (!digits(m?.phone)) return { error: 'NO_MEMBER' };
        if (digits(args.p_phone) !== digits(m.phone)) return { error: 'PHONE_CHANGED' };
        const link = { ticket: (this.madeLinks.length + 1).toString(16).padStart(4, '0').padEnd(48, 'a1b2c3d4e5f6'), paymentId: p.id, phone: m.phone, endsOn: plusDays(TODAY, 89) };
        this.madeLinks.push(link);
        return { ok: true, ticket: link.ticket, endsOn: link.endsOn };
      }
      default:
        // Orders, messages, app members: an empty list, as for a new gym.        return [];
    }
  }

  /** Records of one kind now on the server (deleted ones left out). */
  rows(kind) {
    return [...this.records.values()].filter((r) => r.k === kind && !r.x).map((r) => r.d);
  }

  /** True when this call's internet is off right now (and counts the calls that get through). */
  dropped(fn) {
    if (this.allOffline || this.offline.has(fn)) return true;
    if (!this.dropAfter.has(fn)) return false;
    const n = this.passed.get(fn) ?? 0;
    if (n >= this.dropAfter.get(fn)) return true;
    this.passed.set(fn, n + 1);
    return false;
  }

  /** Answer every Supabase function call made by this context (one phone). */
  async attach(context) {
    // F79: online payments live on the MettleUp Worker (deploy/panel/pay.js), not in vite preview.
    // "Not switched on yet" by default; a spec that tests payments routes /api/pay/** itself (the last route wins).
    await context.route('**/api/pay/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ on: false, why: 'NOT_READY' }) }),
    );
    // R-1212: the links of the Hindi help videos (deploy/panel): none by default; help-videos-uat.spec.mjs sets them.
    await context.route('**/api/videos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ join: '', workout: '' }) }),
    );
    // F685: the help videos about the panel's pages (deploy/panel/panelVideos.js): none by default, so no page has the play
    // button; page-videos-uat.spec.mjs sets them.
    await context.route('**/api/panel-videos', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"videos":[]}' }));
    // F187: WhatsApp codes live on the Worker too (deploy/panel/phoneCode.js): switched off by default;
    // whatsapp-code-uat.spec.mjs routes /api/phone-code/** on its page (a page route wins).
    await context.route('**/api/phone-code/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ available: false }) }),
    );
    await context.route(/\/rest\/v1\/rpc\/([a-z_]+)/, async (route) => {
      const fn = /rpc\/([a-z_]+)/.exec(route.request().url())?.[1] ?? '';
      if (this.dropped(fn)) {
        this.calls.push(`${fn} (offline)`);
        await route.abort('internetdisconnected');
        return;
      }
      let args = {};
      try {
        args = route.request().postDataJSON() ?? {};
      } catch {
        args = {};
      }
      try {
        const body = this.answer(fn, args);
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      } catch (e) {
        if (e instanceof NoSuchFunction) {
          await route.fulfill({
            status: 404,
            contentType: 'application/json',
            body: JSON.stringify({ code: 'PGRST202', message: e.message, details: null, hint: null }),
          });
          return;
        }
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ message: String(e?.message ?? e), code: 'P0001', details: null, hint: null }),
        });
      }
    });
  }
}

/**
 * Fixed clock + fake server, then the first screen. Returns the server.
 * `time`: another fixed moment (WP10). `server`: a server another phone already uses (a second
 * device of the same gym); otherwise a new one with `offline`.
 */
export async function openApp(page, { time = NOW, server: shared, ...serverOptions } = {}) {
  await closePhonesFromEarlierTests();
  const server = shared ?? new FakeServer(serverOptions);
  await server.attach(page.context());
  await fixClock(page, time);
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Start demo' })).toBeVisible();
  await expectFitsPhone(page, 'on Welcome');
  return server;
}

/**
 * Nothing is wider than the phone (no sideways scroll). Measured against the phone's 390px, not
 * window.innerWidth: on a phone the browser widens the page to fit a too-wide element, so the two
 * grow together and comparing them proves nothing (U-A9).
 */
export async function expectFitsPhone(page, where = '') {
  const width = page.viewportSize()?.width ?? 390;
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide, `page is ${wide}px wide on a ${width}px phone ${where}`.trim()).toBeLessThanOrEqual(width + 1);
}

/**
 * R-593 (owner, 15 Nov 2026: on his phone in Hinglish the AI Assistant card ran off the right edge and squeezed
 * "10+ din se nahi aaye: 1" into a one-word column, while expectFitsPhone passed). Every element on the page, one by
 * one: none may reach past the right edge of the screen (an element inside a box that scrolls sideways on purpose is
 * judged by that box; one parked wholly off screen, like a closed drawer, is not shown), and no text of two or more
 * words may be squeezed into a box narrower than `minText` px: three lines or more, or one word per line (the lines
 * the words really take, so a tall tap target is not mistaken for wrapping; a 2-line label in a narrow tile is fine). Fails with a list of
 * the offenders (tag, test id or label, its words, its edges). `scope`: a CSS selector to check only part of the page.
 */
export async function expectNothingPastScreen(page, where = '', { minText = 80, scope = 'body' } = {}) {
  const width = page.viewportSize()?.width ?? 390;
  const bad = await page.evaluate(
    ({ width, minText, scope }) => {
      const root = document.querySelector(scope);
      if (!root) return [`no ${scope}`];
      const name = (el) => {
        const id = el.getAttribute('data-testid') || el.getAttribute('aria-label') || el.id || '';
        const words = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        return `<${el.tagName.toLowerCase()}${id ? ` "${id}"` : ''}> "${words}"`;
      };
      const scrollsSideways = (el) => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const ox = getComputedStyle(p).overflowX;
          if ((ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true;
        }
        return false;
      };
      const out = [];
      for (const el of [root, ...root.querySelectorAll('*')]) {
        if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.display === 'contents') continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) continue;
        if (r.left >= width) continue;
        if (r.right > width + 1 && !scrollsSideways(el)) {
          out.push(`past the screen: ${name(el)} left ${Math.round(r.left)} right ${Math.round(r.right)} (screen ${width})`);
          continue;
        }
        if (cs.display.startsWith('inline') && !cs.display.includes('block') && !cs.display.includes('flex') && !cs.display.includes('grid')) continue;
        const texts = [...el.childNodes].filter((n) => n.nodeType === 3 && (n.textContent || '').trim());
        const words = texts.map((n) => n.textContent || '').join(' ').replace(/\s+/g, ' ').trim().split(' ').length;
        if (words < 2 || r.width >= minText) continue;
        // The lines the words really take (a tall tap target or padding is not a line): one rect per line fragment.
        const tops = [];
        for (const n of texts) {
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const q of range.getClientRects()) if (q.width > 0 && !tops.some((y) => Math.abs(y - q.top) < 3)) tops.push(q.top);
        }
        // Squeezed: three lines or more in a narrow box, or one word per line ("10+ / din / se / nahi / aaye: 1").
        if (tops.length >= 3 || (tops.length >= 2 && tops.length >= words)) {
          out.push(`squeezed: ${name(el)} only ${Math.round(r.width)} px wide, ${tops.length} lines for ${words} words`);
        }
      }
      return out;
    },
    { width, minText, scope },
  );
  expect(bad, `on a ${width}px screen ${where}:\n${bad.slice(0, 12).join('\n')}`.trim()).toEqual([]);
}

/** The fixed "Main" bar at the bottom of the phone screen. */
export function bottomBar(page) {
  return page.getByRole('navigation', { name: 'Main' });
}

const ON_BAR = ['Today', 'Members', 'Money', 'Visits', 'More'];

/** Open a page the way a person does: its tab at the bottom, or More, then its row. */
export async function open(page, label) {
  if (ON_BAR.includes(label)) {
    await bottomBar(page).getByRole('link', { name: new RegExp(`^${label}`) }).tap();
  } else {
    await bottomBar(page).getByRole('link', { name: /^More/ }).tap();
    await expect(page.getByRole('heading', { name: 'More', exact: true })).toBeVisible();
    await page.getByRole('main').getByRole('link', { name: new RegExp(`^${label}`) }).tap();
  }
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectFitsPhone(page, `on ${label}`);
}

/** A sheet (dialog) by its title. */
export function sheet(page, title) {
  return page.getByRole('dialog', { name: title });
}

/** The short message that appears for a moment at the bottom. */
export function toast(page) {
  return page.getByRole('status').filter({ hasNotText: /^$/ });
}

/** Welcome -> Start demo (answered by the fake server) -> the demo gym opens on Today. */
export async function startDemo(page) {
  const start = page.getByRole('button', { name: 'Start demo' });
  const today = page.getByRole('heading', { name: 'Today', exact: true });
  await start.tap();
  // About 1 run in 20 the first tap is lost: no request, Welcome stays (CI 41025664836, 41107264257,
  // 41109463634; the trace shows "tap action done" and nothing after). Tap once more, and say so.
  try {
    await expect(today).toBeVisible({ timeout: 8_000 });
    return;
  } catch {
    // The button reads "Starting your demo gym…" while it works: a slow start, not a lost tap.
    if (!(await start.isVisible())) {
      await expect(today).toBeVisible({ timeout: 15_000 });
      return;
    }
    console.warn('[e2e] Start demo: the first tap was lost; tapping again');
  }
  await start.tap();
  await expect(today).toBeVisible({ timeout: 15_000 });
}

/** R-247: Settings has three tabs: 'Gym', 'Member app' and 'Sign-in & data'. Open Settings on one. */
export async function openSettings(page, tab = 'Gym') {
  await open(page, 'Settings');
  if (tab !== 'Gym') await page.getByRole('group', { name: 'Settings view' }).getByRole('button', { name: tab }).tap();
}

/** Settings -> Sign-in & data -> Erase and start fresh -> confirm. Leaves an empty gym that keeps its name. */
export async function eraseAndStartFresh(page) {
  await openSettings(page, 'Sign-in & data');
  await page.getByRole('button', { name: 'Erase and start fresh' }).tap();
  const confirm = sheet(page, 'Erase everything?');
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Erase everything' }).tap();
  await expect(page.getByText('0 members · 0 memberships sold (new and renewals) · 0 payments · 0 check-ins.', { exact: false })).toBeVisible();
}

/** A fresh, empty gym in this browser: the demo first (how a new owner gets in), then erased. */
export async function freshGym(page, options) {
  const server = await openApp(page, options);
  await startDemo(page);
  await eraseAndStartFresh(page);
  return server;
}

/** Plans -> + Add plan -> fill -> Save plan. */
export async function addPlan(page, { name, price, joining = '0', months = '1' }) {
  await open(page, 'Plans');
  await expect(page.getByRole('heading', { name: 'Plans', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '+ Add plan' }).first().tap();
  const s = sheet(page, 'Add plan');
  await expect(s).toBeVisible();
  await expectFitsPhone(page, 'in Add plan');
  await s.getByLabel('Plan name').fill(name);
  await s.getByLabel('Duration').fill(months);
  await s.getByLabel('Price (₹)').fill(price);
  await s.getByLabel('Joining fee (₹)').fill(joining);
  await s.getByRole('button', { name: 'Save plan' }).tap();
  await expect(s).toBeHidden();
}

/** Members -> + Add member -> name + mobile -> Add member. Ends on the member's own page. */
export async function addMember(page, { name, phone }) {
  await open(page, 'Members');
  await expect(page.getByRole('heading', { name: 'Members', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '+ Add member' }).first().tap();
  const s = sheet(page, 'Add member');
  await expect(s).toBeVisible();
  await expectFitsPhone(page, 'in Add member');
  // R-978 redesign: Number -> Name -> Plan -> Payment -> Check. These specs add the person only and sell from the
  // member's page, so they pick "No plan now" (shown only when the gym has plans), then save on Check.
  await personSteps(s, { name, phone });
  await noPlanNow(s);
  await s.getByRole('button', { name: 'Add member' }).tap();
  await expect(s).toBeHidden();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

/**
 * R-978 ask B: the Payment part opens the joining fee box ('fee') and the "Received on" day ('day') only when asked
 * ("Change joining fee", "Change date"). A no-op when the box is already open.
 */
export async function openSaleBox(s, which) {
  const b = s.getByTestId(which === 'fee' ? 'sale-change-fee' : which === 'discount' ? 'sale-give-discount' : 'sale-change-day');
  if (await b.isVisible().catch(() => false)) await b.tap();
}

/**
 * R-978 redesign: on the Plan step of the member form, "No plan now" (a no-op when the gym has no plans), then on to
 * "Check and save", where the main button is.
 */
export async function noPlanNow(s) {
  const none = s.getByTestId('r978-no-plan');
  if (await none.isVisible().catch(() => false)) await none.tap();
  await toCheck(s);
}

/**
 * R-1103 #6 (owner, 19 Dec 2026): the add-member form never picks a plan by itself (only the plan the member picked
 * in the app comes pre-picked). On the Plan step: no plan is picked and no money shows; tap the first plan.
 */
export async function pickFirstPlan(s) {
  const tiles = s.locator('[data-testid^="tile-sale-plan-"]');
  await see(tiles.first());
  for (const t of await tiles.all()) await expect(t).toHaveAttribute('aria-checked', 'false');
  await expect(s.getByTestId('sale-total')).toHaveCount(0);
  await tiles.first().tap();
  await expect(tiles.first()).toHaveAttribute('aria-checked', 'true');
}

/** R-978 redesign: the member form's Next (Number, Name, Plan and Payment steps). */
export async function formNext(s) {
  await s.getByTestId('r978-next').tap();
}

/**
 * R-978 redesign: the Number step (code, mobile), Next, the Name step (full name), Next. Ends on the Plan step.
 * A value left out is kept as it is (a request or an enquiry fills them in).
 */
export async function personSteps(s, { name, phone, dial } = {}) {
  await see(s.getByTestId('r978-step-body-number'));
  if (dial !== undefined) await s.getByLabel('Code').selectOption(dial);
  if (phone !== undefined) await s.getByLabel('Mobile number').fill(phone);
  await formNext(s);
  await see(s.getByTestId('r978-step-body-name'));
  if (name !== undefined) await s.getByLabel('Full name').fill(name);
  await formNext(s);
  await see(s.getByTestId('r978-step-body-plan'));
}

/** R-978 redesign: Next until "Check and save" (Payment is skipped when nothing is sold). */
export async function toCheck(s) {
  for (let i = 0; i < 5; i += 1) {
    const at = s.getByTestId('r978-step-body-check');
    await see(at.or(s.getByTestId('r978-next')).first());
    if (await at.isVisible()) return;
    await formNext(s);
  }
  await see(s.getByTestId('r978-step-body-check'));
}

/** R-978 redesign: open a step the form already reached (the step list or bar; "Change" on Check does the same). */
export async function formStep(s, key) {
  await s.getByTestId(`r978-step-${key}`).tap();
  await see(s.getByTestId(`r978-step-body-${key}`));
}

/**
 * R-1189: a request's form opens at `at`, the first step that is not known yet. `phone` and `name` (a text or a
 * pattern) are read on their own steps, which already show as done; then the form is back on `at`.
 */
export async function requestOpensAt(s, at, { phone, name } = {}) {
  await see(s.getByTestId(`r978-step-body-${at}`), { timeout: 15_000 });
  if (phone !== undefined) {
    await formStep(s, 'number');
    await expect(s.getByLabel('Mobile number')).toHaveValue(phone);
  }
  if (name !== undefined) {
    await formStep(s, 'name');
    await expect(s.getByLabel('Full name')).toHaveValue(name);
  }
  if (phone !== undefined || name !== undefined) await formStep(s, at);
}

/** The photo that keepPhotos gives for a join request (what 0148 answers). */
export const JOIN_JPEG = `/9j/${'QUJD'.repeat(60)}`;

/** A gym server that keeps member photos (0043) and join photos (0148): the join photo only for `enquiryId`. */
export function keepPhotos(server, enquiryId) {
  const saved = [];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_member_photos') return [];
    if (fn === 'owner_join_photo') return args.p_enquiry === enquiryId ? { photo: JOIN_JPEG } : { photo: null };
    if (fn === 'owner_save_member_photo') {
      saved.push(args);
      return { memberId: args.p_member, jpeg: args.p_jpeg, updatedAt: Date.now() };
    }
    return base(fn, args);
  };
  return saved;
}

/** R-978 redesign: the step Sell / Renew shows now ('plan', 'payment' or 'check'). */
async function sellStepNow(s) {
  return ((await s.locator('[data-testid^="r978-step-body-"]').first().getAttribute('data-testid')) ?? '').replace('r978-step-body-', '');
}

/**
 * R-978 redesign: Sell / Renew is Plan -> Payment -> Check and save. Next until `key` is shown. Stops early (on the
 * step it is on) when that step has a problem to fix: the alert stays on screen for the test to read.
 */
export async function sellTo(s, key) {
  const order = ['plan', 'payment', 'check'];
  await see(s.locator('[data-testid^="r978-step-body-"]').first());
  for (let i = 0; i < 3; i += 1) {
    const now = await sellStepNow(s);
    if (order.indexOf(now) >= order.indexOf(key)) return;
    await s.getByTestId('r978-next').tap();
    try {
      await expect.poll(() => sellStepNow(s), { timeout: 3000 }).not.toBe(now);
    } catch {
      return;
    }
  }
}

/** R-978 redesign: Next to "Check and save", then Confirm (or "Yes, save"). Stops on a step with a problem. */
export async function sellSave(s) {
  await sellTo(s, 'check');
  if ((await sellStepNow(s)) === 'check') await s.getByTestId('sell-confirm').tap();
}

/**
 * On a member's page: Sell membership (or Renew) -> the first plan -> "Received now" -> Confirm.
 * Returns the toast text ("Membership saved. Receipt 2026-27/0001." or "... No money taken yet.").
 */
export async function sell(page, { received, price, title = 'Sell membership', button = /^(Sell membership|Renew)$/ }) {
  await page.getByRole('button', { name: button }).first().tap();
  const s = sheet(page, title);
  await expect(s).toBeVisible();
  await expectFitsPhone(page, `in ${title}`);
  await sellTo(s, 'payment');
  if (price !== undefined) {
    await s.getByRole('button', { name: 'Change price' }).tap();
    await s.getByLabel('Plan price').fill(price);
  }
  if (received !== undefined) await s.getByLabel('Received now').fill(received);
  await sellSave(s);
  await expect(s).toBeHidden();
  const t = page.getByText(/^Membership saved\./);
  await expect(t).toBeVisible();
  return (await t.textContent()) ?? '';
}

/** Members list -> tap the member's card. */
export async function openMember(page, name) {
  await open(page, 'Members');
  // Today shows the same person on its own cards, so wait until the page in front is Members (TF-437).
  await see(page.getByRole('heading', { level: 1, name: 'Members', exact: true }));
  await page.getByRole('main').getByRole('link', { name: new RegExp(name) }).tap();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

/**
 * A stat tile (value, label, small line under it), found by its label, e.g. "Dues" or
 * "Today's collection". Assert on it with toContainText.
 */
export function tile(page, label) {
  // The label is a <div> (a page title of the same words is an <h1>, so it is never picked).
  // "Fees due" names both the top tile and the one in Your numbers (UAT 5 Nov 2026): the first, top one.
  return page.getByRole('main').getByText(label, { exact: true }).locator('xpath=self::div/..').first();
}

/**
 * The fresh gym every money journey starts from: one plan, Monthly Rs 1,500 + Rs 500 joining fee.
 */
export async function gymWithMonthlyPlan(page) {
  const server = await freshGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
  return server;
}

/** The three sales of journey 2: full, part (Rs 1,000) and nothing now, each on its own member. */
export const MEMBERS = {
  full: { name: 'Asha Verma', phone: '98290 11111' },
  part: { name: 'Bharat Singh', phone: '98290 22222' },
  none: { name: 'Chetan Rao', phone: '98290 33333' },
};

export async function threeSales(page) {
  await addMember(page, MEMBERS.full);
  const full = await sell(page, { received: '2000' });
  await addMember(page, MEMBERS.part);
  const part = await sell(page, { received: '1000' });
  await addMember(page, MEMBERS.none);
  const none = await sell(page, {});
  return { full, part, none };
}

// ---------------------------------------------------------------- online gyms, people, devices (WP5b)

/** The phone of playwright.config.mjs, for a second device of the same gym (browser.newContext). */
export const PHONE = {
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
  locale: 'en-IN',
  timezoneId: 'Asia/Kolkata',
};

/**
 * CI 27 Nov 2026: a phone opened with secondPhone and never closed lived on in the same browser through every later
 * test of that worker (a desk phone kept syncing every 15 s during the next test, whose page then froze on a tap). So
 * each test starts by closing the extra phones earlier tests left open. A frozen one gets 10 s, then is left alone.
 */
const extraPhones = [];
async function closePhonesFromEarlierTests() {
  let id;
  try {
    id = test.info().testId;
  } catch {
    return;
  }
  const old = extraPhones.filter((p) => p.testId !== id);
  if (!old.length) return;
  for (const p of old) extraPhones.splice(extraPhones.indexOf(p), 1);
  await Promise.all(
    old.map((p) => Promise.race([p.context.close().catch(() => {}), new Promise((r) => setTimeout(r, 10_000))])),
  );
}

/** A second phone (its own browser storage) on the same pretend server, open on Welcome. */
export async function secondPhone(browser, server, time = NOW) {
  const context = await browser.newContext({ ...PHONE, baseURL: test.info().project.use.baseURL });
  extraPhones.push({ testId: test.info().testId, context });
  const page = await context.newPage();
  await openApp(page, { server, time });
  return page;
}

const HAND_TICKS = ['brand', 'staff', 'timings', 'poster'];

/**
 * The choices of "Set up your gym" on the pretend server, with the rules of the SQL (0155): ticks only add, "link shared" only
 * turns on, "move down" and "Not now" keep the newer change. `on` false = no 0155 yet (PGRST202). `location` = 0235 is there:
 * it also keeps the tick `location`, and says so with `locationTick`.
 */
export function installSetupState(server, { on = true, location = false } = {}) {
  const hand = location ? [...HAND_TICKS, 'location'] : HAND_TICKS;
  const kept = { ticked: [], linkShared: false, hidden: false, hiddenAt: 0, pageNotNow: false, pageNotNowAt: 0 };
  const extra = { kept, saves: 0, reads: 0 };
  const base = server.answer.bind(server);
  const at = (v) => (typeof v === 'number' && v > 0 ? Math.min(Math.floor(v), Date.now()) : 0);
  const answer = () => ({ ...kept, ticked: [...kept.ticked], ...(location ? { locationTick: true } : {}) });
  server.answer = (fn, args) => {
    if (fn === 'owner_setup_state' || fn === 'owner_save_setup_state') {
      server.calls.push(fn);
      if (!on) throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
      server.checkKey(args.p_key);
      if (fn === 'owner_setup_state') {
        extra.reads += 1;
        return answer();
      }
      server.ownerOnly(args.p_key);
      extra.saves += 1;
      const s = args.p_state ?? {};
      kept.ticked = hand.filter((k) => kept.ticked.includes(k) || (Array.isArray(s.ticked) && s.ticked.includes(k))).sort();
      kept.linkShared = kept.linkShared || s.linkShared === true;
      const h = at(s.hiddenAt);
      if (h > kept.hiddenAt) Object.assign(kept, { hidden: s.hidden === true, hiddenAt: h });
      const p = at(s.pageNotNowAt);
      if (p > kept.pageNotNowAt) Object.assign(kept, { pageNotNow: s.pageNotNow === true, pageNotNowAt: p });
      return answer();
    }
    return base(fn, args);
  };
  return extra;
}

/** The owner of the online journeys; `pin` is the PIN he chooses at Create my gym (R-117). */
export const OWNER = { name: 'Ramesh Sharma', phone: '98290 12345', gym: 'Shakti Gym', pin: '271828' };
export const DESK = { name: 'Sunita Verma', phone: '98290 54321' };

/** Welcome -> "Set up a new gym" (R-447: the quiet link under Sign in) -> Create my gym. Ends on Today, signed in as the owner. */
export async function startOnlineGym(page, { gym = OWNER.gym, name = OWNER.name, phone = OWNER.phone, pin = OWNER.pin } = {}) {
  // R-447: the quiet link under Sign in. The sign-up link (/start) already opens on the set-up form, with no link.
  const setUp = page.getByRole('button', { name: 'Set up a new gym', exact: true });
  if (await setUp.count()) await setUp.click();
  const start = page.locator('form').filter({ has: page.getByRole('button', { name: 'Create my gym' }) });
  // TF-676: with the WhatsApp code on, the form's button is "Verify with WhatsApp", and this step waited 4 minutes for a form
  // that never comes. Now it says at once what is wrong.
  const verify = page.getByRole('button', { name: 'Verify with WhatsApp' });
  await expect(start.or(verify).first()).toBeVisible({ timeout: 15_000 }); // in-view
  if (await verify.count()) throw new Error('startOnlineGym: WhatsApp is on: verify first, or switch WhatsApp on after the gym is made');
  await start.getByLabel('Gym name').fill(gym);
  await start.getByLabel('Your name').fill(name);
  await start.getByLabel('Your mobile number').fill(phone);
  // R-117: the owner's own PIN, typed twice.
  await fillNewPin(start, pin);
  // #38: the owner agrees to the terms before the gym is made.
  await start.getByRole('checkbox', { name: /I agree to the MettleUp terms and the data agreement/ }).check();
  await start.getByRole('button', { name: 'Create my gym' }).tap();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
  await closeGymReady(page);
  // A phone shows the gym's name in the header; a computer (wider than 860 px) at the top of the side menu.
  const onPhone = (page.viewportSize()?.width ?? 390) <= 860;
  await expect(onPhone ? page.getByRole('banner') : page.getByRole('navigation', { name: 'Main' })).toContainText(gym);
}

/** R-269: right after Create my gym, "Your gym is ready" shows the gym code once; Done closes it. */
export async function closeGymReady(page) {
  const ready = sheet(page, 'Your gym is ready');
  await expect(ready).toContainText('Members type this code in the MettleUp app to join your gym.');
  await ready.getByRole('button', { name: 'Done', exact: true }).tap();
  await expect(ready).toBeHidden();
}

/** One person's card on Staff & sign-in. */
export function personCard(page, name) {
  return page
    .getByRole('main')
    .locator('div')
    .filter({ has: page.getByText(name, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Make sign-in code' }) })
    .last();
}

/** Staff & sign-in -> Add a person (front desk) -> Make sign-in code -> Done. */
export async function addDeskPerson(page, { name = DESK.name, phone = DESK.phone } = {}) {
  await open(page, 'Staff & sign-in');
  await page.getByRole('button', { name: 'Add a person' }).tap();
  const add = sheet(page, 'Add a person');
  await add.getByLabel('Name').fill(name);
  await add.getByLabel('Mobile number').fill(phone);
  await add.getByRole('button', { name: 'Add', exact: true }).tap();
  await expect(add).toBeHidden();
  await personCard(page, name).getByRole('button', { name: 'Make sign-in code' }).tap();
  const codeSheet = sheet(page, `Sign-in code for ${name}`);
  await expect(codeSheet.getByLabel(`Code ${SIGN_IN_CODE.split('').join(' ')}`)).toBeVisible();
  await codeSheet.getByRole('button', { name: 'Done' }).tap();
  await expect(codeSheet).toBeHidden();
}

/** R-117: "Choose a 6-digit PIN" and "Type the PIN again" (Create my gym, Set my PIN). */
export async function fillNewPin(scope, pin, again = pin) {
  await scope.getByLabel('Choose a 6-digit PIN').fill(pin);
  await scope.getByLabel('Type the PIN again').fill(again);
}

/** Welcome -> Sign in with a mobile number and a code (or, 0034, a PIN). Does not wait for the result. */
export async function typeSignIn(page, phone, code) {
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Sign in' }) });
  await form.getByLabel('Your mobile number').fill(phone);
  await form.getByLabel('PIN (6 digits)').fill(code);
  await form.getByRole('button', { name: 'Sign in' }).tap();
  return form;
}

/** Welcome -> Sign in -> Today. */
export async function signIn(page, phone, code = SIGN_IN_CODE) {
  await typeSignIn(page, phone, code);
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
}

// ---------------------------------------------------------------------------------------------------------------------
// R-887 (T-08): ONE door for the page's clock. Every browser test installs and moves the clock only through these
// (scripts/ci/e2e_lint.py refuses page.clock anywhere else). Why: the panel's repeating reads (visiblePoll.ts) arm
// their next timer only AFTER the current read has finished. A jump of the clock while a read is still on its way
// fires nothing, and the next read is then a full period away in REAL time: today-handled-uat.spec.mjs:137 waited
// 15 s for a read due 60 s later (CI run 47206564886, attempt 2, 3 Dec 2026). So before any jump the page settles:
// no fetch in flight and a short quiet moment. `settle` tracks only pages whose clock came through fixClock.

const tracked = new WeakMap();

/** Fix the page's clock at `time` (the shared NOW unless the test is about another moment) and start tracking its
 * server reads, before the first page loads. The clock then runs on from that moment in real time.
 * `time` null: the real time now (only for a page whose pretend server stamps real times, R-658's join page).
 * `track` false: no settling before jumps (a page timed to the second, with no repeating panel reads). */
export async function fixClock(page, time = NOW, { track = true } = {}) {
  if (track && !tracked.has(page)) {
    const t = { inFlight: new Set(), lastAt: Date.now() };
    const mine = (r) => ['fetch', 'xhr'].includes(r.resourceType());
    const start = (r) => {
      if (!mine(r)) return;
      t.inFlight.add(r);
      t.lastAt = Date.now();
    };
    const end = (r) => {
      if (!t.inFlight.delete(r)) return;
      t.lastAt = Date.now();
    };
    page.on('request', start);
    page.on('requestfinished', end);
    page.on('requestfailed', end);
    tracked.set(page, t);
  }
  await page.clock.install(time === null ? undefined : { time });
}

/**
 * Wait until the page has no server read on its way and has been quiet for `quietMs` (real time), so the app has
 * handled the answers and armed its next timers. Gives up after `maxMs` without failing (a read the test holds on
 * purpose, e.g. a slow or offline server, must not hang the test).
 */
export async function settle(page, { quietMs = 300, maxMs = 5_000 } = {}) {
  const t = tracked.get(page);
  if (!t) return;
  const until = Date.now() + maxMs;
  while (Date.now() < until) {
    if (t.inFlight.size === 0 && Date.now() - t.lastAt >= quietMs) return;
    await new Promise((r) => setTimeout(r, 50));
  }
}

/**
 * TF-494: moves the page's clock by `ms` and makes sure that it stays there. Playwright 1.55 has a race: while a timer of the
 * page is on its way (Chrome holds a nested timer 4 ms), a jump can end first, and then the clock goes silently BACK to the
 * moment before the jump. About 1 jump in 100, most on a page with few timers: R448-3 (r448-uat.spec.mjs) waited for a line
 * that needs 20 seconds, and the page had lost 15 of them. So: 20 ms later the page's time is read, and what is missing is
 * added again.
 */
async function moveClock(page, how, jump) {
  // A jump is a number of ms, or a time as Playwright reads it: '10:00' = 10 minutes.
  const ms = typeof jump === 'number' ? jump : 1000 * String(jump).split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  // null: the page is just loading another address; Playwright gives the new page its time itself.
  const pageTime = () => page.evaluate(() => Date.now()).catch(() => null);
  const before = await pageTime();
  await page.clock[how](ms);
  for (let i = 0; before !== null && i < 5; i++) {
    await new Promise((r) => setTimeout(r, 20));
    const now = await pageTime();
    if (now === null || now >= before + ms) return;
    console.warn(`[clock] the page lost ${before + ms - now} ms of a jump of ${ms} ms; added again`);
    await page.clock[how](before + ms - now);
  }
}

/**
 * Let the app's own timers run as if `ms` had passed (the 15-second refresh, the 60-second "is it
 * still today" check). Only the clock moves; nothing on the page is touched. Settles first (R-887).
 */
export async function wait(page, ms) {
  await settle(page);
  await moveClock(page, 'fastForward', ms);
}

/** Move the page's clock forward to a moment (an ISO time with +05:30), firing due timers. Settles first. */
export async function clockTo(page, iso) {
  await settle(page);
  const now = await page.evaluate(() => Date.now());
  const target = new Date(iso).getTime();
  if (target > now) await moveClock(page, 'fastForward', target - now);
}

/** page.clock.runFor (every timer in between fires, one by one), after the page settles. */
export async function runClock(page, ms) {
  await settle(page);
  await moveClock(page, 'runFor', ms);
}

/**
 * R-1264: the page comes back to the front `minutes` from now. The panel asks our server which features are on only when its
 * last answer is an hour old (gympage/pagesOpen.ts), so a plain focus asks nothing. Only the moment of the focus is moved: use
 * 61 for the first switch in a test and 122 for the second.
 */
export const frontAfter = (page, minutes) =>
  page.evaluate((ms) => {
    const real = Date.now;
    Date.now = () => real() + ms;
    window.dispatchEvent(new Event('focus'));
    Date.now = real;
  }, minutes * 60_000);

/** page.clock.setSystemTime (the date jumps; no timer fires), after the page settles. */
export async function setClock(page, time) {
  await settle(page);
  await page.clock.setSystemTime(time);
}

/**
 * How many saves the desk made. The panel also saves this computer's own receipt series ("deskseries-…") by itself, some
 * moments after a load: that is not a save of the desk, so a "nothing was saved" check never counts it (TF-360).
 */
export const deskSaves = (server) => server.pushes.filter((p) => p.some((r) => !(r.k === 'enquiry' && String(r.id).startsWith('deskseries-')))).length;

/**
 * R-887 (T-06): scroll a thing into view, then check it is visible: the browser twin of the phone flows' sub-see.yaml.
 * Use it for anything below the fold, and always for parts that load only when they come near the screen (Training
 * progress, R-540). Retries the scroll until the check passes or `timeout` runs out (a card that renders late).
 * A bare expect(...).toBeVisible() in a test file is counted by scripts/ci/e2e_lint.py; the count may only go down.
 */
export async function see(locator, { timeout = 8_000 } = {}) {
  await expect(async () => {
    await locator.first().scrollIntoViewIfNeeded({ timeout: 1_000 });
    await expect(locator.first()).toBeVisible({ timeout: 1_000 }); // in-view
  }).toPass({ timeout });
}

/** F658 (R-1415): opens a closed row of Today ('numbers', 'dues', 'renew', 'latest', 'trends', 'code', 'ai') and gives it back. */
export async function openTodayRow(page, id) {
  const button = page.getByTestId(`today-fold-${id}-button`);
  await see(button, { timeout: 15_000 });
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  return page.getByTestId(`today-fold-${id}`);
}

/**
 * F658 (R-1415): the requests of one kind stand under their line of "Needs you" ('online-join', 'desk-ask', 'plan-request',
 * 'phone-link'). This opens the line, as the desk does, and leaves the rows on the screen. A tap on the line of ONE request
 * opens its form too, but only while the desk does nothing else: the key right after the tap is the desk doing something.
 */
export async function openRequests(page, kind) {
  const line = page.locator(`[data-job="${kind}"] > button`);
  await expect(line).toHaveCount(1, { timeout: 20_000 });
  if (!(await line.isVisible())) await page.getByTestId('needs-show-more').click();
  if ((await line.getAttribute('aria-expanded')) !== 'true') {
    await line.click();
    await page.keyboard.press('Shift');
  }
  await expect(line).toHaveAttribute('aria-expanded', 'true');
}

/** Members -> Import from Excel -> Choose file. Ends on the review ("Check the list"). */
export async function chooseFile(page, path) {
  await open(page, 'Members');
  await page.getByRole('button', { name: 'Import from Excel' }).first().tap();
  await expect(page.getByRole('heading', { name: 'Import members from Excel', exact: true })).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose file' }).tap();
  await (await chooser).setFiles(path);
  await expect(page.getByText('Check the list', { exact: true })).toBeVisible();
}

/** A members file of `n` rows (Name, Mobile), written to the test's own folder. */
export async function membersFile(testInfo, name, n, first = 1) {
  const { writeFile } = await import('node:fs/promises');
  const rows = ['Name,Mobile'];
  for (let i = first; i < first + n; i += 1) rows.push(`Member ${String(i).padStart(3, '0')},98${String(70000000 + i).padStart(8, '0')}`);
  const path = testInfo.outputPath(name);
  await writeFile(path, `${rows.join('\n')}\n`);
  return path;
}

/**
 * A gym kept only in this browser, empty, with no shop: Start demo with no internet -> "Open the
 * demo without the shop" -> Erase and start fresh. The internet then comes back.
 */
export async function browserOnlyGym(page) {
  const server = await openApp(page, { offline: ['demo_start_gym'] });
  await page.getByRole('button', { name: 'Start demo' }).tap();
  await page.getByRole('button', { name: 'Open the demo without the shop. It works without internet.' }).tap();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await eraseAndStartFresh(page);
  server.reconnect();
  return server;
}

/**
 * R-1320: the help box of the panel Worker by the rules of deploy/panel/help.js, for one pretend gym: /api/help keeps a
 * question under its sender, /api/help/mine gives the person of the sign-in key their own questions (and moves the
 * questions this browser proves with their secrets), /api/help/replies answers an older list. `box.attach(context)` for
 * each phone, before it signs in. `box.answer`: the quick answer ('' = the plain thanks). `box.reply(text, words)`: HQ
 * replies. `box.hold`: a promise the next lists wait for. `box.lists`: how many lists were given; `box.asked`: how many
 * were asked for. `box.sent`: the bodies of /api/help.
 */
export function installHelpBox(server) {
  const started = Date.now();
  const box = { questions: [], sent: [], answer: '', hold: null, asked: 0, lists: 0, now: null };
  const clock = () => new Date(box.now ?? NOW.getTime() + (Date.now() - started)).toISOString();
  const item = (q, keys) => {
    const last = q.replies.at(-1);
    return {
      ...(keys.includes(q.replyKey) ? { key: q.replyKey } : {}),
      id: q.id, at: q.at, text: q.text, answer: q.answer, covered: q.answer ? 'yes' : '', helped: '',
      reply: last?.text ?? '', replyAt: last?.at ?? '', replies: q.replies,
    };
  };
  box.reply = (text, words) => {
    const q = box.questions.find((x) => x.text === text);
    if (!q) throw new Error(`HQ has no question "${text}"`);
    q.replies.push({ text: words, at: clock() });
  };
  box.attach = async (context) => {
    const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    await context.route('**/api/help', (route) => {
      const b = route.request().postDataJSON();
      box.sent.push(b);
      const q = { id: 100 + box.questions.length, at: clock(), text: b.text, sender: b.sender, replyKey: b.replyKey, answer: box.answer, replies: [] };
      box.questions.push(q);
      return json(route, 201, { ok: true, id: q.id, ...(q.answer ? { answer: q.answer, ai: true, covered: true } : {}) });
    });
    await context.route('**/api/help/replies', (route) => {
      const { sender, keys } = route.request().postDataJSON();
      return json(route, 200, { items: box.questions.filter((q) => q.sender === sender && keys.includes(q.replyKey)).map((q) => item(q, keys)) });
    });
    await context.route('**/api/help/mine', async (route) => {
      box.asked += 1;
      let who;
      try {
        who = server.anyone(route.request().headers()['x-forge-key']);
      } catch {
        return json(route, 401, { error: 'Sign in again.' });
      }
      const person = `p-person-${String(who.staffId ?? 'owner').replace(/[^A-Za-z0-9]/g, '-')}`;
      const { sender, keys } = route.request().postDataJSON();
      for (const q of box.questions) if (sender && !sender.startsWith('p-') && q.sender === sender && keys.includes(q.replyKey)) q.sender = person;
      const items = box.questions.filter((q) => q.sender === person).map((q) => item(q, keys)).reverse();
      if (box.hold) await box.hold;
      await json(route, 200, { sender: person, items });
      box.lists += 1;
      return undefined;
    });
  };
  return box;
}

// ---------------------------------------------------------------- fresh eyes (14 Nov 2026): shared stand-ins

/** The 0069 "Member messages" calls. */
export const TALK_FNS = ['owner_talk_count', 'owner_talk_list', 'owner_talk_reply', 'owner_talk_done'];

/**
 * The 0069 calls on the pretend server, by the rules of supabase/migrations/0069_member_messages.sql: the owner sees
 * everything, the desk sees questions and feedback but never complaints, and feedback sent without the name comes with
 * no name, phone or member id. `talk.on` false: PGRST202, like a server without 0069.
 */
export function installTalk(server) {
  const T0 = NOW.getTime();
  // R-586: `trainers` = the names of people ticked as Trainer (0050). A thread's `to` ('owner' | 'desk' | 'trainer',
  // with `toName`) is who the member picked (0096); none = an older app (0069 + 0087).
  const talk = { on: false, threads: [], gone: new Set(), trainers: new Set() };
  const base = server.answer.bind(server);
  const view = (t) => ({
    id: t.id,
    kind: t.kind,
    anonymous: t.anonymous,
    appId: t.anonymous ? null : `app-${t.id}`,
    memberId: t.anonymous ? null : t.memberId,
    name: t.anonymous ? null : t.name,
    phone: t.anonymous ? null : t.phone,
    createdAt: t.lines[0].at,
    lastAt: t.lines[t.lines.length - 1].at,
    lastFrom: t.lines[t.lines.length - 1].fromGym ? 'gym' : 'member',
    waiting: !t.doneAt && !t.lines[t.lines.length - 1].fromGym,
    done: Boolean(t.doneAt),
    doneAt: t.doneAt ?? null,
    doneBy: t.doneBy ?? null,
    readByMember: false,
    to: t.to ?? null,
    toName: t.to === 'trainer' ? t.toName : null,
    messages: t.lines,
  });
  const isTrainer = (p) => p.role !== 'owner' && talk.trainers.has(p.name);
  // The server's rule (0096 _talk_visible): the owner all; 'owner' nobody else; 'desk' people who are not trainers;
  // 'trainer' that person only; no recipient: questions everyone, feedback not trainers, complaints the owner only.
  const visible = (p, t) => {
    if (p.role === 'owner') return true;
    if (t.to === 'owner') return false;
    if (t.to === 'desk') return !isTrainer(p);
    if (t.to === 'trainer') return p.name === t.toName;
    return t.kind === 'question' || (t.kind === 'feedback' && !isTrainer(p));
  };
  const find = (p, id) => {
    const t = talk.threads.find((x) => x.id === id);
    if (!t || !visible(p, t) || talk.gone.has(id)) throw new Refusal('NOT_FOUND');
    return t;
  };
  server.answer = (fn, args) => {
    if (!TALK_FNS.includes(fn)) return base(fn, args);
    server.calls.push(fn);
    server.log.push({ fn, args });
    if (!talk.on) throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    const p = server.anyone(args.p_key);
    const mine = talk.threads.filter((t) => visible(p, t) && !talk.gone.has(t.id));
    const waiting = mine.filter((t) => view(t).waiting).length;
    if (fn === 'owner_talk_count') return { ok: true, waiting };
    if (fn === 'owner_talk_list') return { ok: true, role: p.role === 'owner' ? 'owner' : 'staff', feedback: !isTrainer(p), waiting, threads: mine.map(view) };
    const t = find(p, args.p_thread);
    if (fn === 'owner_talk_reply') {
      const text = String(args.p_text ?? '').trim();
      if (!text) throw new Refusal('INVALID');
      // R-593: a reply is always after the member's newest line (the real server writes now()); Today compares them.
      const at = Math.max(T0 + t.lines.length * 1000, t.lines[t.lines.length - 1].at + 1000);
      t.lines.push({ id: `${t.id}-${t.lines.length}`, fromGym: true, who: p.name, text, at });
      return { ok: true, thread: view(t) };
    }
    if (args.p_done) {
      t.doneAt = Math.max(T0 + 5000, t.lines[t.lines.length - 1].at + 1000);
      t.doneBy = p.name;
    } else {
      t.doneAt = null;
      t.doneBy = null;
    }
    return { ok: true, thread: view(t) };
  };
  return talk;
}

/**
 * R-593: owner_alerts (0075) on the pretend server, shared: `alerts.list` the way the server answers it (the last 3
 * days, newest first). `alerts.on` false: PGRST202, like a server without 0075.
 */
export function installAlertsList(server) {
  const alerts = { on: false, list: [] };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn !== 'owner_alerts') return base(fn, args);
    server.calls.push(fn);
    server.log.push({ fn, args });
    if (!alerts.on) throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    server.anyone(args.p_key);
    return { ok: true, alerts: [...alerts.list].sort((x, y) => y.at - x.at) };
  };
  return alerts;
}

/**
 * R-604: 0098 on the pretend server, by the rules of supabase/migrations/0098_alerts_done_and_read.sql. `box.list`:
 * alerts { id, kind, line, route, at, urgent?, ref?, onlyFor? (a person's name), handledAt?, handledBy? }. Done is the
 * same for everyone (`handledAt`); read, opened and removed are each person's own (`box.marks`, by reader: 'owner' for
 * the old owner key, else the person's id). A step the server would see (`box.steps`: a reply, a thread marked done, a
 * question answered) handles the open action alerts with that `ref`, the way 0098's triggers do. `box.now`: the
 * server's clock (ms); null: NOW plus the real time since. `box.on` false: PGRST202, like a server without 0098.
 */
export function installAlertInbox(server) {
  const started = Date.now();
  const box = {
    on: false,
    list: [],
    marks: new Map(),
    now: null,
    steps: [
      { fn: 'owner_talk_reply', arg: 'p_thread' },
      { fn: 'owner_talk_done', arg: 'p_thread', when: (args) => args.p_done === true },
      { fn: 'owner_answer_question', arg: 'p_id' },
    ],
  };
  // The server's news kinds, as the newest _alert_needs says (0156, R-1003). apps/dashboard/test/crm/alertNeedsSameList.test.ts
  // holds this list equal to the server's. A test may swap box.info to show an older server (R-1003 before pictures).
  box.info = ['paid_online', 'report_sent', 'member_joined', 'ai_credits_low', 'ai_members_limit', 'test_alert', 'fee_due', 'new_pin_ask', 'owner_back', 'plan_paid', 'stopped_coming'];
  const DAY = 24 * 60 * 60 * 1000;
  const clock = () => box.now ?? NOW.getTime() + (Date.now() - started);
  const needs = (a) => (box.info.includes(a.kind) || (a.kind === 'friend_referred' && a.route !== '/enquiries') ? 'info' : 'action');
  const readerOf = (p) => (p.staffId ? String(p.staffId) : 'owner');
  const visible = (p, a) => p.role === 'owner' || (a.kind !== 'member_complaint' && !['support_open', 'plan_paid', 'plan_payment_refused', 'challenge_winners'].includes(a.kind) && (!a.onlyFor || a.onlyFor === p.name));
  const mark = (reader, id) => {
    const k = `${reader}|${id}`;
    if (!box.marks.has(k)) box.marks.set(k, { readAt: null, openedAt: null, removedAt: null });
    return box.marks.get(k);
  };
  const json = (a, m) => ({ id: a.id, kind: a.kind, line: a.line, route: a.route, urgent: a.urgent === true, at: a.at, needs: needs(a), read: Boolean(m.readAt) });
  const leftOf = (a, m, now) => {
    if (needs(a) === 'action') {
      if (a.handledAt) return ['done', a.handledAt];
      if (m.removedAt) return ['removed', m.removedAt];
      return null;
    }
    if (m.openedAt) return ['opened', m.openedAt];
    if (m.removedAt) return ['removed', m.removedAt];
    if (a.at < now - 7 * DAY) return ['old', a.at + 7 * DAY];
    return null;
  };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!ALERT_INBOX_FNS.includes(fn)) {
      const out = base(fn, args);
      const step = box.steps.find((x) => x.fn === fn && (!x.when || x.when(args)));
      if (box.on && step) {
        const p = server.anyone(args.p_key);
        for (const a of box.list) if (a.ref && a.ref === args[step.arg] && needs(a) === 'action' && !a.handledAt) Object.assign(a, { handledAt: clock(), handledBy: p.name });
      }
      return out;
    }
    server.calls.push(fn);
    server.log.push({ fn, args });
    if (!box.on) throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    const p = server.anyone(args.p_key);
    const reader = readerOf(p);
    const now = clock();
    const mine = box.list.filter((a) => a.kind !== 'test_alert' && visible(p, a) && a.at >= now - 30 * DAY);
    if (fn === 'owner_alert_list') {
      const open = [];
      const history = [];
      for (const a of [...mine].sort((x, y) => y.at - x.at || x.id.localeCompare(y.id))) {
        const m = mark(reader, a.id);
        const left = leftOf(a, m, now);
        if (!left) {
          if (open.length < 100) open.push(json(a, m));
        } else if (left[1] >= now - 7 * DAY && history.length < 60) {
          const done = needs(a) === 'info' || Boolean(a.handledAt);
          history.push({ ...json(a, m), read: true, left: left[0], leftAt: left[1], done, doneHow: a.handledAt ? (a.handledHow ?? 'reply') : null, doneBy: a.handledBy ?? null });
        }
      }
      return { ok: true, now, count: open.filter((a) => a.needs === 'action' || !a.read).length, newCount: open.filter((a) => !a.read).length, open, history };
    }
    if (fn === 'owner_alerts_read') {
      const ids = Array.isArray(args.p_ids) ? args.p_ids : [];
      if (ids.length > 200) throw new Refusal('INVALID');
      let read = 0;
      for (const a of mine) {
        if (!ids.includes(a.id)) continue;
        const m = mark(reader, a.id);
        if (!m.readAt) {
          m.readAt = now;
          read += 1;
        }
      }
      return { ok: true, read };
    }
    const a = mine.find((x) => x.id === args.p_alert);
    if (!a) return { ok: false, error: 'NOT_FOUND' };
    const m = mark(reader, a.id);
    m.readAt = m.readAt ?? now;
    if (fn === 'owner_alert_opened') {
      m.openedAt = m.openedAt ?? now;
      // 0179 (R-1224): "MettleUp opened your records" leaves this person's list once they opened it.
      if (a.kind === 'support_open') m.removedAt = m.removedAt ?? now;
      return { ok: true, opened: true };
    }
    const remove = args.p_remove !== false;
    m.removedAt = remove ? now : null;
    return { ok: true, removed: remove };
  };
  return box;
}

/** The trainer view (0050) and "Member questions" (0053) calls. */
export const QUESTION_FNS = ['owner_trainer_members', 'owner_questions', 'owner_question_count', 'owner_answer_question'];

/**
 * 0050 + 0053 on the pretend server: the owner and the people in `qs.trainers` (by name) may see the trainer pages and
 * every question; anyone else gets TRAINER_ONLY. `qs.on` false: PGRST202. `qs.broken` true: owner_questions answers
 * something that is not an answer (the page's error card). `qs.members`: Training progress's members (R-534).
 */
export function installQuestions(server) {
  const qs = { on: false, broken: false, trainers: new Set(), list: [], members: [] };
  const base = server.answer.bind(server);
  const view = (q) => ({
    id: q.id,
    appId: `app-${q.id}`,
    memberId: q.memberId ?? null,
    name: q.name,
    phone: q.phone ?? null,
    trainerId: null,
    question: q.question,
    askedAt: q.askedAt,
    answer: q.answer ?? null,
    answeredBy: q.answeredBy ?? null,
    answeredAt: q.answeredAt ?? null,
    withdrawn: false,
    open: !q.answer,
  });
  server.answer = (fn, args) => {
    if (!QUESTION_FNS.includes(fn)) return base(fn, args);
    server.calls.push(fn);
    server.log.push({ fn, args });
    if (!qs.on) throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    const p = server.anyone(args.p_key);
    const role = p.role === 'owner' ? 'owner' : qs.trainers.has(p.name) ? 'trainer' : null;
    if (!role) throw new Refusal('TRAINER_ONLY');
    const open = qs.list.filter((q) => !q.answer).length;
    if (fn === 'owner_trainer_members') return { ok: true, role, members: qs.members };
    if (fn === 'owner_question_count') return { ok: true, open };
    if (fn === 'owner_questions') return qs.broken ? [] : { ok: true, role, open, questions: qs.list.map(view) };
    const q = qs.list.find((x) => x.id === args.p_id);
    if (!q) throw new Refusal('NOT_FOUND');
    if (q.answer) throw new Refusal('ALREADY_ANSWERED');
    Object.assign(q, { answer: String(args.p_answer ?? '').trim(), answeredBy: p.name, answeredAt: NOW.getTime() + 1000 });
    return { ok: true, question: view(q) };
  };
  return qs;
}

/**
 * R-584: on a phone, Dark | Light and English | Hinglish sit behind the round "Screen and language" button in the top
 * bar. Picks one the way a person does (opens it, taps, closes it so pictures show the page). A computer has both
 * switches in its top bar. `name`: 'Dark', 'Light', 'English' or 'Hinglish'.
 */
export async function pickInTopBar(page, name) {
  const menu = page.getByRole('button', { name: 'Screen and language' });
  if (await menu.isVisible()) {
    if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click();
    await page.getByRole('group', { name: 'Screen and language' }).getByRole('radio', { name, exact: true }).click();
    await menu.click();
    await expect(page.getByRole('group', { name: 'Screen and language' })).toHaveCount(0);
    return;
  }
  await page.locator('[data-top-bar]').getByRole('radio', { name, exact: true }).click();
}

/**
 * The same, by events only, so it works even under an open sheet (the assistant and question journeys switch colours
 * with a sheet open). `mode`: 'dark' or 'light'.
 */
export async function themeByEvents(page, mode) {
  const label = mode === 'light' ? 'Light' : 'Dark';
  const menu = page.getByRole('button', { name: 'Screen and language' });
  if ((await menu.count()) > 0) {
    await menu.dispatchEvent('click');
    await page.getByRole('group', { name: 'Screen and language' }).getByRole('radio', { name: label, exact: true }).dispatchEvent('click');
    await menu.dispatchEvent('click');
  } else {
    await page.getByRole('radiogroup', { name: 'Screen colours' }).first().getByRole('radio', { name: label }).dispatchEvent('click');
  }
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(mode);
}

/**
 * R-995 item 1: after the member form saves with a plan, the Saved screen comes first. Check it shows the
 * person, then tap "Open {name}’s page". Nothing else is skipped or loosened.
 */
export async function openPageAfterSave(page, name) {
  const saved = page.getByTestId('r995-saved');
  await see(saved, { timeout: 15_000 });
  await expect(saved.getByTestId('r995-saved-title')).toContainText(name.split(' ')[0]);
  await saved.getByTestId('r995-saved-open-page').tap();
  await expect(saved).toHaveCount(0);
}
