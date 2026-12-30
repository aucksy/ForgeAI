/** R-1425 (F666): what stands on the member card: the name in the profile, the day of the gift, and its fixed words. */
import { useEffect, useState } from 'react';

import { getProfile } from '@/db/repos/userRepo';
import { tinyDate } from '@/lib/date';
import { useMemberPlan } from '@/plan/memberPlanStore';
import { LIFE_CARD } from '@/plan/planWords';

import type { LifeCardWords } from './LifeCard';
import { lifeLookQa } from './lifeLookQa';

export function useLifeCard(): { name: string; day: string; words: LifeCardWords; ready: boolean } {
  const given = useMemberPlan((s) => s.gift?.givenOn ?? null);
  const givenOn = given ?? lifeLookQa().day;
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getProfile()
      .then((p) => {
        if (live) setName((p.name ?? '').trim());
      })
      .catch((e: unknown) => {
        // The card is right without a name too.
        console.warn('[plan] the name for the card did not load', e);
        if (live) setName('');
      });
    return () => {
      live = false;
    };
  }, []);
  const shown = lifeLookQa().name ?? name ?? '';
  // Always with the year: it is the date on a card. "Since 30 Dec 2026".
  const day = givenOn ? LIFE_CARD.since(`${tinyDate(givenOn)} ${givenOn.slice(0, 4)}`) : '';
  return {
    name: shown,
    day,
    ready: name !== null,
    words: { line: LIFE_CARD.line, spoken: [LIFE_CARD.spoken, shown, LIFE_CARD.line, day].filter(Boolean).join('. ') },
  };
}
