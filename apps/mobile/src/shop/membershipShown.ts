/**
 * TF-121 (20 Dec 2026): "My membership" kept on the phone is always what the Gym tab's card shows.
 *
 * The card showed and kept the QA build's made-up answer (declined, waiting, no plan) or a stand-in plan. The gym
 * reminders' read (syncGymReminders, which runs on every Gym tab visit through refreshGymNow) and the Workout tab's
 * plan-ends card kept the server's own answer over it. Offline, the card then found a kept copy that was not the one
 * on screen (for the QA member a NO_PHONE, dropped as stale after a verify), so it left the online card up with no
 * "No internet. As of ..." line. Whichever save came last won, so the phone test failed on some runs only. Every
 * writer now keeps this one answer. Store builds have no made-up answer and no stand-in: unchanged for members.
 */
import Constants from 'expo-constants';

import { todayISO } from '@/lib/date';

import { qaFoundStandIn } from './findGymApi';
import { hasQaPassStandIn, membershipShownFrom, type MembershipAnswer } from './membership';
import { qaMembershipAnswer } from './membershipQa';

/** The answer the card shows (and the phone keeps) for the server's answer, for this gym link. */
export function membershipShown(server: MembershipAnswer, link: { gymName: string; name: string }): MembershipAnswer {
  return membershipShownFrom(server, {
    qa: qaMembershipAnswer(link.gymName),
    passStandIn: hasQaPassStandIn(Constants.expoConfig?.extra),
    found: qaFoundStandIn(),
    memberName: link.name,
    today: todayISO(),
  });
}
