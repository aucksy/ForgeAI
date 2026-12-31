/**
 * F153, F241, task 2.3b: the ranking inside Feed: the row's words, the server's answer read with care, the own numbers of
 * the past 30 days and `base`, the days without a post (design D1.11, D2.4).
 */
import { describe, expect, it } from 'vitest';

import { addDays } from '@/lib/date';
import { feedSample, rankingSample } from '@/shop/feed/feedQaSample';
import * as R from '@/shop/feed/ranking';

const TODAY = '2026-12-31';
const NOW = Date.parse('2026-12-31T18:40:00+05:30');
const work = (ago: number, id: string, liftedKg = 1000.4, sets = 5) => ({ sessionId: id, dateISO: addDays(TODAY, -ago), liftedKg, sets });

describe('the row in Feed', () => {
  it('its four forms, and the name alone while the place is not known', () => {
    expect(R.rankingRowWords([1, 5])).toBe('Ranking: you are 1st of 5');
    expect(R.rankingRowWords([14, 16])).toBe('Ranking: you are 14th of 16');
    expect(R.rankingRowWords([1, 1])).toBe('Ranking: only you so far');
    expect(R.rankingRowWords(null)).toBe('Ranking: log a workout to get a place');
    expect(R.rankingRowWords(undefined)).toBe('Ranking');
  });
  it('a place from 1 to 21 in words', () => {
    const said = Array.from({ length: 21 }, (_, i) => R.rankingRowWords([i + 1, 30]).replace('Ranking: you are ', '').replace(' of 30', ''));
    expect(said).toEqual(['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th', '13th', '14th', '15th', '16th', '17th', '18th', '19th', '20th', '21st']);
  });
});

describe("the member's own numbers", () => {
  it('30 days with this one, not the 31st; the newest workout counts at once', () => {
    const days = [{ d: addDays(TODAY, -30), w: 1, kg: 9000 }, { d: addDays(TODAY, -29), w: 1, kg: 100 }, { d: TODAY, w: 2, kg: 50 }, { d: addDays(TODAY, 1), w: 1, kg: 7 }];
    expect(R.ownNumbers(days, TODAY)).toEqual({ w: 3, kg: 150 });
    expect(R.ownNumbers([], TODAY)).toEqual({ w: 0, kg: 0 });
  });
  it('one line while nobody else can be seen', () => {
    expect(R.ownLine({ w: 6, kg: 18400 }, 'metric')).toBe('Your past 30 days: 6 workouts, 18,400 kg.');
    expect(R.ownLine({ w: 1, kg: 100 }, 'imperial')).toMatch(/^Your past 30 days: 1 workout, 220 lb\.$/);
  });
});

describe('`base`: the days with workouts that have no post', () => {
  const server = /^[0-9]{4}-[0-9]{2}-[0-9]{2},[1-3],[0-9]{1,5}(;[0-9]{4}-[0-9]{2}-[0-9]{2},[1-3],[0-9]{1,5}){0,29}$/;
  it('newest first, without the workouts with a post, those that wait and those kept private', () => {
    const all = [work(3, 'a'), work(3, 'b'), work(9, 'c'), work(1, 'posted'), work(2, 'waits'), work(3, 'kept')];
    const text = R.baseText(all, new Set(['posted', 'waits', 'kept']), TODAY);
    expect(text).toBe('2026-12-28,2,2001;2026-12-22,1,1000');
    expect(text).toMatch(server);
  });
  it('the 30 days only; a day with a workout each time still fits the rule of the server', () => {
    expect(R.baseText([work(30, 'old'), work(29, 'in')], new Set(), TODAY)).toBe('2026-12-02,1,1000');
    const full = R.baseText(Array.from({ length: 31 }, (_, i) => work(i, `w${i}`)), new Set(), TODAY);
    expect(full.split(';')).toHaveLength(30);
    expect(full).toMatch(server);
  });
  it('at most 3 for a day, no day over 60,000 kg, no workout without a set; nothing left = an empty text', () => {
    expect(R.baseText([1, 2, 3, 4].map((n) => work(5, `d${n}`, 10)), new Set(), TODAY)).toBe('2026-12-26,3,40');
    expect(R.baseText([work(5, 'x', 60_001), work(6, 'y', 0, 0)], new Set(), TODAY)).toBe('');
    expect(R.baseText([work(5, 'x')], new Set(['x']), TODAY)).toBe('');
  });
});

