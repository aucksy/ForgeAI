/** F221: the owner's spot for check-in by location: reading a paste, the 50 m rule, the 7-day count, words and calls. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const callMock = vi.fn();
vi.mock('../../src/crm/shop/api', () => ({ call: (...a: unknown[]) => callMock(...a) }));
vi.mock('../../src/lib/demoLock', () => ({ isDemoLocked: () => false }));

import { HINGLISH } from '../../src/crm/lang/hinglish';
import {
  CHECKIN_SPOT_WORDS,
  checkinSpotFrom,
  locationErrorWords,
  locationInUse,
  nearVisitsIn7Days,
  readPastedSpot,
  spotChangeDone,
  spotMapUrl,
  spotProblem,
  spotRefusal,
} from '../../src/crm/logic/checkinSpot';
import { SPOT_SEEN_KEY, checkinSpotServer, getCheckinSpot, onSpotAnswer, resetCheckinSpotForTest, saveCheckinSpot, setCheckinSpotOn, spotSeenBefore } from '../../src/crm/shop/checkinSpotApi';
import { makeVisit } from './fixtures';

beforeEach(() => {
  callMock.mockReset();
  resetCheckinSpotForTest();
  vi.restoreAllMocks();
});

const MUMBAI = { ok: true, lat: 19.076, lng: 72.8777 };

describe('readPastedSpot', () => {
  it.each(['19.0760, 72.8777', '19.0760,72.8777', '19.0760 72.8777', '  19.0760 ,  72.8777 \n', '(19.0760, 72.8777)', '( 19.0760 72.8777 )'])('reads %j', (text) => {
    expect(readPastedSpot(text)).toEqual(MUMBAI);
  });

  it.each(['https://maps.app.goo.gl/AbC123', 'maps.app.goo.gl/AbC123', 'https://www.google.com/maps/@19.0760,72.8777,17z', 'www.google.com/maps'])('a link: %j', (text) => {
    expect(readPastedSpot(text)).toEqual({ ok: false, problem: 'link' });
  });

  it.each(['', 'Shakti Gym, Andheri', '19.0760', '19.0760, 72.8777, 17', '19.0760, 72.8777 Mumbai', '(19.0760, 72.8777', '19.07.60, 72.8777'])('not a spot: %j', (text) => {
    expect(readPastedSpot(text)).toEqual({ ok: false, problem: 'bad' });
  });

  it.each(['51.5072, -0.1276', '72.8777, 19.0760', '0, 0', '38.1, 72.8', '19.0, 98.1'])('outside India, or the wrong way round: %j', (text) => {
    expect(readPastedSpot(text)).toEqual({ ok: false, problem: 'outside' });
  });
});

describe('spotProblem', () => {
  it('50 m is exact enough, 51 m is not, and an unknown error is not', () => {
    expect(spotProblem(8)).toBeNull();
    expect(spotProblem(50)).toBeNull();
    expect(spotProblem(51)).toBe('notExact');
    expect(spotProblem(null)).toBe('notExact');
    expect(spotProblem(Number.NaN)).toBe('notExact');
  });
});

describe('nearVisitsIn7Days', () => {
  it('counts only visits by location, today and the 6 days before', () => {
    const near = (visitedOn: string) => makeVisit({ visitedOn, source: 'app', how: 'near' });
    const visits = [near('2026-10-17'), near('2026-10-11'), near('2026-10-10'), near('2026-10-18'), makeVisit({ visitedOn: '2026-10-17', source: 'app' }), makeVisit({ visitedOn: '2026-10-17' })];
    expect(nearVisitsIn7Days(visits, '2026-10-17')).toBe(2);
    expect(nearVisitsIn7Days([], '2026-10-17')).toBe(0);
  });
});

describe('the browser gave no location', () => {
  it('only a "no" and a browser without location talk about permission; not available and too slow talk about the device', () => {
    expect(locationErrorWords(1)).toBe(CHECKIN_SPOT_WORDS.blocked);
    expect(locationErrorWords(null)).toBe(CHECKIN_SPOT_WORDS.blocked);
    expect(locationErrorWords(2)).toBe(CHECKIN_SPOT_WORDS.notExact);
    expect(locationErrorWords(3)).toBe(CHECKIN_SPOT_WORDS.notExact);
  });
});

describe('a change with no clear answer', () => {
  const now = (on: boolean, lat = 19.076, lng = 72.8777) => ({ spot: { lat, lng, on, savedAt: 1 }, branches: false });

  it('a clear refusal is told apart from a lost answer', () => {
    expect(spotRefusal('BRANCHES')).toBe('BRANCHES');
    expect(spotRefusal('P0001 NOT_EXACT')).toBe('NOT_EXACT');
    expect(spotRefusal('BAD_SPOT')).toBe('BAD_SPOT');
    expect(spotRefusal('SUSPENDED')).toBe('SUSPENDED');
    for (const text of ['Failed to fetch', 'timed out', 'NO_SPOT', '']) expect(spotRefusal(text)).toBeNull();
  });

  it('a save is done when the same spot is there and on', () => {
    const asked = { lat: 19.076, lng: 72.8777 };
    expect(spotChangeDone(now(true), asked)).toBe(true);
    expect(spotChangeDone(now(true, 19.0760005, 72.8776995), asked)).toBe(true);
    expect(spotChangeDone(now(false), asked)).toBe(false);
    expect(spotChangeDone(now(true, 19.07601), asked)).toBe(false);
    expect(spotChangeDone(now(true, 19.076, 72.87771), asked)).toBe(false);
    expect(spotChangeDone({ spot: null, branches: false }, asked)).toBe(false);
  });

  it('on and off are done when the server says the same', () => {
    expect(spotChangeDone(now(false), { on: false })).toBe(true);
    expect(spotChangeDone(now(true), { on: false })).toBe(false);
    expect(spotChangeDone(now(true), { on: true })).toBe(true);
    expect(spotChangeDone({ spot: null, branches: false }, { on: false })).toBe(false);
  });
});

describe('locationInUse', () => {
  const qr = makeVisit({ source: 'app' });
  const near = makeVisit({ source: 'app', how: 'near' });

  it('not in use: no spot that is on, no visit by location, no day by location', () => {
    expect(locationInUse({ spotOn: false, visits: [], offerMembers: [] })).toBe(false);
    expect(locationInUse({ spotOn: false, visits: [qr], offerMembers: [{ byLocation: 0 }] })).toBe(false);
  });

  it('in use: any one of the three', () => {
    expect(locationInUse({ spotOn: true, visits: [], offerMembers: [] })).toBe(true);
    expect(locationInUse({ spotOn: false, visits: [qr, near], offerMembers: [] })).toBe(true);
    expect(locationInUse({ spotOn: false, visits: [], offerMembers: [{ byLocation: 0 }, { byLocation: 2 }] })).toBe(true);
  });
});

describe('words and link', () => {
  it('the map link holds the two numbers', () => {
    expect(spotMapUrl(19.076, 72.8777)).toBe('https://www.google.com/maps/search/?api=1&query=19.076000,72.877700');
  });

  it('every word of the card has its Hinglish', () => {
    expect(Object.values(CHECKIN_SPOT_WORDS).filter((w) => !(w in HINGLISH))).toEqual([]);
  });
});

describe('the calls', () => {
  const answer = { spot: { lat: 19.076, lng: 72.8777, on: true, savedAt: '2026-10-17T04:30:00.000Z' }, branches: false };
  const read = { spot: { lat: 19.076, lng: 72.8777, on: true, savedAt: Date.parse('2026-10-17T04:30:00.000Z') }, branches: false };

  it('reads no spot, a spot, and a gym with branches; refuses an answer it cannot read', () => {
    expect(checkinSpotFrom({ spot: null, branches: false })).toEqual({ spot: null, branches: false });
    expect(checkinSpotFrom(answer)).toEqual(read);
    expect(checkinSpotFrom({ spot: null, branches: true }).branches).toBe(true);
    expect(() => checkinSpotFrom(null)).toThrow();
    expect(() => checkinSpotFrom({ spot: {}, branches: false })).toThrow();
  });

  it('a server without the calls hides the card, remembered, with no second call', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    callMock.mockRejectedValueOnce({ code: 'PGRST202', message: 'Could not find the function public.owner_checkin_spot in the schema cache' });
    expect(await getCheckinSpot('k1')).toBe('missing');
    expect(checkinSpotServer()).toBe('no');
    expect(await getCheckinSpot('k1')).toBe('missing');
    expect(callMock).toHaveBeenCalledTimes(1);
  });

  it('no internet is thrown and not remembered', async () => {
    callMock.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValueOnce(answer);
    await expect(getCheckinSpot('k1')).rejects.toThrow('Failed to fetch');
    expect(await getCheckinSpot('k1')).toEqual(read);
  });

  describe('the mark that this device had a good answer before', () => {
    afterEach(() => vi.unstubAllGlobals());

    const storage = () => {
      const kept = new Map<string, string>();
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => void kept.set(k, v),
        removeItem: (k: string) => void kept.delete(k),
      });
      return kept;
    };

    it('no mark after a failed first read; set by a good answer, and a later failure keeps it', async () => {
      const kept = storage();
      callMock.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValueOnce(answer).mockRejectedValueOnce(new Error('Failed to fetch'));
      await expect(getCheckinSpot('k1')).rejects.toThrow('Failed to fetch');
      expect(spotSeenBefore()).toBe(false);
      await getCheckinSpot('k1');
      expect(spotSeenBefore()).toBe(true);
      expect(kept.get(SPOT_SEEN_KEY)).toBe('1');
      await expect(getCheckinSpot('k1')).rejects.toThrow('Failed to fetch');
      expect(spotSeenBefore()).toBe(true);
    });

    it('a server without the calls takes the mark away', async () => {
      vi.spyOn(console, 'info').mockImplementation(() => {});
      storage().set(SPOT_SEEN_KEY, '1');
      expect(spotSeenBefore()).toBe(true);
      callMock.mockRejectedValueOnce({ code: 'PGRST202', message: 'Could not find the function public.owner_checkin_spot in the schema cache' });
      expect(await getCheckinSpot('k1')).toBe('missing');
      expect(spotSeenBefore()).toBe(false);
    });

    it('a browser that keeps nothing: the answer still comes, and there is no mark', async () => {
      const no = () => {
        throw new Error('storage is blocked');
      };
      vi.stubGlobal('localStorage', { getItem: no, setItem: no, removeItem: no });
      callMock.mockResolvedValueOnce(answer);
      expect(await getCheckinSpot('k1')).toEqual(read);
      expect(spotSeenBefore()).toBe(false);
    });
  });

  describe('R-1424: who shows the spot hears each answer', () => {
    const heard: unknown[] = [];
    let stop = () => {};
    beforeEach(() => {
      heard.length = 0;
      stop = onSpotAnswer((key, a) => heard.push([key, a]));
    });
    afterEach(() => stop());

    it('a read, a save and a switch are told with the key that asked; a failed read is not', async () => {
      callMock.mockResolvedValueOnce({ spot: null, branches: false }).mockResolvedValueOnce(answer).mockRejectedValueOnce(new Error('Failed to fetch'));
      await getCheckinSpot('k1');
      await saveCheckinSpot('k2', { lat: 19.076, lng: 72.8777, how: 'here', accuracyM: 12 });
      await expect(getCheckinSpot('k1')).rejects.toThrow();
      expect(heard).toEqual([['k1', { spot: null, branches: false }], ['k2', read]]);
    });

    it('a read that started before a save of the same gym is not told: it can be older', async () => {
      let late: (v: unknown) => void = () => {};
      callMock.mockReturnValueOnce(new Promise((ok) => { late = ok; })).mockResolvedValueOnce(answer);
      const slow = getCheckinSpot('k1');
      await saveCheckinSpot('k1', { lat: 19.076, lng: 72.8777, how: 'here', accuracyM: 12 });
      late({ spot: null, branches: false });
      await slow;
      expect(heard).toEqual([['k1', read]]);
    });

    it('S6c: the refusal BRANCHES is told as a gym with branches; another failure of a save is not told', async () => {
      callMock.mockRejectedValueOnce(new Error('BRANCHES')).mockRejectedValueOnce(new Error('Failed to fetch'));
      await expect(setCheckinSpotOn('k1', true)).rejects.toThrow();
      await expect(setCheckinSpotOn('k1', true)).rejects.toThrow();
      expect(heard).toEqual([['k1', { spot: null, branches: true }]]);
    });
  });

  it('saves and switches with the owner key', async () => {
    callMock.mockResolvedValue(answer);
    expect(await saveCheckinSpot('k1', { lat: 19.076, lng: 72.8777, how: 'here', accuracyM: 12 })).toEqual(read);
    expect(callMock).toHaveBeenLastCalledWith('owner_save_checkin_spot', { p_key: 'k1', p_lat: 19.076, p_lng: 72.8777, p_accuracy_m: 12, p_how: 'here' });
    await setCheckinSpotOn('k1', false);
    expect(callMock).toHaveBeenLastCalledWith('owner_set_checkin_spot_on', { p_key: 'k1', p_on: false });
  });
});
