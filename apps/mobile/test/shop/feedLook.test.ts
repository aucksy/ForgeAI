/** F153 Gym feed: the text `sum` of a post, and a gym mate's workout in the shapes of the app's own parts. */
import { describe, expect, it } from 'vitest';

import { sumFrom } from '@/shop/feed/feedAnswer';
import { postFacts, postLogType, postRows, postThumbs, workoutStats } from '@/shop/feed/feedLook';
import { readBody } from '@/shop/feed/feedText';

const MONDAY = '2026-12-28';

describe('sumFrom', () => {
  const SUM = '214,11,96;2026-12-14;3,150,9000.5,300;;2,100,8000,200';
  const filled = (today: string) => sumFrom(SUM, today)!.bars.filter((b) => b.workouts > 0).map((b) => [b.start, b.workouts, b.durationSec, b.volumeKg, b.reps]);

  it('fills the 14 weeks by their Monday; a week that is not there is 0', () => {
    const s = sumFrom(SUM, MONDAY)!;
    expect([s.workouts, s.streak, s.records, s.bars.length]).toEqual([214, 11, 96, 14]);
    expect(filled(MONDAY)).toEqual([['2026-12-14', 3, 9000, 9000.5, 300], ['2026-12-28', 2, 6000, 8000, 200]]);
    expect(s.bars.find((b) => b.start === '2026-12-21')).toMatchObject({ workouts: 0, durationSec: 0, volumeKg: 0, reps: 0 });
  });
  it('read two weeks later: the weeks keep their days, and the streak is over', () => {
    const s = sumFrom(SUM, '2027-01-11')!;
    expect(s.bars.at(-1)!.start).toBe('2027-01-11');
    expect(filled('2027-01-11').map((w) => w[0])).toEqual(['2026-12-14', '2026-12-28']);
    expect([s.workouts, s.streak]).toEqual([214, 0]);
  });
  it('the streak holds in the week after the newest workout', () => {
    expect(sumFrom(SUM, '2027-01-10')!.streak).toBe(11);
  });
  it('no text or a broken one is null', () => {
    const week = '1,1,1,1';
    const broken = [null, '', 'x', '1,2;2026-12-14', '1,1,1', '1,1,1;2026-12-15;' + week, '1,1,1;2026-02-30;' + week, '1,1,1;2026-12-14;1,2,3', '1,1,1;2026-12-14;-1,2,3,4', `1,1,1;2026-09-28;${Array(15).fill(week).join(';')}`, '9'.repeat(600)];
    for (const b of broken) expect(sumFrom(b, MONDAY), String(b)).toBeNull();
  });
});

describe('a gym mate\'s workout in the look of the own one', () => {
  const ex = readBody(['Barbell Bench Press\tbarbell_bench_press\tw\tu20x10,60x8,d45x10', 'Pull-Up\tpull_up\tw\t+5x6,0x8', 'Plank\tplank\tt\t60', 'My lift\t\tw\t-20x8'].join('\n'));
  const post = { name: 'Push 1', day: MONDAY, minutes: 52, kg: 960, records: 2 };

  it('the card: the same words as on the own Profile', () => {
    const f = postFacts(post, ex, 'metric');
    expect([f.title, f.date, f.more]).toEqual(['Push 1', 'Monday, 28 Dec 2026', 'See 1 more exercise']);
    expect(f.stats).toEqual([{ label: 'Time', value: '52 min' }, { label: 'Total kg lifted', value: '960' }, { label: 'Records', value: '2' }]);
    expect(f.rows.map((r) => r.text)).toEqual(['2 sets Barbell Bench Press', '2 sets Pull-Up', '1 set Plank']);
    expect(postThumbs(ex).get(f.rows[0]!.exerciseId)!.catalogKey).toBe('barbell_bench_press');
    expect(workoutStats(f, ex).map((s) => `${s.label} ${s.value}`)).toEqual(['Time 52 min', 'Total kg lifted 960', 'Sets 6', 'Records 2']);
  });
  it('one record: "Record" on the card and on the page of the workout, still the last number', () => {
    const f = postFacts({ ...post, records: 1 }, ex, 'metric');
    expect(f.stats.at(-1)).toEqual({ label: 'Record', value: '1' });
    expect(workoutStats(f, ex).map((s) => s.label)).toEqual(['Time', 'Total kg lifted', 'Sets', 'Record']);
  });
  it('nothing lifted: the reps', () => {
    expect(postFacts({ ...post, kg: 0 }, ex, 'metric').stats[1]).toEqual({ label: 'Reps', value: '40' });
  });
  it('the sets: W, 1, D, and each kind in its own words', () => {
    expect(ex.map(postLogType)).toEqual(['weight_reps', 'reps', 'time', 'assisted']);
    expect(postRows(ex[0]!, 'metric').map((r) => [r.mark, r.text])).toEqual([['W', '20 kg × 10'], ['1', '60 kg × 8'], ['D', '45 kg × 10']]);
    expect(postRows(ex[1]!, 'metric').map((r) => r.text)).toEqual(['+5 kg × 6', '8 reps']);
    expect(postRows(ex[3]!, 'metric').map((r) => r.text)).toEqual(['20 kg × 8']);
  });
});
