/**
 * R-915 (owner, 5 Dec 2026: "I want to remove them completely"): "Remove test member", test gyms only.
 * The words (approved on the board docs/designs/R-915-board.dc.html, 5 Dec 2026) and the pure rules behind the
 * button: when it shows, when it is locked by changes still saving, and which words each server refusal gets.
 * The server (supabase 0132 owner_remove_test_member) decides everything again; these only shape the screen.
 */

import { t } from '../lang/lang';

/**
 * Every line the owner reads. member-words: approved with the board; keep exactly. Each goes through t() (Hinglish twin in
 * lang/hinglish.ts), so these are getters / functions read at the moment the screen draws.
 */
export const REMOVE_TEST_WORDS = {
  get button() {
    return t('Remove test member'); // member-words
  },
  get caption() {
    // F395: one caption under both buttons ("Start as a new member" and "Remove test member").
    return t('These buttons only show on your test gym.'); // member-words
  },
  title: (name: string) => t('Remove {name} completely?', { name }), // member-words
  body1: (name: string) =>
    t(
      'This removes {name} from this gym and deletes everything about them here: memberships, payments and receipts, check-ins, enquiries, app link, messages, shop orders and alerts.',
      { name },
    ), // member-words
  get body2a() {
    return t('You cannot undo this.'); // member-words
  },
  get body2b() {
    return t('Their workouts stay in their own MettleUp app, and they can join again as a new member with your gym code.'); // member-words
  },
  get keep() {
    return t('Keep member'); // member-words
  },
  get remove() {
    return t('Remove member'); // member-words
  },
  get removing() {
    return t('Removing…'); // member-words
  },
  done: (name: string) => t('You removed {name} and everything your gym had about them. Their MettleUp app account and workouts stay, and they can join your gym again as a new member with your gym code.', { name }), // member-words
  errOther: (name: string) => t('We could not remove {name}. Check your internet connection and try again.', { name }), // member-words
  get errRealGym() {
    return t(
      'You can only remove a member completely on a test gym. On a real gym, use "Archive member" to hide them while keeping their details.',
    ); // member-words
  },
  get errOwnerOnly() {
    return t('Only the gym owner can remove a test member. Ask the owner to sign in and try again.'); // member-words
  },
  errSaving: (name: string) =>
    t(
      'Some edits for {name} on this computer are still saving to the internet. Wait a moment for them to finish saving, then try again.',
      { name },
    ), // member-words
  // F476 (join-answer-fixes, design D4): the lock that protects a possible real member, and the result pop-up.
  errNotTest: (name: string) =>
    t(
      '{name} does not use one of your test numbers, so they may be a real member. We did not delete anything. To test as a new member, join with one of your own test numbers.',
      { name },
    ), // member-words
  sureFresh: (name: string) =>
    t(
      '{name} has no phone number, so we cannot tell if they are a test person or a real member. Nothing is deleted yet. If you go on, their MettleUp account and their records at this gym are deleted for good. To go on, type REMOVE.',
      { name },
    ), // member-words
  sureRemove: (name: string) =>
    t(
      '{name} does not use one of your test numbers, so they may be a real member. If you remove them, their payments, receipts and visits at this gym are deleted for good. To keep their records, use "Archive member" instead. To remove them, type REMOVE.',
      { name },
    ), // member-words
  get typeRemove() {
    return t('Type REMOVE'); // member-words
  },
  resultTitle: (name: string) => t('You removed {name}', { name }), // member-words
  get resultDone() {
    return t('Done'); // member-words
  },
};

/** The owner typed REMOVE in the box (any letter case, spaces around it cut). PURE. */
export function sureTyped(text: string): boolean {
  return text.trim().toUpperCase() === 'REMOVE';
}

/**
 * F395 (owner, 16-17 Dec 2026): "Start as a new member", next to "Remove test member" on the Crispy Curves test gym.
 * It removes the person exactly as "Remove test member" does AND deletes the MettleUp app account made for the test
 * (supabase 0165 owner_start_test_member_fresh). Words: openspec/changes/start-as-new-member/design.md E7 (final).
 * The no-account line names the member app's real path (Profile, Settings, "Erase or start over"), checked against
 * the app's labels at build (tasks.md "Open from build").
 */
