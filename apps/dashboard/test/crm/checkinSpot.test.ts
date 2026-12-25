/** F221: the owner's spot for check-in by location: reading a paste, the 50 m rule, the 7-day count, words and calls. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const callMock = vi.fn();
vi.mock('../../src/crm/shop/api', () => ({ call: (...a: unknown[]) => callMock(...a) }));
vi.mock('../../src/lib/demoLock', () => ({ isDemoLocked: () => false }));

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { CHECKIN_SPOT_WORDS, checkinSpotFrom, nearVisitsIn7Days, readPastedSpot, spotMapUrl, spotProblem } from '../../src/crm/logic/checkinSpot';
import { checkinSpotServer, getCheckinSpot, resetCheckinSpotForTest, saveCheckinSpot, setCheckinSpotOn } from '../../src/crm/shop/checkinSpotApi';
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

  it('saves and switches with the owner key', async () => {
    callMock.mockResolvedValue(answer);
    expect(await saveCheckinSpot('k1', { lat: 19.076, lng: 72.8777, how: 'here', accuracyM: 12 })).toEqual(read);
    expect(callMock).toHaveBeenLastCalledWith('owner_save_checkin_spot', { p_key: 'k1', p_lat: 19.076, p_lng: 72.8777, p_accuracy_m: 12, p_how: 'here' });
    await setCheckinSpotOn('k1', false);
    expect(callMock).toHaveBeenLastCalledWith('owner_set_checkin_spot_on', { p_key: 'k1', p_on: false });
  });
});
