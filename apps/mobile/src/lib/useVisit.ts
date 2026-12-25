/**
 * R-1287: the visits of a screen. +1 when the screen gets the focus, when the app comes back after
 * AWAY_VISIT_MS or more, and when it comes back on a new day. A share sheet, a picker or a permission box
 * is no visit. 0 = the screen had no focus yet.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

import { todayISO } from './date';
import { isNewVisit } from './firstView';

export function useVisit(): number {
  const [visit, setVisit] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setVisit((v) => v + 1);
      let day = todayISO();
      let leftAt: number | null = null;
      const sub = AppState.addEventListener('change', (state) => {
        if (state !== 'active') {
          leftAt ??= Date.now();
          return;
        }
        const back = (leftAt != null && isNewVisit(Date.now() - leftAt)) || day !== todayISO();
        leftAt = null;
        day = todayISO();
        if (back) setVisit((v) => v + 1);
      });
      return () => sub.remove();
    }, []),
  );
  return visit;
}
