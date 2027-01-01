// F689 (R-1435): the public stats page counts kilos in the database (supabase 0241, _public_stats_make), which cannot read the
// app's exercise library. Its list of "how an exercise counts" must stay the same as the library.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from 'vitest';

import { COUNTING_ID, unpackCounting, unpackExercise, unpackWorkout } from '@/cloud/pack';
import { CATALOG } from '@/tracker/catalog/catalogData';
import { isLoadMode, isLogType } from '@/tracker/engine/logTypes';
import { barSetKg } from '@/tracker/engine/volume';

const DIR = join(__dirname, '../../../../supabase/migrations');
const SAY =
  'The library changed. Write a new migration with create or replace of _public_stats_make and the new list (pattern 0241), and ask the owner for one live step. Until then only the public stats page can be wrong.';

test('the list in the newest _public_stats_make is the same as the exercise library', () => {
  const file = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort().reverse()
    .find((f) => readFileSync(join(DIR, f), 'utf8').includes('function public._public_stats_make('));
  const list = /-- LIBRARY LIST:[^\n]*\n([\s\S]*?)-- END OF THE LIBRARY LIST/.exec(readFileSync(join(DIR, file!), 'utf8'))![1];
  const inDatabase = [...list.matchAll(/\('([^']+)','([^']+)','([^']+)'\)/g)].map((m) => m.slice(1, 4).join(' ')).sort();
  const inApp = CATALOG.map((e) => [e.key, e.type, e.loadMode ?? 'one']).filter(([, t, m]) => t !== 'weight_reps' || m !== 'one')
    .map((r) => r.join(' ')).sort();
  expect(inApp.length).toBeGreaterThan(100);
  expect(inDatabase, SAY).toEqual(inApp);
});

// The database test (supabase/tests/0241_public_stats_page.sql, part 2) counts made-up workouts to one total. The app reads the
// same saved texts with its own readers and counts them with its own rule: both must come to the same whole number.
test('the app counts the same kilos as the database, on the same saved workouts', () => {
  const sql = readFileSync(join(DIR, '../tests/0241_public_stats_page.sql'), 'utf8').split('-- 1. No row = off.');
  const saved = [...sql[0].matchAll(/\(a, '(\w)', '([^']+)', (?:'([^']*)'|null), 1\)/g)].map(([, kind, id, data]) => ({ kind, id, data: data ?? '' }));
  const inDatabase = Number(/'kg', (\d+)/.exec(sql[1])![1]);

  const list = [...unpackCounting(saved.find((r) => r.kind === 'p' && r.id === COUNTING_ID)!.data)!].sort((x, y) => x[0] - y[0]);
  const newest = new Map(list.map(([, ref, loadMode, logType]) => [ref, { loadMode, logType }]));
  const own = new Map(saved.filter((r) => r.kind === 'x').map((r) => [`x:${r.id}`, unpackExercise(r.data)!]));
  const ruleOf = (ref: string) => {
    const mine = newest.get(ref);
    const typed = own.get(ref);
    const lib = CATALOG.find((e) => `c:${e.key}` === ref);
    return {
      loadMode: [mine?.loadMode, typed?.load_mode, lib?.loadMode].find(isLoadMode) ?? 'one',
      logType: [mine?.logType, typed?.log_type, lib?.type].find(isLogType) ?? 'weight_reps',
    };
  };

  const workouts = saved.filter((r) => r.kind === 'w').flatMap((r) => unpackWorkout(r.data) ?? []);
  const sets = workouts.flatMap((w) => w.sets);
  expect(sets.length).toBeGreaterThan(15);
  let kg = 0;
  for (const s of sets) {
    const loadMode = isLoadMode(s.load_mode) ? s.load_mode : null;
    kg += barSetKg({ weightKg: s.weight_kg, reps: s.reps, isWarmup: s.is_warmup === 1, loadMode }, ruleOf(s.ref));
  }
  expect(Math.round(kg)).toBe(inDatabase);
  expect(inDatabase).toBe(6761);
});
