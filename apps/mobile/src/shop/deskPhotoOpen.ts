/**
 * R-1135 (F584, desk-ask-photo, task C5): when the page "Add your photo" opens by itself: right after "Ask the desk to
 * add me" was sent (Find my gym, the Gym tab, the verify page of the set-up app), and after an ask on the welcome as the
 * first page of the app. The rules: deskPhoto.ts. Shared code: Android and iPhone alike.
 */
import { router } from 'expo-router';

import { adultHere, askWhenDrawn } from '@/onboarding/gymFirstApi';

import type { DeskPhotoFrom, DeskPhotoNext } from './deskPhoto';
import { deskPhotoAfterAsk, markDeskPhotoShown } from './deskPhotoSend';
import type { AskDeskAnswer } from './frontDesk';
import { useGymShop } from './gymStore';

const inGym = (memberId: string): boolean => useGymShop.getState().link?.memberId === memberId;

/** Open the page for this request; it is noted first, so it never opens by itself for this request again. */
export async function openDeskPhoto(next: DeskPhotoNext, from: Exclude<DeskPhotoFrom, 'card'>): Promise<void> {
  await markDeskPhotoShown(next);
  router.push(`/desk-photo?from=${from}` as never);
}

/**
 * The answer to the ask on Find my gym and on the Gym tab card: the photo page, or else the phone's question about
 * notifications, as before; never both (the page asks it when it closes). `here`: she is still on the page that asked;
 * the photo page never opens over another one (a workout), and the card on the Gym tab offers it. Never throws.
 */
export async function afterDeskAsk(r: AskDeskAnswer, memberId: string, here: () => boolean = () => true): Promise<void> {
  if (!r.ok || r.linked) return;
  const next = await deskPhotoAfterAsk(r, memberId, await adultHere());
  if (next && here() && inGym(memberId)) await openDeskPhoto(next, 'ask');
  else askWhenDrawn();
}

/**
 * After the welcome (app/_layout.tsx): the page for the ask that she made there. Not when something else opens (a gym
 * link, a check-in, the pick of a gym), when she is verified meanwhile, in another gym, or under 18: the card on the
 * Gym tab is the way then.
 */
export async function deskPhotoAfterWelcome(next: DeskPhotoNext, i: { waits: boolean; verified: boolean; live: () => boolean }): Promise<void> {
  if (i.waits || i.verified || !(await adultHere())) return;
  if (i.live() && inGym(next.memberId)) await openDeskPhoto(next, 'welcome');
}
