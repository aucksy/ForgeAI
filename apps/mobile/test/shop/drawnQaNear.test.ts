/**
 * R-1208 (F221) task 3.18, design D10: the page mettleup://qa-plan?near... in a test build. With nearshow=1 it stays open
 * with the test line and "Measure now" (the walk of task 0.3 and the phone flows read it there); every other link goes
 * straight back, and so does each link in a build for members. The page is the real one; what it calls is made up.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  qa: true,
  params: {} as Record<string, string>,
  did: [] as string[],
  line: null as string | null,
  /** Set = the link is still at work until it is called. */
  hold: null as Promise<void> | null,
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', () => {
  const router = { canGoBack: () => true, back: () => void h.did.push('back'), replace: (to: string) => void h.did.push(to) };
  return { useRouter: () => router, useLocalSearchParams: () => h.params };
});
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/ai/qaCoach', () => ({ applyQaCoach: async () => false }));
vi.mock('@/plan/memberPlanStore', () => ({ applyQaPlan: () => false, isQaJoinProofBuild: () => false, isQaPlanBuild: () => h.qa }));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/shop/findGymApi', () => ({ setQaFind: () => undefined, setQaSlow: () => 0 }));
vi.mock('@/shop/membershipQa', () => ({ setQaDesk: () => undefined, setQaMembership: () => undefined }));
vi.mock('@/tracker/services/qaRoutines', () => ({ seedQaRoutines: async () => 0 }));
vi.mock('@/shop/nearCheckInQa', () => ({
  setQaNear: async () => {
    await h.hold;
    h.did.push('set');
    return h.qa;
  },
  qaNearLine: () => h.line,
}));
vi.mock('@/shop/nearCheckInRun', () => ({
  nearGymAsked: async () => void h.did.push('asked'),
  measureNearQa: async () => {
    h.did.push('measured');
    h.line = 'Test build: 84 m away, error 23 m, near';
  },
}));

import QaPlan from '@/app/qa-plan';

import { draw, type Drawn } from '../helpers/draw';

let page: Drawn | null = null;
async function open(params: Record<string, string>): Promise<Drawn> {
  h.params = params;
  page = draw(createElement(QaPlan));
  await page.settle();
  return page;
}
beforeEach(() => {
  Object.assign(h, { qa: true, params: {}, did: [], line: null, hold: null });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('the test page of check-in by location (3.18)', () => {
  it('nearshow=1: it stays, "Measure now" looks once and the line shows; the arrow goes back', async () => {
    const p = await open({ near: 'here', nearshow: '1' });
    expect(h.did).toEqual(['set', 'asked']);
    expect(p.text()).toContain('Test build: no look yet');
    await p.tap('qa-near-measure');
    expect(h.did).toEqual(['set', 'asked', 'measured']);
    expect(p.text()).toContain('Test build: 84 m away, error 23 m, near');
    await p.tap('screen-back');
    expect(h.did.at(-1)).toBe('back');
  });
  it('no button while the link still looks for the place of the phone', async () => {
    let go = (): void => undefined;
    h.hold = new Promise<void>((done) => {
      go = done;
    });
    const p = await open({ near: 'here', nearshow: '1' });
    expect(p.has('qa-near-measure')).toBe(false);
    go();
    await p.settle();
    expect(p.has('qa-near-measure')).toBe(true);
  });
  it('a link without nearshow goes straight back and draws nothing', async () => {
    const p = await open({ near: 'lost' });
    expect(h.did).toEqual(['back', 'set', 'asked']);
    expect(p.words()).toEqual([]);
  });
  it('a build for members goes straight back, also with nearshow=1', async () => {
    h.qa = false;
    const p = await open({ near: 'here', nearshow: '1' });
    expect(h.did).toEqual(['back', 'set']);
    expect(p.words()).toEqual([]);
  });
});
