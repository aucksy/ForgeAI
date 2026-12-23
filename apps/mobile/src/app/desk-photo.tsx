/**
 * R-1135 (F584): "Add your photo" (shop/DeskPhotoScreen.tsx). `from` = who opened it: the ask, the end of the welcome,
 * or the link on the Gym tab card (`has=1`: her request has a photo, "Change photo"). `qa=<state>`: test builds only,
 * one state of the page to photograph (membershipQa.ts); a store build ignores it.
 */
import { useLocalSearchParams } from 'expo-router';

import { isQaPlanBuild } from '@/plan/memberPlanStore';
import { deskPhotoFirst, deskPhotoFrom } from '@/shop/deskPhoto';
import { DeskPhotoScreen } from '@/shop/DeskPhotoScreen';
import { qaDeskPhotoStep } from '@/shop/membershipQa';

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

export default function DeskPhotoRoute() {
  const p = useLocalSearchParams<{ from?: string | string[]; has?: string | string[]; qa?: string | string[] }>();
  const from = deskPhotoFrom(one(p.from));
  const home = deskPhotoFirst(from, one(p.has));
  const qa = qaDeskPhotoStep(one(p.qa), isQaPlanBuild());
  // A new state in the link is a new page (a test link can open over the page that is already there).
  return <DeskPhotoScreen key={qa ?? home} from={from} home={home} first={qa ?? home} />;
}
