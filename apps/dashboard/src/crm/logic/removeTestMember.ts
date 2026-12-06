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
    return t('This button only shows on your test gym.'); // member-words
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
  done: (name: string) => t('You removed {name} completely. They can now join again as a new member.', { name }), // member-words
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
};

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
export type RemoveRefusal = 'NOT_TEST_GYM' | 'OWNER_ONLY' | 'SAVING' | 'OTHER';

/** Which refusal an error is. PURE. */
export function removeRefusal(err: unknown): RemoveRefusal {
  const msg =
    typeof err === 'string' ? err : err && typeof (err as { message?: unknown }).message === 'string' ? (err as { message: string }).message : '';
  for (const code of ['NOT_TEST_GYM', 'OWNER_ONLY', 'SAVING'] as const) {
    if (new RegExp(`(^|[^A-Z_])${code}($|[^A-Z_])`).test(msg)) return code;
  }
  return 'OTHER';
}

/** The pop-up's error line for an error, naming the member. PURE. */
export function removeErrorWords(err: unknown, name: string): string {
  switch (removeRefusal(err)) {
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

/**
 * R-915 fix (6 Dec 2026): the pop-up's one extra line when the name or number of the person being removed is also
 * another person's here; null when nobody collides. PURE. Placeholder until the build (tests first).
 */
export function removeWhoLine(_name: string, _phone: string | null, _others: readonly WhoOther[]): string | null {
  throw new Error('not built yet');
}
