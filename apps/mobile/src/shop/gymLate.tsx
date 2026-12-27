/**
 * R-1287 (design 6.3): "Renew my plan" and a fee never wait for the next visit: they are money, and often why the member
 * opened the tab. In time they stand in the "My membership" card, and so do the plan's buttons when the card kept their
 * place from the visit before (membershipKept.ts `planRoom`). Others show at once in a card with no title right under
 * "Check in" (`GymLateMoney`), so nothing above "Check in" moves; the next visit puts them back into the membership card.
 * The part itself stays where it is in the tree and only draws here, so what it knows is kept. Android and iPhone alike.
 */
import { useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/ui';
import { space } from '@/theme/tokens';

import { GymReadyContext } from './gymHeld';
import type { LateKey } from './gymReady';

/** Draws its children in the card under "Check in". */
export function GymLate({ part, children }: { part: LateKey; children: ReactNode }) {
  const late = useContext(GymReadyContext)?.late;
  useLayoutEffect(() => {
    late?.set(part, children);
  });
  useLayoutEffect(() => () => late?.set(part, null), [late, part]);
  return null;
}

/** The place right under "Check in". Nothing is there while no part is late. */
export function GymLateMoney() {
  const late = useContext(GymReadyContext)?.late;
  const [parts, setParts] = useState<[LateKey, ReactNode][]>([]);
  useEffect(() => {
    if (!late) return;
    const draw = (): void => setParts(late.parts() as [LateKey, ReactNode][]);
    draw();
    return late.onChange(draw);
  }, [late]);
  if (parts.length === 0) return null;
  return (
    <View testID="gym-late-money" collapsable={false} accessibilityLiveRegion="polite" style={{ marginTop: space.md }}>
      <Card style={{ gap: space.xs }}>
        {parts.map(([key, node]) => (
          <View key={key}>{node}</View>
        ))}
      </Card>
    </View>
  );
}
