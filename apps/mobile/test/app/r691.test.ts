/**
 * R-691 (R-634 slice 1b; approval page items 14 and 15), source checks on the screens. The design note
 * is docs/designs/R-691.md; each check names its "sees" (S) or "must NOT see" (N) line from section 3.
 *
 * The family (G0): a screen read its data ONCE and the first failure went straight to the member. The
 * cure is `readWithRetry` (tries again after 300 ms, 1 s, 2.5 s) plus `useRereadWhenFailed` (reads
 * again when the app comes back to the front). The family check below fails if any read of the six
 * screens runs without it (G2 added the Progress photos page and the first sign-up page).
 *
 * The test lane is node only (no React renderer), so each check reads the screen's source.
 * `open: true` = written before the build (tests first): the check runs as `it.fails` until the build
 * makes it hold, then it becomes `open: false`, a plain `it` that must keep holding.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../../src');
const raw = (f: string) => readFileSync(resolve(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
/** The source without comments (block, JSX and line comments), so a word in a comment never counts. */
const code = (f: string) =>
  raw(f)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[\s;{}(),])\/\/[^\n]*/g, '$1');

interface Check {
  name: string;
  has?: RegExp;
  lacks?: RegExp;
  open: boolean;
}

const PROFILE = 'app/edit-profile.tsx';
const CARD = 'components/settings/ProfileCard.tsx';
const BODY = 'app/measures/index.tsx';
const ADD = 'app/measures/add.tsx';
const WELCOME = 'onboarding/components/WelcomeScreen.tsx';
const PHOTOS = 'app/photos/index.tsx';
const CHIPS = 'components/settings/ChipGroup.tsx';

