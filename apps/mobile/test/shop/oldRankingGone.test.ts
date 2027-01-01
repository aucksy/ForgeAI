/**
 * F153, task 3.4: nothing of the old ranking is left in the app. Serves "nothing of the old ranking is left".
 * Reads every text of the source that a member can see (helpers/visibleText.ts). Older entries of What's new keep their words.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { MOBILE_ROOT, sourceFiles, visibleTextOf } from '../helpers/visibleText';

vi.setConfig({ testTimeout: 60_000 });

const OLD = /[Ll]eaderboard|\bA member\b|Let my gym mates see my workouts/;
/** Log lines, which no member sees. */
const LOG = /^\[board\]/;
/**
 * The name of a person whose answer has no name. The server says "A member" too for a name that is empty or not allowed
 * (0239), so the app says the same. It is no row of the old ranking. leaderboard.ts: no page draws its rows any more.
 */
const NO_NAME = new Set(['src/shop/feed/feedAnswer.ts', 'src/shop/feed/FeedPost.tsx', 'src/shop/feed/FeedSheets.tsx', 'src/shop/leaderboard.ts']);

describe('the old ranking is gone', () => {
  it('no text that a member reads has its words', () => {
    const files = sourceFiles(join(MOBILE_ROOT, 'src'), ['.ts', '.tsx']);
    expect(files.length).toBeGreaterThan(500);
    // Only a file that has the words anywhere is parsed: that keeps the test fast.
    const all = files.filter((f) => OLD.test(readFileSync(f, 'utf8'))).flatMap((f) => visibleTextOf(f, MOBILE_ROOT)).filter((t) => t.file !== 'src/lib/whatsNew.ts');
    const hits = all.filter((t) => OLD.test(t.text) && !LOG.test(t.text) && !(t.text === 'A member' && NO_NAME.has(t.file)));
    expect(hits.map((t) => `${t.file}:${t.line} ${t.text}`)).toEqual([]);
  });

  it('its files are gone', () => {
    const gone = ['LeaderboardCard.tsx', 'MateProfileScreen.tsx', 'mateSync.ts', 'mateQaSample.ts', 'useBoardLive.ts', 'useMatesLive.ts'];
    expect(gone.filter((f) => existsSync(join(MOBILE_ROOT, 'src/shop', f)))).toEqual([]);
  });
});
