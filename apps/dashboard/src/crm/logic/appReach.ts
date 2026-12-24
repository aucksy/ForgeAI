/**
 * R-1186: can a fee request reach this member in the MettleUp app? PURE.
 *
 * The server gives the request to the person it remembers for a proven number (0105, 0121), the same rule as the
 * automatic birthday wish, so `autoWishIds` answers it and the rule is not written a second time.
 */
import type { MemberView } from '../types';
import { autoWishIds } from './autoWish';

/**
 * - 'yes': an app member has this member's proven number, and the server remembers this member (or nobody else has it).
 * - 'no': it cannot reach them. No app, a number that is not proven, a number that two members share with nobody
 *   remembered, or an archived member. So the words never say "does not have the app".
 * - 'maybe': the app list is still loading or could not be read, or the member is not known here.
 */
export type AppReach = 'yes' | 'no' | 'maybe';

/** `views`: the members not archived (store `memberViews`). `appMembers`: null while the list is not read. */
export function appReach(
  memberId: string | null | undefined,
  views: readonly Pick<MemberView, 'member'>[],
  appMembers: Parameters<typeof autoWishIds>[1] | null,
): AppReach {
  if (!memberId || appMembers === null) return 'maybe';
  return autoWishIds(views, appMembers).has(memberId) ? 'yes' : 'no';
}