export const START_FRESH_WORDS = {
  get button() {
    return t('Start as a new member'); // member-words
  },
  title: (name: string) => t('Start {name} again as a new member?', { name }), // member-words
  body1: (name: string) =>
    t(
      'This removes {name} from this gym and deletes everything about them here, the same as "Remove test member". It also deletes their MettleUp app account and the workouts saved in it.',
      { name },
    ), // member-words
  get body2b() {
    return t(
      'We keep an app account that is also used at a real gym, by gym staff, by another gym member or for MettleUp Plus. We tell you if that happens.',
    ); // member-words
  },
  get confirm() {
    return t('Start as new'); // member-words
  },
  get busy() {
    return t('Starting again…'); // member-words
  },
  get phoneStep() {
    // A template literal: the line holds both ' and " (hinglish.test.ts finds it in this form).
    return t(
      `To clear the app on an Android phone, press and hold the app's icon, tap "App info", then "Storage", then "Clear storage" (some phones say "Clear data"). On an iPhone, delete the app and install it again.`,
    ); // member-words
  },
  done: (name: string) =>
    t('{name} can start again as a new member. We deleted their MettleUp app account. Now clear the app on their phone.', { name }) +
    ' ' +
    START_FRESH_WORDS.phoneStep, // member-words
  kept: (name: string, reason: string) =>
    t(
      'You removed {name} from this gym. We kept their MettleUp app account, because it {reason}. To test as a new member on that phone, clear the app and sign in with a different account.',
      { name, reason },
    ) +
    ' ' +
    START_FRESH_WORDS.phoneStep, // member-words
  mixed: (name: string, count: number, reason: string) =>
    t(
      'You removed {name} from this gym and deleted {count} of their MettleUp app accounts. We kept another one, because it {reason}. To test as a new member on that phone, clear the app and sign in with a different account.',
      { name, count, reason },
    ) +
    ' ' +
    START_FRESH_WORDS.phoneStep, // member-words
  noAccount: (name: string) =>
    t(
      'You removed {name} from this gym. We could not find a MettleUp app account to delete from here. If they used the app on a test phone, open it there. Go to the "Profile" tab, tap "Settings" (the gear at the top right), tap "Erase or start over" under "Your data", tap "Erase all data" and choose "Delete my account".',
      { name },
    ), // member-words
  get reasonStaff() {
    return t('is also used by gym staff'); // member-words
  },
  get reasonPlus() {
    return t('was used for MettleUp Plus'); // member-words
  },
  get reasonRealGym() {
    return t('is also used at a real gym'); // member-words
  },
  get reasonOtherMember() {
    return t('is also used by another gym member'); // member-words
  },
  // 0166 (owner, 17 Dec 2026: "Yes, delete it"): the server no longer keeps an older account. This line stays only
  // for a stored answer from before 0166 (a repeat tap within 30 minutes).
  get reasonOlder() {
    return t('was made before they joined this gym'); // member-words
  },
};

/** Why the server kept an account (0165), in the order the line names the first one. */
export type StartFreshKept = 'STAFF' | 'PLUS' | 'REAL_GYM' | 'OTHER_MEMBER' | 'OLDER';

const KEPT_ORDER: readonly StartFreshKept[] = ['STAFF', 'PLUS', 'REAL_GYM', 'OTHER_MEMBER', 'OLDER'];

function keptReason(code: StartFreshKept): string {
  switch (code) {
    case 'STAFF':
      return START_FRESH_WORDS.reasonStaff;
    case 'PLUS':
      return START_FRESH_WORDS.reasonPlus;
    case 'REAL_GYM':
      return START_FRESH_WORDS.reasonRealGym;
    case 'OTHER_MEMBER':
      return START_FRESH_WORDS.reasonOtherMember;
    default:
      return START_FRESH_WORDS.reasonOlder;
  }
}

/**
 * The one-time line on Members after "Start as a new member" (design E8). Only one reason is named: the first known
 * kept code in the fixed order. Unknown codes are ignored. A repeat answer (again: true) gets the same line. PURE.
 */
export function startFreshDoneWords(name: string, accounts: { reset: number; kept: readonly string[] }): string {
  const reset = Number.isFinite(accounts.reset) && accounts.reset > 0 ? Math.floor(accounts.reset) : 0;
  const first = KEPT_ORDER.find((c) => accounts.kept.includes(c));
  if (first && reset === 0) return START_FRESH_WORDS.kept(name, keptReason(first));
  if (first) return START_FRESH_WORDS.mixed(name, reset, keptReason(first));
  if (reset > 0) return START_FRESH_WORDS.done(name);
  return START_FRESH_WORDS.noAccount(name);
}

