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
  /** Read the source WITH its comments (for a check on a comment's own words). */
  raw?: boolean;
}

const PROFILE = 'app/edit-profile.tsx';
const CARD = 'components/settings/ProfileCard.tsx';
const BODY = 'app/measures/index.tsx';
const ADD = 'app/measures/add.tsx';
const WELCOME = 'onboarding/components/WelcomeScreen.tsx';
const PHOTOS = 'app/photos/index.tsx';
const CHIPS = 'components/settings/ChipGroup.tsx';
const CALENDAR = 'app/calendar.tsx';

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
 * R-691 G5 (code review, critic, fresh eyes, 30 Nov 2026): the fixes after the first build, numbered as
 * on the card's G5 fix list. Written first (`open: true`), then made to hold by the build.
 */
const G5_CHECKS: Record<string, Check[]> = {
  [PROFILE]: [
    { name: 'G5-2: a quiet retry logs under [ForgeRetry] and is never reported', has: /quietRetryLog\('profile\/read'\)/, lacks: /reportCaught\('profile\/read\/retried'/, open: true },
    { name: 'G5-3: a read the page starts by itself shows the spinner, so Try again cannot run a second read beside it', has: /const rereadQuietly = \(\): void => \{\s*setFailed\(false\);\s*setAttempt\(\(a\) => a \+ 1\);\s*\};[\s\S]*useRereadWhenFailed\(failed \|\| waiting, rereadQuietly\)/, open: true },
    { name: 'G5-3: coming back to the page reads again the same quiet way', has: /if \(stuck\.current\) rereadQuietly\(\);/, open: true },
    { name: 'G5-5: a read cancelled by leaving the page is not reported as a failure', has: /\.catch\(\(e: unknown\) => \{\s*if \(!alive\) return;/, open: true },
    { name: 'G5-5: the comment says where the spinner really sits (a fifth down the page)', has: /about a fifth down the page/, lacks: /about a third down/, raw: true, open: true },
    { name: 'G5-8: the second failure looks different: its own title "Your profile still isn\'t loading"', has: /failedTaps >= 1 \?[\s\S]{0,1200}Your profile still isn't loading/, open: true },
    { name: 'G5-9: its advice matches its Try again button', has: /Wait a minute, then tap Try again\. If it keeps failing, tap Tell us\./, lacks: /Close the app and open it again/, open: true },
    { name: 'G5-11: "Tell us" opens the feedback sheet right here, instead of naming Settings', has: /label="Tell us"[\s\S]{0,300}useFeedbackButton\.getState\(\)\.open\(/, lacks: /Settings → Help and feedback/, open: true },
    { name: 'G5-13e: the Link example is back to "instagram.com/yourname"', has: /placeholder="instagram\.com\/yourname"/, open: true },
    { name: 'G5-13f: "Changes save as you type." never sits above a details card that failed', has: /saved \? 'Saved' : detailsFailed \? '' : 'Changes save as you type\.'/, open: true },
    { name: 'G5-13f: the page hears when the details card failed', has: /onLoadFailedChange=\{setDetailsFailed\}/, open: true },
  ],
  [CARD]: [
    { name: 'G5-2: the quiet retries log under [ForgeRetry] and are never reported', has: /quietRetryLog\('profile\/details-read'\)[\s\S]*quietRetryLog\('profile\/phone-read'\)/, lacks: /reportCaught\('profile\/(details|phone)-read\/retried'/, open: true },
    { name: 'G5-3: a read the card starts by itself goes through Try again\'s spinner (one read at a time)', has: /useRereadWhenFailed\(loadFailed, tryAgain\)/, open: true },
    { name: 'G5-5: a read cancelled by leaving is not reported as a failure', has: /\.catch\(\(e: unknown\) => \{\s*if \(!alive\) return;\s*reportCaught\('profile\/details-read', e\);/, open: true },
    { name: 'G5-4: a mobile number that could not be read is marked, never shown as an empty number', has: /setPhoneUnread\(/, open: true },
    { name: 'G5-4: its box is locked, so nothing typed there can replace the saved number', has: /editable=\{profile != null && !\(field === 'phone' && phoneUnread\)\}/, open: true },
    { name: 'G5-4: and the card never writes the number while it is unread', has: /if \(field === 'phone' && live\.current\.phoneUnread\) return;/, open: true },
    { name: 'G5-4: the member is told calmly, with a Try again for the number alone', has: /Couldn't load your mobile number just now\.[\s\S]{0,800}onPress=\{readPhoneAgain\}/, open: true },
    { name: 'G5-13b: the title is back to "Couldn\'t load your goal, age and height"', has: /<LoadError compact what="your goal, age and height" onRetry=\{tryAgain\} \/>/, lacks: /your fitness details/, open: true },
    { name: 'G5-13c: the mobile label is back in capitals, like GOAL: "Mobile number · optional"', has: /<Text style=\{\[overline\(\), \{ flexShrink: 1, marginBottom: 0 \}\]\}>Mobile number · optional<\/Text>/, open: true },
    { name: 'G5-13c: Age and Height match it again', has: /<Text style=\{overline\(\)\}>Age · optional<\/Text>[\s\S]*<Text style=\{overline\(\)\}>\{units === 'imperial' \? 'Height \(in\) · optional' : 'Height \(cm\) · optional'\}<\/Text>/, lacks: /boxLabel|\(optional\)<\/Text>/, open: true },
    { name: 'G5-13d: the help line is back to its approved words', has: /Any country\. Stays on this phone; only your gym will use it, once you link one\./, lacks: /Google backup if that is on/, open: true },
    { name: 'G5-13f: the card tells its page when it failed', has: /onLoadFailedChange\?\.\(loadFailed\)/, open: true },
  ],
  [WELCOME]: [
    { name: 'G5-13c: the sign-up labels are back in capitals', has: /<Text style=\{overline\(\)\}>Your name<\/Text>[\s\S]*<Text style=\{overline\(\)\}>Mobile number · optional<\/Text>/, lacks: /boxLabel/, open: true },
    { name: 'G5-13d: the sign-up help line is back to its approved words', has: /<Hint>Any country\. Only for your gym, once you link one\. Add or remove it any time in Profile\.<\/Hint>/, lacks: /Google backup if that is on/, open: true },
  ],
  [BODY]: [
    { name: 'G5-1: the photos read has its own "newest read wins" number, Try again too', has: /const photosGen = useRef\(0\);[\s\S]*photosGen\.current === mine/, lacks: /readPhotos\(\(\) => true\)\.finally/, open: true },
    { name: 'G5-1: no read changes the page after it closed', has: /const onPage = useRef\(true\);[\s\S]*onPage\.current && photosGen\.current === mine/, open: true },
    { name: 'G5-2: the quiet retries log under [ForgeRetry] and are never reported', has: /quietRetryLog\('body\/photos-read'\)/, lacks: /\/retried'/, open: true },
    { name: 'G5-2: the measures read too', has: /quietRetryLog\('body\/measures-read'\)/, open: true },
    { name: 'G5-5: a cancelled photos read is not reported as a failure', has: /if \(!current\(\)\) return;\s*reportCaught\('body\/photos-read', e\);/, open: true },
    { name: 'G5-5: a cancelled measures read is not reported as a failure', has: /\.catch\(\(e: unknown\) => \{\s*if \(!wanted\(\)\) return;\s*reportCaught\('body\/measures-read', e\);/, open: true },
    { name: 'G5-3: while any photos read runs, the card shows its spinner and cannot be tapped', has: /setPhotosRetrying\(true\);[\s\S]*disabled=\{photosRetrying\}/, open: true },
    { name: 'G5-10: the card says "your photos"', has: /Couldn't load your photos just now\./, lacks: /Couldn't load them just now\./, open: true },
    { name: 'G5-10: the card is tinted with the warning colour', has: /tint\(color\.warning, /, open: true },
    { name: 'G5-10: the whole card is the Try again button (72 dp tall)', has: /<Pressable\s+onPress=\{retryPhotos\}\s+disabled=\{photosRetrying\}[\s\S]{0,200}accessibilityLabel="Try loading your progress photos again"[\s\S]{0,200}minHeight: 72/, open: true },
    { name: 'G5-10: "Add" is hidden while the photos cannot be read', has: /action=\{photosDown \? undefined/, open: true },
  ],
  [ADD]: [
    { name: 'G5-2: the quiet retries log under [ForgeRetry] and are never reported', has: /onRetry: quietRetryLog\(where\)/, lacks: /\/retried`/, open: true },
    { name: 'G5-5: the open read and the Save read have their own QA switches', has: /qaRead\(where, getBodyWeightHistory\)/, lacks: /qaRead\('add-measures\/history'/, open: true },
    { name: 'G5-5: a read cancelled by leaving the page is not reported as a failure', has: /\.catch\(\(e: unknown\) => \{\s*if \(!alive\) return;\s*reportCaught\('add-measures\/history-read', e\);/, open: true },
    { name: 'G5-5: a future day gets its real reason, never "try again"', has: /if \(dayNow > today\) \{[\s\S]{0,400}Pick today or an earlier day[\s\S]*\/in the future\/i\.test/, open: true },
    { name: 'G5-6: no "write your numbers down" or "close the app"', lacks: /Write your numbers down|close the app/i, open: true },
    { name: 'G5-7: the sheet names the numbers it kept ("Body weight 81.5 kg")', has: /const keptLine = \(\): string =>[\s\S]{0,900}Your numbers are still here: /, open: true },
    { name: 'G5-8: the second failure has its own title, "Still not saved"', has: /failedSaves\.current >= 2 \? 'Still not saved' : "Couldn't save just now"/, open: true },
    { name: 'G5-9: the advice matches the button under it', has: /Tap Try again to save them\.[\s\S]*Tap Save to try again\./, open: true },
  ],
  [PHOTOS]: [
    { name: 'G5-1: reads are numbered; only the newest changes the page, and never a closed page', has: /const mine = \+\+readGen\.current;\s*const wanted = \(\) => onPage\.current && readGen\.current === mine;/, open: true },
    { name: 'G5-3: a read the page starts by itself goes through Try again\'s spinner (one read at a time)', has: /useRereadWhenFailed\(failed && photos === null, retry\)/, open: true },
    { name: 'G5-2: a quiet retry logs under [ForgeRetry] and is never reported', has: /quietRetryLog\('photos\/read'\)/, lacks: /reportCaught\('photos\/read\/retried'/, open: true },
    { name: 'G5-5: a cancelled read is not reported as a failure', has: /if \(!wanted\(\)\) return;\s*reportCaught\('photos\/read', e\);/, open: true },
    { name: 'G5-10: the card says "your photos"', has: /Couldn't load your photos just now\./, lacks: /Couldn't load them just now\./, open: true },
    { name: 'G5-10: the card is tinted with the warning colour', has: /tint\(color\.warning, /, open: true },
    { name: 'G5-10: the whole card is the Try again button (72 dp tall)', has: /<Pressable\s+onPress=\{retry\}\s+disabled=\{retrying\}[\s\S]{0,200}accessibilityLabel="Try loading your progress photos again"[\s\S]{0,200}minHeight: 72/, open: true },
    { name: 'G5-10: "Add a photo" is hidden while the photos cannot be read', has: /\{photos === null && failed \? null : \(?\s*<PrimaryButton/, open: true },
  ],
  [CALENDAR]: [
    { name: 'G5-12: a day with a workout says the workout is saved, and Try again shows it', has: /Your workout is saved\. Tap Try again to see it\.[\s\S]{0,300}Tap Try again to see them\./, open: true },
    { name: 'G5-12: the line sits in the failure itself', has: /<LoadError compact what="this day" detail=\{savedLine\(dayOpen\.count\)\}/, open: true },
    { name: 'G5-12: Try again keeps the day\'s real count', has: /onDay\(dayOpen\.day, dayOpen\.count, true\)/, open: true },
  ],
};

describe('R-691 G5: the fixes after the first build', () => {
  for (const [file, checks] of Object.entries(G5_CHECKS)) {
    describe(file, () => {
      for (const c of checks) {
        (c.open ? it.fails : it)(c.name, () => {
          const src = c.raw ? raw(file) : code(file);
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