const CHECKS: Record<string, Check[]> = {
  [PROFILE]: [
    { name: 'family: the page read is tried again before it fails (S5)', has: /readWithRetry\([\s\S]{0,160}qaRead\('profile\/read'/, open: false },
    { name: 'a failed page reads again when the app comes back to the front (S7)', has: /useRereadWhenFailed\(/, open: false },
    { name: 'the failure is "Couldn\'t load your profile" + Try again, with no second line (S6, G2 critic 16, promises 7)', has: /<LoadError compact what="your profile" onRetry=\{tryAgain\} \/>/, lacks: /Your details are safe/, open: false },
    { name: 'a person icon sits above the failure (S6, B6)', has: /<Icon name="person"[\s\S]{0,400}<LoadError/, open: false },
    { name: 'after the second failed Try again, the next step names the real place to tell us (S9, G2 critic 14, promises 8)', has: /It still isn't loading\. Close the app and open it again\. If it keeps failing, tell us in Settings → Help and feedback\./, lacks: /or message us/, open: false },
    { name: '"No profile yet" never shows the error: the spinner stays and the page reads again every 5 s (S6b, G2 critic 16)', has: /if \(noProfile\) \{[\s\S]{0,240}setTimeout\(\(\) => setAttempt\(\(a\) => a \+ 1\), NO_PROFILE_REREAD_MS\)/, open: false },
    { name: 'the 5 s wait for "No profile yet" is named once (S6b)', has: /const NO_PROFILE_REREAD_MS = 5_000;/, open: false },
    { name: 'a failed or still-empty page reads again on app front and after a save (S6b, S7)', has: /useRereadWhenFailed\(failed \|\| waiting, /, open: false },
    { name: 'coming back to this page from another page reads again while it failed (S7, G2 critic 7)', has: /useFocusEffect\(\s*useCallback\(\(\) => \{\s*if \(stuck\.current\) setAttempt\(\(a\) => a \+ 1\);/, open: false },
    { name: 'the Link example is short enough for the largest text (S18)', has: /placeholder="instagram\.com\/you"/, open: false },
    { name: 'the old cut-off Link example is gone (S18)', lacks: /instagram\.com\/yourname/, open: false },
  ],
  [CARD]: [
    { name: 'family: the details read is tried again before it fails (S10)', has: /readWithRetry\([\s\S]{0,160}qaRead\('profile\/details-read'/, open: false },
    { name: 'a failed card reads again when the app comes back to the front (S13)', has: /useRereadWhenFailed\(/, open: false },
    { name: 'the failure names what the card holds: "Couldn\'t load your fitness details" (S11)', has: /<LoadError[^>]*what="your fitness details"/, open: false },
    { name: 'the failure has no second line (S11, G2 critic 16, promises 7)', has: /<LoadError compact what="your fitness details" onRetry=\{tryAgain\} \/>/, lacks: /Your details are safe/, open: false },
    { name: 'the mobile number read is tried again too, so a hiccup never empties the box (S10, G2 critic 6)', has: /readWithRetry\(\(\) => getMemberPhone\(\), \{/, open: false },
    { name: 'a quiet retry no longer swaps the card for a short spinner box (S12, G2 critic 18)', lacks: /if \(alive\) setRetrying\(true\)/, open: false },
    { name: 'while the card reads, a small spinner sits beside "Mobile number (optional)" (S12)', has: /Mobile number \(optional\)<\/Text>\s*\{reading \? \(\s*<ActivityIndicator/, open: false },
    { name: 'while the card reads, no Goal or Experience is shown as picked (S12, G2 critic 18)', has: /selectedId=\{profile\?\.goal \?\? null\}[\s\S]*selectedId=\{profile\?\.experience \?\? null\}/, lacks: /\?\? 'muscle'|\?\? 'beginner'/, open: false },
    { name: 'while Try again works, the spinner card is the size of the failure card (S12, G2 critic 18)', has: /opacity: 0[\s\S]{0,300}<LoadError compact what="your fitness details" onRetry=\{noop\} \/>/, lacks: /minHeight: 96/, open: false },
    { name: 'the old title that left out the mobile number is gone (S11)', lacks: /what="your goal, age and height"/, open: false },
    { name: 'while Try again works, a spinner shows in the card (S12)', has: /<ActivityIndicator/, open: false },
    { name: 'the label is "Mobile number (optional)" (S15)', has: />\s*Mobile number \(optional\)\s*</, open: false },
    { name: 'the old capitals label is gone (S15)', lacks: /Mobile number · optional/, open: false },
    { name: 'the help line says only what is true: this phone, its Google backup, Find my gym (S16, G2 critic 1, promises 1-3)', has: /Any country\. It is kept on this phone, and in your phone's own Google backup if that is on\. Find my gym fills it in for you\./, open: false },
    { name: 'the untrue lines are gone: "stays on this phone", "Your gym sees it after you join" (S16)', lacks: /It stays on this phone|Your gym sees it after you join/, open: false },
    { name: 'the old "once you link one" help line is gone (S16)', lacks: /once you link one/, open: false },
    { name: 'no fixed empty row at the top of the card (S17)', lacks: /columnGap: space\.sm, minHeight: 20, marginBottom: space\.sm/, open: false },
    { name: 'the Age label is "Age (optional)" in normal letters (S15b)', has: /<Text style=\{boxLabel\(\)\}>Age \(optional\)<\/Text>/, open: false },
    { name: 'the Height label is "Height in cm (optional)" / "Height in inches (optional)" (S15b)', has: /<Text style=\{boxLabel\(\)\}>\{units === 'imperial' \? 'Height in inches \(optional\)' : 'Height in cm \(optional\)'\}<\/Text>/, open: false },
    { name: 'the old capitals Age and Height labels are gone (N3)', lacks: /· optional/, open: false },
    { name: 'the mobile label uses the same box-label style as Age and Height (S15b)', has: /<Text style=\{\[boxLabel\(\), \{ flexShrink: 1, marginBottom: 0 \}\]\}>Mobile number \(optional\)<\/Text>/, open: false },
  ],
  [BODY]: [
    { name: 'family: the weights and measures read is tried again before it fails', has: /readWithRetry\([\s\S]{0,200}getBodyWeightHistory/, open: false },
    { name: 'the weights read has its own QA failure switch, so a phone test can show it (S19b, G2 critic 10)', has: /qaRead\('body\/measures-read', getBodyWeightHistory\)/, open: false },
    { name: 'Try again shows the loading shape at once, so a second tap is not possible (S19b, G2 critic 9)', has: /const retryMeasures = \(\): void => \{\s*setFailed\(false\);\s*load\(\);\s*\};[\s\S]*<LoadError what="your measures" onRetry=\{retryMeasures\} \/>/, open: false },
    { name: 'a newer read always wins over an older one (S19b, G2 critic 9)', has: /const mine = \+\+readGen\.current;[\s\S]{0,200}const wanted = \(\) => alive && readGen\.current === mine;/, open: false },
    { name: 'family: the photos read is tried again before it fails (S19)', has: /readWithRetry\([\s\S]{0,160}qaRead\('body\/photos-read'/, open: false },
    { name: 'the photos failure says "Couldn\'t load them just now." (S20)', has: /Couldn't load them just now\./, open: false },
    { name: 'a screen reader hears "Try loading your progress photos again" (S20, N2, promises 11)', has: /accessibilityLabel="Try loading your progress photos again"/, lacks: /Try again: Couldn't load your photos/, open: false },
    { name: '"photos" is no longer said twice on the failure (N2)', lacks: /<LoadError[^>]*what="your photos"/, open: false },
    { name: '"Add" next to Progress photos stays shown while the photos are down (S21)', lacks: /action=\{photosDown \? undefined/, open: false },
    { name: 'while Try again works, a small spinner shows in the photos card (S22)', has: /<ActivityIndicator/, open: false },
  ],
  [WELCOME]: [
    { name: 'the sign-up name label is "Your name" in normal letters (S25)', has: /<Text style=\{boxLabel\(\)\}>Your name<\/Text>/, open: false },
    { name: 'the sign-up mobile label is "Mobile number (optional)" in normal letters (S25)', has: /<Text style=\{boxLabel\(\)\}>Mobile number \(optional\)<\/Text>/, open: false },
    { name: 'the sign-up help line is the same as Your profile, word for word (S26, G2 promises 1-3)', has: /Any country\. It is kept on this phone, and in your phone's own Google backup if that is on\. Find my gym fills it in for you\./, open: false },
    { name: 'the untrue lines are gone, "Add or remove it any time" too (S26, promises 2)', lacks: /It stays on this phone|Your gym sees it after you join|Add or remove it any time/, open: false },
    { name: 'the two sign-up failures say "Couldn\'t" (S25b, G2 critic 12)', has: /Couldn't save your details\. Please try again\.[\s\S]*Couldn't load the demo\. Please try again\./, open: false },
    { name: 'the old capitals label and "once you link one" are gone (N4)', lacks: /Mobile number · optional|once you link one/, open: false },
  ],
  [ADD]: [
    { name: 'family: the earlier entries are read again quietly at Save (S1)', has: /readWithRetry\([\s\S]{0,200}getBodyWeightHistory/, open: false },
    { name: 'if every try fails: "Couldn\'t save just now" (S2)', has: /Couldn't save just now/, open: false },
    { name: 'and "The numbers you typed are still filled in on this page." (S2, S4, G2 critic 5)', has: /The numbers you typed are still filled in on this page\./, lacks: /Your numbers are still here/, open: false },
    { name: 'the second failure in a row says the next step (S2b, G2 critic 5)', has: /It still isn't saving\. Write your numbers down, then close the app and open it again\./, open: false },
    { name: 'a save that works resets the S2b count (S2b, R5)', has: /failedSaves\.current = 0;/, open: false },
    { name: 'a full phone is named, only when the error says so (S4b, G2 critic 13)', has: /isStorageFull\(e\)[\s\S]{0,200}Your phone's storage may be full\. Free some space, then tap Save again\./, open: false },
    { name: 'the weight and the measures are saved in ONE go (S4, G2 critic 4, promises 6)', has: /await saveDayEntries\(dayNow, plan\.weightKg, plan\.measures\)/, lacks: /await logBodyWeight\(|await logMeasurements\(/, open: false },
    { name: 'closing the page while Save tries stops the save (S3b, G2 critic 2)', has: /readHistory\('add-measures\/history-reread', \(\) => onPage\.current\)/, open: false },
    { name: 'closing the page by any way (x, back, swipe) is noticed (S3b)', has: /addListener\('beforeRemove', \(\) => \{\s*onPage\.current = false;/, open: false },
    { name: 'after a close, no sheet and no second go-back (S3b, G2 critic 2)', has: /if \(!onPage\.current\) return;[\s\S]*if \(!onPage\.current\) return;\s*success\(\);\s*router\.back\(\);/, open: false },
    { name: 'the numbers are read from the page again after the wait (S3c, G2 critic 3)', has: /plan = entryPlan\(onScreen\.current\.weight, onScreen\.current\.typed, units\)/, open: false },
    { name: 'with Try again (main) and Close (S2)', has: /confirmLabel: 'Try again',\s*cancelLabel: 'Close'/, open: false },
    { name: 'Try again runs the newest Save, never a stale copy (S3, R4)', has: /saveRef\.current\(\)/, open: false },
    { name: 'no reason is shown: the earlier-entries line is gone (N1)', lacks: /earlier entries, so nothing was saved/, open: false },
    { name: '"Something went wrong" is gone (S4)', lacks: /Something went wrong/, open: false },
  ],
  // G2 critic 11, promises 11: the Progress photos page (Body, then "Add") had the old message one tap away.
  [PHOTOS]: [
    { name: 'family: the photos read is tried again before it fails (S27)', has: /readWithRetry\(\(\) => qaRead\('photos\/read', getProgressPhotos\)/, open: false },
    { name: 'a failed page reads again when the app comes back to the front (S27)', has: /useRereadWhenFailed\(/, open: false },
    { name: 'the failure is the calm card: "Couldn\'t load them just now." (S28)', has: /Couldn't load them just now\./, open: false },
    { name: 'a screen reader hears "Try loading your progress photos again" (S28)', has: /accessibilityLabel="Try loading your progress photos again"/, open: false },
    { name: 'while Try again works, a small spinner shows (S28)', has: /<ActivityIndicator/, open: false },
    { name: 'the big "Couldn\'t load your photos" message is gone (N5)', lacks: /<LoadError[^>]*what="your photos"/, open: false },
  ],
  [CHIPS]: [
    { name: 'a chip group can show no choice picked yet (S12, G2 critic 18)', has: /selectedId: T \| null;/, open: false },
  ],
};

describe('R-691: a failed read tries again by itself; the words are calm and the same everywhere', () => {
  for (const [file, checks] of Object.entries(CHECKS)) {
    describe(file, () => {
      for (const c of checks) {
        (c.open ? it.fails : it)(c.name, () => {
          const src = code(file);
          if (c.has) expect(src).toMatch(c.has);
          if (c.lacks) expect(src).not.toMatch(c.lacks);
        });
      }
    });
  }
});

/**
 * B5 open flags per file, read on 29 Nov 2026 before the build: only Add measures says "Could not"
 * (its two failure titles); all four screens use the curly apostrophe in member words. A check that
 * already holds today runs as a plain `it`, so it guards against a new "Could not" coming back.
 */
const B5_OPEN: Record<string, { couldNot: boolean; curly: boolean }> = {
  [PROFILE]: { couldNot: false, curly: false },
  [CARD]: { couldNot: false, curly: false },
  [BODY]: { couldNot: false, curly: false },
  [ADD]: { couldNot: false, curly: false },
  // G2 (critic 11, 12): two more screens, read on 30 Nov 2026 before the G2 build.
  [WELCOME]: { couldNot: false, curly: false },
  [PHOTOS]: { couldNot: false, curly: false },
};

describe('R-691 B5: one way to say it in the six screens (S23)', () => {
  for (const [file, open] of Object.entries(B5_OPEN)) {
    (open.couldNot ? it.fails : it)(`${file}: "Couldn't", never "Could not", in what a member reads`, () => {
      expect(code(file)).not.toMatch(/['"`>]\s*Could not /);
    });
    (open.curly ? it.fails : it)(`${file}: one apostrophe shape (the straight ' that LoadError uses)`, () => {
      expect(code(file)).not.toMatch(/’/);
    });
  }
});