/** What the button needs to know. `status`: the server's owner_test_gym_status (null = not known / older server). */
export interface RemoveShowInput {
  status: boolean | null;
  role: 'owner' | 'staff';
  demo: boolean;
}

/** The button shows only for the owner, on a gym the server calls a test gym, never in the "Start demo" gym. PURE. */
export function canShowRemove(i: RemoveShowInput): boolean {
  return i.status === true && i.role === 'owner' && !i.demo;
}

/** The refusal codes the server sends, plus the panel's own "changes still saving". */
export type RemoveRefusal = 'NOT_TEST_GYM' | 'OWNER_ONLY' | 'SAVING' | 'NOT_TEST_PERSON' | 'NEEDS_SURE' | 'OTHER';

/** Which refusal an error is. PURE. */
export function removeRefusal(err: unknown): RemoveRefusal {
  const msg =
    typeof err === 'string' ? err : err && typeof (err as { message?: unknown }).message === 'string' ? (err as { message: string }).message : '';
  for (const code of ['NOT_TEST_GYM', 'OWNER_ONLY', 'SAVING', 'NOT_TEST_PERSON', 'NEEDS_SURE'] as const) {
    if (new RegExp(`(^|[^A-Z_])${code}($|[^A-Z_])`).test(msg)) return code;
  }
  return 'OTHER';
}

/** The pop-up's error line for an error, naming the member. `fresh`: the "Start as a new member" pop-up. PURE. */
export function removeErrorWords(err: unknown, name: string, fresh = false): string {
  switch (removeRefusal(err)) {
    case 'NOT_TEST_PERSON':
      return REMOVE_TEST_WORDS.errNotTest(name);
    case 'NEEDS_SURE':
      return fresh ? REMOVE_TEST_WORDS.sureFresh(name) : REMOVE_TEST_WORDS.sureRemove(name);
    case 'NOT_TEST_GYM':
      return REMOVE_TEST_WORDS.errRealGym;
    case 'OWNER_ONLY':
      return REMOVE_TEST_WORDS.errOwnerOnly;
    case 'SAVING':
      return REMOVE_TEST_WORDS.errSaving(name);
    default:
      return REMOVE_TEST_WORDS.errOther(name);
  }
}

interface Linked {
  id: string;
  memberId: string;
}

/**
 * G2 A3: true while ANY row of this person waits to be sent from this computer: the member entry, or one of their
 * memberships, payments or visits. Removing then would let that row bring them back (the server refuses it now,
 * but the desk would lose what it typed without being told). PURE.
 */
export function removeBlockedByWaiting(
  memberId: string,
  waitingIds: ReadonlySet<string>,
  rows: { memberships: readonly Linked[]; payments: readonly Linked[]; visits: readonly Linked[] },
): boolean {
  if (waitingIds.size === 0) return false;
  if (waitingIds.has(memberId)) return true;
  const mine = (list: readonly Linked[]) => list.some((r) => r.memberId === memberId && waitingIds.has(r.id));
  return mine(rows.memberships) || mine(rows.payments) || mine(rows.visits);
}

/** Someone the screen knows, to tell the person being removed apart from them. */
export interface WhoOther {
  name: string;
  /** Any number format; null when the screen does not know it. */
  phone: string | null;
}

const nameKey = (n: string) => n.trim().toLowerCase().replace(/\s+/g, ' ');
const phoneKey = (p: string | null) => {
  const d = (p ?? '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : null;
};

/**
 * R-915 fix (6 Dec 2026): the pop-up's one extra line when the name or number of the person being removed is also
 * another person's here; null when nobody collides. Only the last 4 digits are shown. PURE.
 */
export function removeWhoLine(name: string, phone: string | null, others: readonly WhoOther[]): string | null {
  const ph = phoneKey(phone);
  const nk = nameKey(name);
  const last4 = ph ? ph.slice(-4) : '';
  if (ph && others.some((o) => phoneKey(o.phone) === ph)) {
    return t('Only {name} is removed, not the other person with the number ending {last4}.', { name, last4 }); // member-words
  }
  if (!others.some((o) => nameKey(o.name) === nk)) return null;
  if (ph) return t('This is the {name} with the number ending {last4}.', { name, last4 }); // member-words
  return t('Only this {name} is removed, not the other {name}.', { name }); // member-words
}
