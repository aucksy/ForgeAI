// F689 (R-1435): the public stats page counts kilos in the database (supabase 0241, _public_stats_make), which cannot read the
// app's exercise library. Its list of "how an exercise counts" must stay the same as the library.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from 'vitest';

import { CATALOG } from '@/tracker/catalog/catalogData';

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