describe('the answer of member_ranking', () => {
  const good = {
    state: 'on', gym: 'Iron House', count: 3, person: 1,
    workouts: { top: [[1, 2, 9], [2, 1, 4]], me: [2, 4], of: 2 },
    kg: { top: [[1, 1, 5000]], me: [1, 5000], of: 1 },
    people: [[2, 'Asha R.', null, 3], [1, 'Kabir D.', null, null]], photos: [], morePhotos: false,
  };
  it('is read into rows, the own place and the people', () => {
    const r = R.rankingFrom(good)!;
    expect(r.workouts).toEqual({ top: [{ place: 1, person: 2, value: 9 }, { place: 2, person: 1, value: 4 }], me: { place: 2, value: 4 }, of: 2 });
    expect(r.people['2']!.name).toBe('Asha R.');
    expect([r.person, r.count, r.morePhotos]).toEqual([1, 3, false]);
  });
  it('a broken answer or another state gives null; one broken row is left out', () => {
    for (const bad of [null, 'x', 7, [], {}, { ...good, state: 'off' }, { ...good, person: 'me' }]) expect(R.rankingFrom(bad)).toBeNull();
    const r = R.rankingFrom({ ...good, workouts: { top: [[1, 2, 9], [2], 'x', [3, 4, -1]], me: 'no', of: 9 }, kg: null })!;
    expect(r.workouts).toEqual({ top: [{ place: 1, person: 2, value: 9 }], me: null, of: 9 });
    expect(r.kg).toEqual({ top: [], me: null, of: 0 });
  });
  it('the pair for the row: only a place inside the list', () => {
    expect(R.rankPairFrom([2, 5])).toEqual([2, 5]);
    for (const bad of [null, [0, 5], [6, 5], ['x', 5], [2]]) expect(R.rankPairFrom(bad)).toBeNull();
  });
  it('the own line stands under the ten only when no row is the own one', () => {
    const r = R.rankingFrom(good)!;
    expect(R.meUnderTheTen(r.workouts, 1)).toBeNull();
    expect(R.meUnderTheTen(rankingSample([4, 15_640], 16, TODAY)!.workouts, 1)).toEqual({ place: 14, value: 4 });
  });
});

describe('the made-up ranking of the pictures', () => {
  it('three people have as many workouts at the places 3, 4 and 5, each a place of its own, by the kg', () => {
    const r = feedSample('five', TODAY, NOW)!.ranking!;
    const rows = r.workouts.top.slice(2, 5);
    expect(rows.map((x) => [x.place, x.value])).toEqual([[3, 23], [4, 23], [5, 23]]);
    const kg = (p: number) => r.kg.top.find((x) => x.person === p)!.value;
    expect(kg(rows[0]!.person)).toBeGreaterThan(kg(rows[1]!.person));
    expect(kg(rows[1]!.person)).toBeGreaterThan(kg(rows[2]!.person));
    expect(rows[0]!.person).toBe(r.person);
  });
  it('the numbers of the pictures agree: the ranking, the challenge of the month and the page of a gym mate', () => {
    const s = feedSample('five', '2026-12-31', Date.parse('2026-12-31T11:00:00+05:30'), { w: 23, kg: 250_260, month: 24 })!;
    expect(s.challenge).toMatchObject({ title: '25 workouts in December', goal: 25, myValue: 24, hit: false, endsOn: '2026-12-31' });
    expect(s.ranking!.workouts.me).toEqual({ place: 3, value: 23 });
    for (const [id, a] of Object.entries(s.persons)) {
      if (a.state !== 'on') throw new Error('no page for ' + id);
      const place = s.ranking!.workouts.top.find((x) => String(x.person) === id);
      // 30 days that end on the 31st lie inside December, so the month has at least as many.
      if (place) expect(a.months['2026-12'], id).toBeGreaterThanOrEqual(place.value);
    }
    expect(feedSample('five', '2027-01-01', NOW, { w: 23, kg: 9, month: 1 })!.challenge).toMatchObject({ title: '5 workouts in January', myValue: 1 });
  });
  it('the row and the page have the same place; alone = one person in the list', () => {
    for (const name of ['five', 'rank14', 'empty']) {
      const s = feedSample(name, TODAY, NOW)!;
      expect(s.rank, name).toEqual([s.ranking!.workouts.me!.place, s.ranking!.workouts.of]);
    }
    expect(feedSample('empty', TODAY, NOW)!.rank).toEqual([1, 1]);
  });
});
