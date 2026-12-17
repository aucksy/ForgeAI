/**
 * U1014 (change gym-card-offline-line): what this build shows and keeps for a "My membership" server answer. The Gym
 * tab card, the gym reminders' read and the Workout tab's "Your plan ends" card all keep THIS, so in a test build the
 * kept copy never flips between the made-up answer and the server's own (the flaky offline step of phone test U1014).
 * Store builds: the server answer, unchanged. No expo-constants here (the pass flag is set at start, membershipQa.ts),
 * so every unit test that loads gymReminders still loads.
 */
import { todayISO } from '@/lib/date';

import { qaFoundStandIn } from './findGymApi';
import { membershipThisBuildShows, type MembershipAnswer } from './membership';
import { qaMembershipAnswer, qaPassStandInBuild } from './membershipQa';
import type { GymLink } from './types';

export function membershipForThisBuild(server: MembershipAnswer, link: Pick<GymLink, 'gymName' | 'name'>): MembershipAnswer {
  return membershipThisBuildShows(server, {
    madeUp: qaMembershipAnswer(link.gymName),
    passStandIn: qaPassStandInBuild(),
    found: qaFoundStandIn(),
    memberName: link.name,
    today: todayISO(),
  });
}
