/**
 * The gym's calls for challenges and the leaderboard (R-133): thin wrappers over the RPCs in
 * supabase/migrations/0037_leaderboard.sql. Every call carries the owner or desk key; the server
 * checks it, keeps each gym (each branch) to its own members and lets only the owner change things.
 * A server without 0037 answers PGRST202 (`isNoSuchFunction`): the screen then says it is not
 * switched on yet.
 */

import {
  boardFromAnswer,
  challengesFromAnswer,
  rewardFrom,
  type BoardAnswer,
  type ChallengePayload,
  type ChallengesAnswer,
  type HitterReward,
} from '../logic/challenges';
import { call } from './api';

export async function getChallenges(key: string): Promise<ChallengesAnswer> {
  return challengesFromAnswer(await call<unknown>('owner_challenges', { p_key: key }));
}

/** Add a challenge, or change one that has not started (`id` given). Throws OWNER_ONLY / INVALID / OVERLAP / SUSPENDED. */
export async function saveChallenge(key: string, challenge: ChallengePayload): Promise<void> {
  await call<unknown>('owner_save_challenge', { p_key: key, p_challenge: challenge });
}

/**
 * F673 (0237): the running challenge ends and the new one starts in one step (`oldId` null: only later ones are in the way).
 * `later`: what happens to the later ones the owner saw. Throws OWNER_ONLY / INVALID / GONE / CHANGED / OVERLAP; then nothing changed.
 */
export async function replaceChallenge(
  key: string,
  oldId: string | null,
  challenge: ChallengePayload,
  later: { do: 'move' | 'cancel'; seen: { id: string; startsOn: string; endsOn: string }[] } | null,
): Promise<void> {
  await call<unknown>('owner_replace_challenge', { p_key: key, p_old: oldId, p_challenge: challenge, p_later: later });
}

/** Cancel a challenge that has not finished. Throws OWNER_ONLY / INVALID / SUSPENDED. */
export async function cancelChallenge(key: string, id: string): Promise<void> {
  await call<unknown>('owner_cancel_challenge', { p_key: key, p_id: id });
}

export async function getBoard(key: string): Promise<BoardAnswer> {
  return boardFromAnswer(await call<unknown>('owner_board', { p_key: key }));
}

/** Hide a member from (or show them again on) the members' leaderboard. Owner only. */
export async function hideOnBoard(key: string, memberId: string, hidden: boolean): Promise<void> {
  await call<unknown>('owner_hide_on_board', { p_key: key, p_member: memberId, p_hidden: hidden });
}

/** R-1369 (0222): the owner gave this prize by hand: mark it (or take the mark back). No plan changes. Throws NOT_OWNER / GONE. */
export async function markPrizeByHand(key: string, challengeId: string, memberId: string, undo: boolean): Promise<HitterReward | null> {
  return rewardFrom(await call<unknown>('owner_challenge_prize_by_hand', { p_key: key, p_challenge: challengeId, p_member: memberId, p_undo: undo }));
}

/**
 * 0048: the owner gives (give true) or skips one finished challenge's winner's free days. Answers the
 * winner's reward as it is now. Throws NOT_OWNER / GONE / SUSPENDED.
 */
export async function confirmChallengeReward(key: string, challengeId: string, memberId: string, give: boolean): Promise<HitterReward | null> {
  return rewardFrom(
    await call<unknown>('owner_confirm_challenge_reward', { p_key: key, p_challenge: challengeId, p_member: memberId, p_give: give }),
  );
}
