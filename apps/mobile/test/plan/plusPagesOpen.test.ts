/**
 * F217 (0.78.0 review, R-560): with MettleUp Plus switched off, a link (mettleup://plus, mettleup://find-gym) must
 * not open the Plus page (prices, Buy) or the "Find my gym" page ("every feature free"). QA builds keep both open
 * for the cloud phone test (uat-rel-r461-plus.yaml opens the Plus page with the switch off, then on).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-modules-core', () => ({ requireOptionalNativeModule: () => null }));

import { MEMBER_PLAN_GATE_ON } from '@forgeai/theme';

import { plusPagesOpen } from '@/plan/memberPlan';

describe('F217: the Plus and Find my gym pages follow the Plus switch', () => {
  it('store build, switched off: both pages stay closed (R-721 turned the switch on, so the default opens them)', () => {
    expect(MEMBER_PLAN_GATE_ON).toBe(true);
    expect(plusPagesOpen(false)).toBe(true);
    expect(plusPagesOpen(false, false)).toBe(false);
  });

  it('store build, switched on: both pages open', () => {
    expect(plusPagesOpen(false, true)).toBe(true);
  });

  it('QA build with the plan stand-in: open with the switch off and on, for the tests', () => {
    expect(plusPagesOpen(true)).toBe(true);
    expect(plusPagesOpen(true, false)).toBe(true);
    expect(plusPagesOpen(true, true)).toBe(true);
  });

  it('the Plan route is wrapped in the gate (a link lands on the route file itself)', () => {
    const src = readFileSync(resolve(__dirname, '../../src/app', 'plus.tsx'), 'utf8');
    const def = src.match(/export default function (\w+)\(\) \{\s*return \(\s*<PlusPageGate page="[^"]+"[^>]*>/);
    expect(def).not.toBeNull();
  });

  it('R-1060 (I17): Find my gym is the Gym tab door\'s first button, so it opens whatever the plan switch', () => {
    const src = readFileSync(resolve(__dirname, '../../src/app', 'find-gym.tsx'), 'utf8');
    expect(src).not.toMatch(/PlusPageGate/);
  });
});
