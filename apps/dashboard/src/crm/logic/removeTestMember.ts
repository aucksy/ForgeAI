/**
 * R-915 (owner, 5 Dec 2026: "I want to remove them completely"): "Remove test member", test gyms only.
 * The words (approved on the board docs/designs/R-915-board.dc.html, 5 Dec 2026) and the pure rules behind the
 * button: when it shows, when it is locked by changes still saving, and which words each server refusal gets.
 * The server (supabase 0132 owner_remove_test_member) decides everything again; these only shape the screen.
 */

/** Every line the owner reads. member-words: approved with the board; keep exactly. */
export const REMOVE_TEST_WORDS = {
  button: 'Remove test member', // member-words
  caption: 'This button only shows on your test gym.', // member-words
  title: (name: string) => `Remove ${name} completely?`, // member-words
  body1: (name: string) =>
    `This removes ${name} from this gym and deletes everything about them here: memberships, payments and receipts, check-ins, enquiries, app link, messages, shop orders and alerts.`, // member-words
  body2a: 'You cannot undo this.', // member-words
  body2b: 'Their workouts stay in their own MettleUp app, and they can join again as a new member with your gym code.', // member-words
  keep: 'Keep member', // member-words
  remove: 'Remove member', // member-words
  removing: 'Removing…', // member-words
  done: (name: string) => `You removed ${name} completely. They can now join again as a new member.`, // member-words
  errOther: (name: string) => `We could not remove ${name}. Check your internet connection and try again.`, // member-words
  errRealGym:
    'You can only remove a member completely on a test gym. On a real gym, use "Archive member" to hide them while keeping their details.', // member-words
  errOwnerOnly: 'Only the gym owner can remove a test member. Ask the owner to sign in and try again.', // member-words
  errSaving: (name: string) =>
    `Some edits for ${name} on this computer are still saving to the internet. Wait a moment for them to finish saving, then try again.`, // member-words
} as const;

/** What the button needs to know. `status`: the server's owner_test_gym_status (null = not known / older server). */
export interface RemoveShowInput {
  status: boolean | null;
  role: 'owner' | 'staff';
  demo: boolean;
}

/** The button shows only for the owner, on a gym the server calls a test gym, never in the "Start demo" gym. PURE. */
export function canShowRemove(_i: RemoveShowInput): boolean {
  throw new Error('R-915: not built yet');
}

/** The refusal codes the server sends, plus the panel's own "changes still saving". */
export type RemoveRefusal = 'NOT_TEST_GYM' | 'OWNER_ONLY' | 'SAVING' | 'OTHER';

/** Which refusal an error is. PURE. */
export function removeRefusal(_err: unknown): RemoveRefusal {
  throw new Error('R-915: not built yet');
}

/** The pop-up's error line for an error, naming the member. PURE. */
export function removeErrorWords(_err: unknown, _name: string): string {
  throw new Error('R-915: not built yet');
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
  _memberId: string,
  _waitingIds: ReadonlySet<string>,
  _rows: { memberships: readonly Linked[]; payments: readonly Linked[]; visits: readonly Linked[] },
): boolean {
  throw new Error('R-915: not built yet');
}
