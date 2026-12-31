/**
 * The age question of a join (first join, a gym that "Find my gym" found, a switch): the first of the tap's questions
 * (onboarding/tapQuestions.ts). A saved age under 18 gives the words and nothing is sent to the gym; null = go on.
 */
import { UNDER18_JOIN_WORDS } from './joinSharing';

export async function under18Stop(): Promise<string | null> {
  const { profileUnder18 } = await import('@/cloud/copySync');
  return (await profileUnder18()) ? UNDER18_JOIN_WORDS : null;
}
