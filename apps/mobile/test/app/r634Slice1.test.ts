/**
 * R-634 slice 1, source checks on the screens (docs/designs/R-634.md section 3). The test lane is
 * node only (no React renderer), so each check reads the screen's source for the branch that draws
 * the failure state, the words the member reads, and the bugs the G2 review found.
 *
 * `open: true` = a known defect (tests first): the check runs as `it.fails` until the build fixes it.
 * Slice 1 is built (G4, 29 Nov 2026): every check is `open: false`, a plain `it` that must keep holding.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../../src');
const read = (f: string) => readFileSync(resolve(ROOT, f), 'utf8').replace(/\r\n/g, '\n');

interface Check {
  name: string;
  has?: RegExp;
  lacks?: RegExp;
  open: boolean;
}

const CHECKS: Record<string, Check[]> = {
  'app/calendar.tsx': [
    { name: 'a failed day read is not turned into an empty list ("No workout that day")', lacks: /getHistoryOnDay\(day\)\.catch\(\(\) => \[\]/, open: false },
    { name: 'a failed day read shows "Couldn\'t load this day" with Try again in the sheet', has: /<LoadError[^>]*what="this day"/, open: false },
    { name: 'a late read for a closed sheet or another day is dropped', has: /dayAsked\.current !== day \|\| dayReq\.current !== req/, open: false },
    { name: 'the count line ("No workouts") only shows when the day was read', has: /subtitle=\{dayOpen\?\.items \? workoutsLine\(/, open: false },
  ],
  'app/edit-profile.tsx': [
    { name: 'a failed load no longer pops "Couldn\'t open your profile" over a blank page', lacks: /tell\('Couldn’t open your profile'/, open: false },
    { name: 'a failed load shows "Couldn\'t load your profile" with Try again', has: /<LoadError[^>]*what="your profile"/, open: false },
    { name: '"no profile yet" writes no error log line', has: /isNoProfileYet\(/, open: false },
    { name: 'a save that fails after leaving tells the member once', has: /tellProfileChangeLost\(\)/, open: false },
    { name: 'the details card only shows once the page loaded (one message for one failure)', has: /\{loaded \? \(/, open: false },
    // R-691 S6: the spinner and the message now share one place on the page, so the check reads that block
    // (G5 8: the second failure has its own block first).
    { name: 'while it loads (or Try again reloads) a spinner shows, never an empty page', has: /\{failed && failedTaps >= 1 \? \([\s\S]*?\) : failed \? \([\s\S]*?<LoadError[\s\S]*?\) : \(\s*<ActivityIndicator/, open: false },
  ],
  'components/settings/ProfileCard.tsx': [
    // R-691 G5 13b: the title from before R-691 is back ("your goal, age and height").
    { name: 'a failed read shows "Couldn\'t load your goal, age and height", never empty locked boxes', has: /<LoadError[^>]*what="your goal, age and height"/, open: false },
    { name: '"no profile yet" stays an empty card with no message', has: /isNoProfileYet\(/, open: false },
    { name: 'the one "change wasn\'t saved" sheet lives here, shared by both cards', has: /export function tellProfileChangeLost\(/, open: false },
    { name: 'its words', has: /Your profile change wasn.t saved['"], ['"]Open Your profile and type it again\./, open: false },
    { name: 'a save that fails after the card closed tells the member', has: /if \(!mounted\.current\) tellProfileChangeLost\(\)/, open: false },
  ],
  'app/measures/index.tsx': [
    // R-691 G5 10: a failed photo read is a warning card ("Couldn't load your photos just now.", the whole card
    // is Try again), and "Add" is hidden while the photos cannot be read.
    { name: 'a failed photo read says "Couldn\'t load your photos just now."', has: /Couldn't load your photos just now\./, open: false },
    { name: 'the header button ("Add") is hidden while the photos cannot be read', has: /action=\{photosDown \? undefined/, open: false },
    { name: 'one message when the whole page failed', has: /photosDown \? \(\s*failed && weights == null \? null : \(/, open: false },
    { name: 'Undo no longer swallows a failure', lacks: /undoBodyWeight\(w\)\.catch\(\(\) => undefined\)/, open: false },
    { name: 'only the part that failed goes back into a fresh Undo bar', has: /setUndo\(\(cur\) => \[\.\.\.left, \.\.\.cur\]\)/, open: false },
    { name: 'the Undo bar says it failed', has: /Couldn.t undo it\. Try again\./, open: false },
  ],
  'app/measures/add.tsx': [
    // R-691 S1/S2 + G5 6-9: the earlier entries are read again quietly at Save; if every try fails, Save still
    // writes nothing and says "Couldn't save just now" ("Still not saved" the second time in a row), names the
    // numbers it kept, and says what Try again does. No reason is shown.
    { name: 'Save writes nothing while the earlier entries are unread', has: /title: notSavedTitle\(\),\s*body: tryAgainLine\(\),/, open: false },
    { name: 'a picture whose date did not move stays added, said honestly', has: /Picture added, but its date didn.t change\. Change it in Progress photos\./, open: false },
    { name: 'pictures that kept their old date at Save are named', has: /kept its old date[\s\S]*kept their old date|kept their old date[\s\S]*kept its old date/, open: false },
    { name: 'a failed date move at Save is not swallowed', lacks: /setPhotoDate\(id, day\)\.catch\(\(\) => undefined\)/, open: false },
  ],
  'app/exercise/[id].tsx': [
    { name: 'a failed merge check is not turned into a silent refusal', lacks: /mergeRefusal\(ex\.id, into\.id\)\.catch\(\(\) => 'not-found'/, open: false },
    { name: 'a failed merge check says so', has: /Couldn.t check these two exercises\. Try again\./, open: false },
  ],
  'app/(tabs)/workout.tsx': [
    { name: 'a failed plan read is tried again like Up next and the week count', has: /\[answers\.up, answers\.kinds, answers\.plan, answers\.goal, answers\.counts, answers\.folders\] as const\)\.includes\('failed'\);[\s\S]*useRereadWhenFailed\(readFailed,/, open: false },
  ],
  'app/import/index.tsx': [
    { name: 'a failed import says where to tell us', has: /If it keeps failing, tell us in Settings → Help and feedback\./, open: false },
  ],
};

describe('R-634 slice 1: member screens show a clear failure state', () => {
  for (const [file, checks] of Object.entries(CHECKS)) {
    describe(file, () => {
      for (const c of checks) {
        const run = () => {
          const src = read(file);
          if (c.has) expect(src).toMatch(c.has);
          if (c.lacks) expect(src).not.toMatch(c.lacks);
        };
        if (c.open) it.fails(`${c.name} (known defect, R-634)`, run);
        else it(c.name, run);
      }
    });
  }
});
