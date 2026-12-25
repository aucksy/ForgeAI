/** R-1258: supabase/tests/0203 proves the repair of the old notes with a copy of the migration's two UPDATE commands. The copy stays the same. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, it } from 'vitest';

const updates = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../../../../supabase/${path}`, import.meta.url)), 'utf8')
    .replace(/\r\n/g, '\n')
    .match(/^update public\.member_push_notes n set line[^;]*;/gm);

it('the database test runs the two UPDATE commands of 0203 word for word', () => {
  const real = updates('migrations/0203_private_reply_words.sql');
  expect(real).toHaveLength(2);
  expect(updates('tests/0203_private_reply_words.sql')).toEqual(real);
});
