/**
 * R-730 (30 Nov 2026, R-724's cloud picture): the words the locked watch shows. The old body repeated the title
 * ("Your watch needs MettleUp Plus") and was cut after "It is free if your" on a small round watch. The new body
 * is three short sentences, one per line block on the watch: what needs Plus, how to get it free, what to do now.
 * The watch splits on sentence ends (WatchCopy.lockLines), so every sentence must stay short.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-modules-core', () => ({ requireOptionalNativeModule: () => null }));

import * as W from '@/plan/planWords';

const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);

describe('R-730 the locked watch words', () => {
  // R-730 tests first on a shared main: expected red until the build, which removes this .fails.
  it.fails('are the agreed words, short enough for a small round watch', () => {
    expect(W.WATCH_LOCKED.title).toBe('MettleUp Plus');
    expect(W.WATCH_LOCKED.text).toBe('The watch app is part of Plus. It is free if your gym uses MettleUp. Keep logging on your phone.');
    // The title already says "MettleUp Plus": the body does not repeat it.
    expect(W.WATCH_LOCKED.text).not.toMatch(/MettleUp Plus/);
    const s = sentences(W.WATCH_LOCKED.text);
    expect(s.length).toBeLessThanOrEqual(3);
    for (const line of s) expect(line.length, line).toBeLessThanOrEqual(40);
    // How to get it (the gym) and what to do meanwhile (the phone).
    expect(W.WATCH_LOCKED.text).toMatch(/gym/);
    expect(W.WATCH_LOCKED.text).toMatch(/phone/);
  });
});
