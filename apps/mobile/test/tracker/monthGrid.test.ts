/** R-1303: the calendar of the monthly report says to a screen reader which days had a workout; before, only numbers. */
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());

import { MonthGrid } from '@/tracker/components/MonthGrid';

/** Every label on the days, in order. The calendar has no state, so its parts are read as they are. */
function labels(n: ReactNode): string[] {
  if (Array.isArray(n)) return n.flatMap(labels);
  if (n == null || typeof n !== 'object' || !('props' in n)) return [];
  const { type, props } = n as ReactElement<{ accessibilityLabel?: string; children?: ReactNode }>;
  const own = type === 'Text' && props.accessibilityLabel ? [props.accessibilityLabel] : [];
  return [...own, ...labels(props.children)];
}

describe('the calendar of the monthly report', () => {
  it('a day with a workout is read as the day and "trained", another only as the day', () => {
    const all = labels(MonthGrid({ month: '2026-12', trained: ['2026-12-05', '2026-12-31'], today: '2026-12-30' }));
    expect(all).toHaveLength(31);
    expect(all.filter((l) => l.includes('trained'))).toEqual(['5, trained', '31, trained']);
    expect(all[5]).toBe('6');
    // Today has a ring that a screen reader cannot see.
    expect(all[29]).toBe('30, today');
    expect(labels(MonthGrid({ month: '2026-12', trained: ['2026-12-30'], today: '2026-12-30' }))[29]).toBe('30, today, trained');
  });
});
