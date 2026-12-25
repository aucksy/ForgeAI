/**
 * A plan's length in words: "1 month", "45 days", "12 months (1 year)". One place for the Plans page and the import
 * preview, so both say the same length the same way (desk-day-fixes, 24 Dec 2026).
 */
import type { DurationUnit } from '../types';
import { t } from '../lang/lang';

export function durationLabel(unit: DurationUnit, count: number): string {
  if (unit === 'day') return count === 1 ? t('1 day') : t('{n} days', { n: count });
  if (count === 12) return t('12 months (1 year)');
  return count === 1 ? t('1 month') : t('{n} months', { n: count });
}
