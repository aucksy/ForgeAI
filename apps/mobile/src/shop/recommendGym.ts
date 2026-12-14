/**
 * R-263 (owner, 1 Nov 2026): the Gym tab's no-gym screen says what MettleUp for gyms is, and a member
 * training without a gym (or whose gym is not on MettleUp) can recommend it to their gym, the same
 * funnel as the member website's "Recommend MettleUp to your gym" block (F184). The link carries
 * ?from=member, so the gym owner's lead shows "from a member's shared link" in HQ.
 * Owner rule (same day): complete, simple sentences only; never clipped phrases.
 * Pure: words and the share text only; ShopScreen opens the phone's share menu.
 * R-1060 (prototype e2, D24): the door shows only the button under "No gym? Everything else works without one."; the
 * old title and body are gone.
 */

export const RECOMMEND_LINK = 'https://gyms.mettleup.fit/?from=member';

export const RECOMMEND_BUTTON = 'Recommend MettleUp to my gym';

/**
 * What the share menu sends (WhatsApp and the rest). R-1060 (approved onboarding prototype, `recommend`): a short,
 * personal line from the member; the link says the rest.
 */
export function recommendMessage(): string {
  return `Hi! I track my workouts with MettleUp. Our gym can use it too, free for members: ${RECOMMEND_LINK}`;
}
