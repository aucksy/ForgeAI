/** R-1424 (F664): when "Let members check in by location" shows in "Set up your gym", and what this browser keeps. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const callMock = vi.fn();
vi.mock('../../src/crm/shop/api', () => ({ call: (...a: unknown[]) => callMock(...a) }));
vi.mock('../../src/lib/demoLock', () => ({ isDemoLocked: () => false }));

import { keptSpotStep, nextShown, spotStepOf } from '../../src/crm/logic/spotStep';
import { resetCheckinSpotForTest, saveCheckinSpot } from '../../src/crm/shop/checkinSpotApi';
import { setSwitchesForTests } from '../../src/crm/gympage/pagesOpen';
import { askSpotStep, openedSetup, resetSpotStepForTests, shownSpotStep, subscribeSpotStep } from '../../src/crm/ui/spotStepStore';

const NO_SPOT = { spot: null, branches: false };
const SAVED = { spot: { lat: 19.076, lng: 72.8777, on: true, savedAt: '2026-10-17T04:30:00.000Z' }, branches: false };
const HERE = { lat: 19.076, lng: 72.8777, how: 'here', accuracyM: 12 } as const;
const KEPT = 'mettleup.spotStep.v1.g1';

describe('the answer as a step', () => {
  it('no spot = open; a spot, on or off = saved; branches or no such call = no step', () => {
    const spot = { lat: 19, lng: 72, on: true, savedAt: 1 };
    expect(spotStepOf({ spot: null, branches: false }, true)).toBe('open');
    for (const newApp of [true, false]) {
      expect(spotStepOf({ spot, branches: false }, newApp)).toBe('saved');
      expect(spotStepOf({ spot: { ...spot, on: false }, branches: false }, newApp)).toBe('saved');
      expect(spotStepOf({ spot, branches: true }, newApp)).toBe('none');
      expect(spotStepOf('missing', newApp)).toBe('none');
    }
  });

  it('S15: no spot, and the new member app is not out = no step', () => {
    expect(spotStepOf({ spot: null, branches: false }, false)).toBe('none');
  });

  it('a kept value that we did not write is no value', () => {
    expect(['open', 'saved', 'none', 'x', '', null].map(keptSpotStep)).toEqual(['open', 'saved', 'none', null, null, null]);
  });

  it('S6b: a new step waits until the list is opened; a step that shows follows every answer', () => {
    expect(nextShown(null, 'open', false)).toBeNull();
    expect(nextShown('none', 'open', false)).toBe('none');
    expect(nextShown(null, 'open', true)).toBe('open');
    expect(nextShown('open', 'saved', false)).toBe('saved');
    expect(nextShown('saved', 'none', false)).toBe('none');
  });
});

describe('what this browser shows and keeps', () => {
  let kept: Map<string, string>;
  const answers = () => new Promise((ok) => setTimeout(ok, 0));

  beforeEach(() => {
    callMock.mockReset();
    resetCheckinSpotForTest();
    resetSpotStepForTests();
    setSwitchesForTests({ newApp: true });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    kept = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('S6b: the first answer is kept, and shows when the owner opens the list', async () => {
    callMock.mockResolvedValue(NO_SPOT);
    let told = 0;
    const stop = subscribeSpotStep(() => (told += 1));
    askSpotStep('g1', 'k1');
    await answers();
    expect(kept.get(KEPT)).toBe('open');
    expect(shownSpotStep('g1')).toBeNull();
    expect(told).toBe(0);
    openedSetup('g1');
    expect(shownSpotStep('g1')).toBe('open');
    expect(told).toBe(1);
    stop();
  });

  it('S15, S16: before the app is out there is no step, also in the opened list; after the signal it shows with no deploy', async () => {
    setSwitchesForTests({ newApp: false });
    callMock.mockResolvedValue(NO_SPOT);
    openedSetup('g1');
    askSpotStep('g1', 'k1');
    await answers();
    expect(shownSpotStep('g1')).toBe('none');
    expect(kept.get(KEPT)).toBe('none');
    setSwitchesForTests({ newApp: true });
    expect(shownSpotStep('g1')).toBe('open');
    expect(kept.get(KEPT)).toBe('open');
  });

  it('S16: on another page the menu does not move in that visit; the next opening has the step', async () => {
    setSwitchesForTests({ newApp: false });
    callMock.mockResolvedValue(NO_SPOT);
    askSpotStep('g1', 'k1');
    await answers();
    setSwitchesForTests({ newApp: true });
    expect(shownSpotStep('g1')).toBe('none');
    expect(kept.get(KEPT)).toBe('open');
    resetSpotStepForTests();
    expect(shownSpotStep('g1')).toBe('open');
  });

  it('S16: the list was open before, and the signal comes on another page: the menu does not move', async () => {
    setSwitchesForTests({ newApp: false });
    callMock.mockResolvedValue(NO_SPOT);
    const closed = openedSetup('g1');
    askSpotStep('g1', 'k1');
    await answers();
    closed();
    setSwitchesForTests({ newApp: true });
    expect(shownSpotStep('g1')).toBe('none');
    openedSetup('g1');
    expect(shownSpotStep('g1')).toBe('open');
  });

  it('S17: a spot that was saved before the app is out stays a done step', async () => {
    setSwitchesForTests({ newApp: false });
    callMock.mockResolvedValue(SAVED);
    openedSetup('g1');
    askSpotStep('g1', 'k1');
    await answers();
    expect(shownSpotStep('g1')).toBe('saved');
    expect(kept.get(KEPT)).toBe('saved');
  });

  it('S18: a step that this browser showed stays when a later answer says no, and at the next opening', async () => {
    callMock.mockResolvedValue(NO_SPOT);
    openedSetup('g1');
    askSpotStep('g1', 'k1');
    await answers();
    setSwitchesForTests({ newApp: false });
    expect(shownSpotStep('g1')).toBe('open');
    resetSpotStepForTests();
    askSpotStep('g1', 'k1');
    await answers();
    expect(shownSpotStep('g1')).toBe('open');
    expect(kept.get(KEPT)).toBe('open');
  });

  it('S19: the answer about the app comes last: the open list gets the step with no reload', async () => {
    setSwitchesForTests(undefined);
    callMock.mockResolvedValue(NO_SPOT);
    openedSetup('g1');
    askSpotStep('g1', 'k1');
    await answers();
    expect(shownSpotStep('g1')).not.toBe('open');
    let told = 0;
    const stop = subscribeSpotStep(() => (told += 1));
    setSwitchesForTests({ newApp: true });
    expect(shownSpotStep('g1')).toBe('open');
    expect(told).toBe(1);
    stop();
  });

  it('S7: at the next opening the kept step shows at once; a failed read keeps it', async () => {
    kept.set(KEPT, 'open');
    callMock.mockRejectedValue(new Error('Failed to fetch'));
    expect(shownSpotStep('g1')).toBe('open');
    askSpotStep('g1', 'k1');
    await answers();
    expect(shownSpotStep('g1')).toBe('open');
    expect(kept.get(KEPT)).toBe('open');
  });

  it('S2: the save of the card ticks the step; an answer for another gym changes nothing here', async () => {
    kept.set(KEPT, 'open');
    callMock.mockResolvedValueOnce(NO_SPOT).mockResolvedValue(SAVED);
    askSpotStep('g1', 'k1');
    await answers();
    await saveCheckinSpot('someone else', HERE);
    expect(shownSpotStep('g1')).toBe('open');
    await saveCheckinSpot('k1', HERE);
    expect(shownSpotStep('g1')).toBe('saved');
    expect(kept.get(KEPT)).toBe('saved');
  });

  it('S6, S6c: branches, or a server without the calls, take the step away', async () => {
    kept.set(KEPT, 'saved');
    callMock.mockResolvedValueOnce({ ...SAVED, branches: true });
    askSpotStep('g1', 'k1');
    await answers();
    expect(shownSpotStep('g1')).toBe('none');
    kept.set('mettleup.spotStep.v1.g2', 'open');
    callMock.mockRejectedValueOnce({ code: 'PGRST202', message: 'Could not find the function public.owner_checkin_spot in the schema cache' });
    askSpotStep('g2', 'k2');
    await answers();
    expect(shownSpotStep('g2')).toBe('none');
  });

  it('S6d: asked once in an opening; again when the tab comes back, after a minute, until a spot is saved', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    callMock.mockResolvedValueOnce(NO_SPOT).mockResolvedValue(SAVED);
    askSpotStep('g1', 'k1');
    askSpotStep('g1', 'k1');
    askSpotStep('g1', 'k1', true);
    await answers();
    expect(callMock).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(1_061_000);
    askSpotStep('g1', 'k1');
    expect(callMock).toHaveBeenCalledTimes(1);
    askSpotStep('g1', 'k1', true);
    await answers();
    expect(callMock).toHaveBeenCalledTimes(2);
    clock.mockReturnValue(1_200_000);
    askSpotStep('g1', 'k1', true);
    expect(callMock).toHaveBeenCalledTimes(2);
  });

  it('a browser that keeps nothing still shows the step in this visit', async () => {
    const no = () => {
      throw new Error('storage is blocked');
    };
    vi.stubGlobal('localStorage', { getItem: no, setItem: no, removeItem: no });
    callMock.mockResolvedValue(NO_SPOT);
    openedSetup('g1');
    askSpotStep('g1', 'k1');
    await answers();
    expect(shownSpotStep('g1')).toBe('open');
  });
});
