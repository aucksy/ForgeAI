/**
 * R-1200 (D7): "Edit member" says, before saving, that a new number stops the member's plan in the app. `before` is the
 * SAVED number, never what stands in the box; `after` is null until a whole valid number stands there.
 */
import { describe, expect, it } from 'vitest';

import { normalizePhone } from '../../src/crm/logic/members';
import { appNumberStops, NUMBER_STOPS } from '../../src/crm/logic/numberChange';

const OLD = '+919000000001';
const NEW = '+919000000002';
const typed = (text: string) => normalizePhone('+91', text)?.e164 ?? null;

describe('R-1200 D7: appNumberStops', () => {
  it('an app member with this number, and another whole number: yes', () => {
    expect(appNumberStops({ appPhone: OLD, before: OLD, after: NEW })).toBe(true);
    expect(appNumberStops({ appPhone: OLD, before: OLD, after: typed('90000 00002') })).toBe(true);
  });

  it('the old number comes back: no', () => {
    expect(appNumberStops({ appPhone: OLD, before: OLD, after: typed('90000 00001') })).toBe(false);
  });

  it('the number is not whole yet, or the box is empty: no', () => {
    expect(appNumberStops({ appPhone: OLD, before: OLD, after: typed('900000') })).toBe(false);
    expect(appNumberStops({ appPhone: OLD, before: OLD, after: typed('') })).toBe(false);
  });

  it('the app list was not read, a member without the app, or an app member with no verified number: no', () => {
    expect(appNumberStops({ appPhone: null, before: OLD, after: NEW })).toBe(false);
    expect(appNumberStops({ appPhone: null, before: null, after: null })).toBe(false);
    expect(appNumberStops({ appPhone: null, before: null, after: NEW })).toBe(false);
  });

  it('the app has another number than the saved one: this change stops nothing', () => {
    expect(appNumberStops({ appPhone: '+919000000003', before: OLD, after: NEW })).toBe(false);
  });

  it('the sentence, letter by letter', () => {
    expect(NUMBER_STOPS).toBe('{name} uses the MettleUp app with the old number. After you save, their plan and its alerts stop in the app until they verify the new number there.');
  });
});
