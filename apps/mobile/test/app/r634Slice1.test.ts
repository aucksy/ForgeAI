/**
 * R-634 slice 1, source checks on the screens (docs/designs/R-634.md section 3). The test lane is
 * node only (no React renderer), so each check reads the screen's source for the branch that draws
 * the failure state, the words the member reads, and the bugs the G2 review found.
 *
 * `open: true` = not built yet (G3, tests first): the check runs as `it.fails`. The build (G4)
 * makes the screen pass and sets `open: false`, which turns it into a plain `it`.
 * `open: false` from the start = it holds today and must keep holding (a regression guard).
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
    { name: 'a failed day read is not turned into an empty list ("No workout that day")', lacks: /getHistoryOnDay\(day\)\.catch\(\(\) => \[\]/, open: true },
    { name: 'a failed day read shows "Couldn\'t load this day" with Try again in the sheet', has: /<LoadError[^>]*what="this day"/, open: true },
    { name: 'a late read for a closed sheet or another day is dropped', has: /dayAsked\.current !== day/, open: true },
    { name: 'the count line ("No workouts") only shows when the day was read', has: /subtitle=\{dayOpen\?\.items \? workoutsLine\(/, open: false },
  ],
  'app/edit-profile.tsx': [
    { name: 'a failed load no longer pops "Couldn\'t open your profile" over a blank page', lacks: /tell\('Couldn’t open your profile'/, open: true },
    { name: 'a failed load shows "Couldn\'t load your profile" with Try again', has: /<LoadError[^>]*what="your profile"/, open: true },
    { name: '"no profile yet" writes no error log line', has: /isNoProfileYet\(/, open: true },
    { name: 'a save that fails after leaving tells the member once', has: /tellProfileChangeLost\(\)/, open: true },
    { name: 'the details card only shows once the page loaded (one message for one failure)', has: /\{loaded \? \(/, open: false },
  ],
  'components/settings/ProfileCard.tsx': [
    { name: 'a failed read shows "Couldn\'t load these details", never empty locked boxes', has: /<LoadError[^>]*what="these details"/, open: true },
    { name: '"no profile yet" stays an empty card with no message', has: /isNoProfileYet\(/, open: true },
    { name: 'the one "change wasn\'t saved" sheet lives here, shared by both cards', has: /export function tellProfileChangeLost\(/, open: true },
    { name: 'its words', has: /Your profile change wasn.t saved['"], ['"]Open Your profile and type it again\./, open: true },
    { name: 'a save that fails after the card closed tells the member', has: /if \(!mounted\.current\) tellProfileChangeLost\(\)/, open: true },
  ],
  'app/measures/index.tsx': [
    { name: 'a failed photo read shows "Couldn\'t load your photos"', has: /<LoadError[^>]*what="your photos"/, open: true },
    { name: 'the header button ("Add", spoken "Add a progress photo") is hidden when photos failed', has: /action=\{photosDown \? undefined/, open: true },
    { name: 'one message when the whole page failed', has: /photosDown \? \(\s*failed && weights == null \? null : \(?\s*<LoadError/, open: true },
    { name: 'Undo no longer swallows a failure', lacks: /undoBodyWeight\(w\)\.catch\(\(\) => undefined\)/, open: true },
    { name: 'only the part that failed goes back into a fresh Undo bar', has: /setUndo\(left\)/, open: true },
    { name: 'the Undo bar says it failed', has: /Couldn.t undo it\. Try again\./, open: true },
  ],
  'app/measures/add.tsx': [
    { name: 'Save writes nothing while the earlier entries are unread', has: /Couldn.t check that day.s earlier entries, so nothing was saved\. Try again\./, open: true },
    { name: 'a picture whose date did not move stays added, said honestly', has: /Picture added, but its date didn.t change\. Change it in Progress photos\./, open: true },
    { name: 'pictures that kept their old date at Save are named', has: /kept its old date[\s\S]*kept their old date|kept their old date[\s\S]*kept its old date/, open: true },
    { name: 'a failed date move at Save is not swallowed', lacks: /setPhotoDate\(id, day\)\.catch\(\(\) => undefined\)/, open: true },
  ],
  'app/exercise/[id].tsx': [
    { name: 'a failed merge check is not turned into a silent refusal', lacks: /mergeRefusal\(ex\.id, into\.id\)\.catch\(\(\) => 'not-found'/, open: true },
    { name: 'a failed merge check says so', has: /Couldn.t check these two exercises\. Try again\./, open: true },
  ],
  'app/(tabs)/workout.tsx': [
    { name: 'a failed plan read is tried again like Up next and the week count', has: /Promise\.all\(\[upNext, week, planRead\]\)/, open: true },
  ],
  'app/import/index.tsx': [
    { name: 'a failed import says where to tell us', has: /If it keeps failing, tell us in Settings → Help and feedback\./, open: true },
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
