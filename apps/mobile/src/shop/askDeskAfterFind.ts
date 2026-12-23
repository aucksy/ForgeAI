/**
 * join-one-journey B1, B5: "Ask the desk to add me" on Find my gym, for a member who has a gym and whose number no gym
 * has. The search alone leaves no number at her gym, so the proof that the page kept goes there first (0147
 * member_not_on_list), and then the request goes as from the Gym tab card. Shared code: Android and iPhone alike.
 */
import { verifyOutcome } from '@/onboarding/gymFirst';
import { askDeskFromTab } from '@/onboarding/gymFirstApi';

import { keepLooseProof, looseProof, qaFindAnswer } from './findGymApi';
import type { AskDeskAnswer } from './frontDesk';
import { apiClaimPhone, apiMembership, apiNotOnList } from './gymApi';
import { useGymShop } from './gymStore';
import { afterMembershipRead } from './verifyMembership';

/**
 * Adults only (findNoneShows). Null = this phone left that gym meanwhile. With no live proof nothing is sent: the gym
 * could still hold an older number of hers, and the desk would get that one. Never throws.
 */
export async function askDeskAfterFind(): Promise<AskDeskAnswer | null> {
  const key = useGymShop.getState().link?.memberKey;
  if (!key) return null;
  const here = (): boolean => useGymShop.getState().link?.memberKey === key;
  // QA builds: a made-up search has no proof for the server, and its made-up desk answer follows.
  if (qaFindAnswer()) return askDeskFromTab();
  const kept = looseProof();
  if (!kept) return { ok: false, problem: 'NO_PROOF' };
  try {
    const a = await apiNotOnList(key, kept.proof, true);
    if (!here()) return null;
    if (!a.ok) {
      if (a.problem === 'CLAIMABLE') return await linkNow(key, kept.proof, here);
      return { ok: false, problem: a.problem === 'BAD_PROOF' ? 'NO_PROOF' : a.problem };
    }
  } catch (e) {
    console.warn('[find-gym] the desk request failed', e);
    return { ok: false, problem: 'OTHER' };
  }
  return askDeskFromTab();
}

/** The desk added her number a moment ago: link it. The proof stays only when it may still be unused. */
async function linkNow(key: string, proof: string, here: () => boolean): Promise<AskDeskAnswer | null> {
  let outcome = verifyOutcome(await apiClaimPhone(key, proof));
  if (outcome === 'checkMembership' && here()) {
    // No answer: the link may have landed. Read the membership once, as gymFirstApi onProof does.
    const m = await apiMembership(key);
    if (afterMembershipRead(m.ok ? m.data : null) === 'found') outcome = 'found';
  }
  if ((outcome === 'found' || outcome === 'error') && looseProof()?.proof === proof) keepLooseProof(proof, null);
  if (!here()) return null;
  if (outcome === 'found') return { ok: true, linked: true };
  // F475: the gym removed this join: the page lets the gym go, as for the request itself.
  if (outcome === 'gone') return { ok: false, problem: 'GONE' };
  return { ok: false, problem: outcome === 'checkMembership' ? 'OFFLINE' : 'OTHER' };
}
