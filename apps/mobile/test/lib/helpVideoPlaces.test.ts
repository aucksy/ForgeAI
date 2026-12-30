/**
 * R-1334 and R-1428: where the help videos stand: a source check, for a page draws only on a phone. Since R-1428 each page has
 * the small button beside the title. The bar of 0.89.0 is on this branch only for the "before" pictures: each block with
 * "LAB BAR" in its name goes with it.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(__dirname, '../../src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8').replace(/\r\n/g, '\n');
const count = (s: string, what: string): number => s.split(what).length - 1;
/** Each of the words stands in the file, in this order. */
const inOrder = (s: string, ...words: string[]): void => {
  let at = -1;
  for (const w of words) {
    const next = s.indexOf(w, at + 1);
    expect(next, w).toBeGreaterThan(at);
    at = next;
  }
};

const ROW = read('components/HelpVideoRow.tsx');
const SIGN = read('onboarding/components/SignFirst.tsx');
const QUIET = read('onboarding/components/JoinQuiet.tsx');
const SHOP = read('shop/ShopScreen.tsx');
const FIND = read('app/find-gym.tsx');
const VERIFY = read('shop/VerifyMembership.tsx');
const CARD = read('shop/MembershipCard.tsx');
const ROUTINES = read('tracker/components/WorkoutRoutines.tsx');
const TAB = read('app/(tabs)/workout.tsx');
const FIRST = read('tracker/components/FirstWorkoutVideo.tsx');
const FEEDBACK = read('app/settings/feedback.tsx');
const SETTINGS = read('app/settings/index.tsx');
const INVITE = read('shop/InviteScreen.tsx');
const JOIN_CARD = read('components/settings/JoinGymCard.tsx');
const PARTS = read('tracker/components/BodyPartCard.tsx');
/** The source of one function of a file, up to the next one. */
const part = (s: string, from: string, to: string): string => {
  const a = s.indexOf(from);
  const b = s.indexOf(to, a + 1);
  expect(a, from).toBeGreaterThan(-1);
  expect(b, to).toBeGreaterThan(a);
  return s.slice(a, b);
};

describe('HelpVideoRow', () => {
  it('is the app’s LinkRow with a play sign, a test name and both lines in its spoken name', () => {
    const row = part(ROW, 'function Row(', 'function InApp(');
    expect(row).toContain('<LinkRow');
    expect(row).toContain('name="play"');
    expect(row).toContain('`help-video-${kind}-${spot}`');
    expect(row).toContain('spoken={`${w.title}. ${w.sub}`}');
    expect(row).not.toContain('numberOfLines');
  });
  it('checks the link before it opens it, and says so when nothing can open it', () => {
    inOrder(ROW, 'videoUrlOk(', 'Linking.openURL(', '.catch(', 'tell(\'Couldn’t open the video\', \'Check your internet, then try again.\')');
    expect(ROW).not.toContain('canOpenURL');
  });
  it('picks the hook one time, by the app’s status', () => {
    expect(ROW).toContain("const [inApp] = useState(() => useOnboarding.getState().status === 'ready');");
  });
  it('the invisible place of the first page is hidden from touch, the screen reader and the phone tests', () => {
    expect(ROW).toContain("pointerEvents={hidden ? 'none' : 'auto'}");
    expect(ROW).toContain('accessibilityElementsHidden={hidden}');
    expect(ROW).toContain("importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}");
    expect(ROW).toContain('opacity: hidden ? 0 : 1');
    expect(ROW).toContain('testID={hidden ? undefined :');
  });
  it('the Help section: no link gives nothing, one link gives one row', () => {
    const s = ROW.slice(ROW.indexOf('export function HelpVideosSection'));
    inOrder(s, 'if (!links.join && !links.workout) return null;', 'accessibilityRole="header"', '{HELP_VIDEOS_HEADING}', '{HELP_VIDEOS_LINE}', '<HelpVideoRow kind="join" spot="help" />', '<HelpVideoRow kind="workout" spot="help" />');
  });
});

describe('LAB BAR: the join row', () => {
  it('stands the planned number of times on each page', () => {
    expect([SIGN, QUIET, SHOP, FIND, VERIFY, CARD, ROUTINES, TAB, FEEDBACK, SETTINGS].map((s) => count(s, '<HelpVideoRow'))).toEqual([1, 1, 1, 1, 3, 1, 0, 0, 0, 0]);
  });
  it('first page: the last thing under the sign-in buttons, not on the restore screen and not on "Try again"', () => {
    inOrder(SIGN, 'testID="sign-first-google"', 'testID="sign-first-under18-link"', '{restore || retry ? null : <HelpVideoRow kind="join" spot="first" keepPlace busy={signing !== null} />}');
    expect(SIGN.slice(SIGN.indexOf('<HelpVideoRow'))).toMatch(/^<HelpVideoRow [^>]*\/>\}\n\s*<\/View>\n\s*\)\}/);
  });
  it('first page: a new person’s phone asks after the page is drawn, one time', () => {
    expect(SIGN).toMatch(/useEffect\(\(\) => \{\n\s*if \(useOnboarding\.getState\(\)\.status === 'welcome'\) void askHelpVideos\('welcome'\);\n\s*\}, \[\]\);/);
  });
  it('"Join <gym>": the last thing, under "Verify later", never on the verified look', () => {
    inOrder(QUIET, 'testID="join-quiet-go"', 'testID="join-quiet-later"', '{verified ? null : <HelpVideoRow kind="join" spot="quiet" busy={wait} />}');
    expect(QUIET.slice(QUIET.indexOf('<HelpVideoRow'))).toMatch(/^<HelpVideoRow [^>]*\/>\}\n\s*<\/View>\n\s*\);\n\}/);
  });
  it('Gym tab with no gym: after the join card, before the perks', () => {
    inOrder(SHOP, '{parts.pending && remembered', '{parts.joinCard ?', '<HelpVideoRow kind="join" spot="door" />', '{parts.perks ?');
  });
  it('Find my gym: the last thing, with the "not on the list" words only on the card with that title', () => {
    inOrder(FIND, 'testID="find-gym-go"', 'testID="find-gym-none-in-gym"', 'testID="find-gym-none-scan"', "{formShown || step.kind === 'none' ? (", '<HelpVideoRow', 'spot="find"', "words={step.kind === 'none' && findNoneCard(from) !== 'list' && none.card === 'inGym' && link && notListed ? 'notOnList' : 'join'}", 'busy={wait}');
  });
  it('verify page: under the form, and under "Skip for now" of the two "not on the list" views', () => {
    inOrder(VERIFY, 'testID="verify-membership-later"', "{joinVideoOnVerify(shows, null) ? <HelpVideoRow kind=\"join\" spot=\"verify\" busy={wait} /> : null}", "show.view === 'declined'", 'testID="verify-membership-skip"', "joinVideoOnVerify('notOnList', show.view)", "show.view === 'sent'", 'testID="verify-membership-ask-desk"', 'testID="verify-membership-skip"', "joinVideoOnVerify('notOnList', show.view)");
  });
  it('verify page: each of the two rows has the words of its card', () => {
    const rows = VERIFY.split('<HelpVideoRow').slice(1).map((r) => r.slice(0, r.indexOf('/>')));
    expect(rows.filter((r) => r.includes('words="notOnList"')).length).toBe(2);
    for (const r of rows.slice(1)) expect(r).toContain('busy={busy || asking || reading}');
  });
  it('My membership: inside the card, right after the desk button', () => {
    inOrder(CARD, 'testID="membership-verify"', 'testID="membership-ask-desk"', 'testID="membership-desk"', '{joinVideoOnMembership(shown.answer) ? (', '<HelpVideoRow kind="join" spot="membership" words={joinWordsOnMembership(shown.answer)} />', '<GymReportPanel');
  });
});

describe('the small video button (R-1428)', () => {
  const small = part(ROW, 'function SmallButton(', 'function ButtonInApp(');
  it('says the whole title to a screen reader, has a touch area of 48, and only its one word stays on one line', () => {
    expect(small).toContain('accessibilityRole="button"');
    expect(small).toContain('accessibilityLabel={`${w.title}. ${w.sub}`}');
    expect(small).toContain('testID={hidden ? undefined : `help-video-${kind}-${spot}`}');
    expect(small).toContain('minWidth: 48, height: 48');
    expect(count(small, 'numberOfLines')).toBe(1);
    expect(small).toMatch(/<Text numberOfLines=\{1\}[^\n]*\n\s*Help\n\s*<\/Text>/);
  });
  it('opens the video the same safe way as the row, and not while the page is at work', () => {
    expect(small).toMatch(/onPress=\{\(\) => \{\n\s*if \(!busy\) openVideo\(url\);\n\s*\}\}/);
    expect(count(ROW, 'Linking.openURL(')).toBe(1);
  });
  it('its place on the first page is hidden from touch, the screen reader and the phone tests', () => {
    expect(small).toContain("pointerEvents={hidden ? 'none' : 'auto'}");
    expect(small).toContain('accessibilityElementsHidden={hidden}');
    expect(small).toContain("importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}");
    expect(small).toContain('opacity: hidden ? 0 :');
  });
  it('no link: nothing is drawn', () => {
    expect(part(ROW, 'function ButtonInApp(', 'function ButtonOnWelcome(')).toContain('return url ? <SmallButton {...p} url={url} /> : null;');
    expect(part(ROW, 'function ButtonOnWelcome(', '/** The first page')).toContain('return url ? <SmallButton {...p} url={url} /> : null;');
    expect(ROW.slice(ROW.indexOf('function ButtonOnFirstPage('))).toContain("if (look === 'nothing') return null;");
  });
  it('stands the planned number of times on each page', () => {
    expect([SIGN, QUIET, INVITE, JOIN_CARD, SHOP, FIND, VERIFY, CARD, FIRST, ROUTINES, TAB, FEEDBACK, SETTINGS].map((s) => count(s, '<HelpVideoButton'))).toEqual([1, 1, 1, 1, 1, 1, 3, 1, 1, 0, 0, 0, 0]);
  });
  it('Gym tab: in the card, beside "Join your gym" or "Join <gym>", never in the top line', () => {
    expect(SHOP).toMatch(/title="Gym"\n\s*right=\{<BrandCorner \/>\}/);
    inOrder(JOIN_CARD, '{GYM_DOOR.title}', '</WholeWordsText>', '{help ? <HelpVideoButton kind="join" spot="door" /> : null}');
    inOrder(SHOP.slice(SHOP.indexOf('function PendingGymCard')), '{w.title}', '</Text>', '<HelpVideoButton kind="join" spot="door" />', '{w.body}');
    expect(SHOP).toContain('help={!parts.pending}');
  });
  it('first page: beside the title and not in the line of the logo; its place is kept while the link can still come', () => {
    inOrder(SIGN, '<MettleUpLogo height={26} />', '{shown.title}', '</WholeWordsText>', '{code && !restore && !retry ? <HelpVideoButton kind="join" spot="first" firstPage busy={signing !== null} /> : null}', '{shown.line}');
    expect(ROW).toContain("hidden={look === 'place'}");
  });
  it('"Join <gym>": one button, on the row of the back arrow in the app and at the top right on the welcome; never on the verified look', () => {
    inOrder(QUIET, "{verified || host === 'app' ? null : (", "position: 'absolute', top: space.sm, right: 0", '<HelpVideoButton kind="join" spot="quiet" busy={wait} />', '<QuietLogo gym={gym} />');
    expect(QUIET).toContain('useEffect(() => onWait?.(wait), [wait, onWait]);');
    expect(INVITE).toMatch(/const quietShows = look\.state === 'found' && [^\n]*!quietVerified/);
    inOrder(INVITE, 'right={', 'quietShows ? (', '<HelpVideoButton kind="join" spot="quiet" busy={quietWaits} />', 'onWait={setQuietWaits}');
  });
  it('Find my gym: on the line of the title, with the "not on the list" words only on the card with that title', () => {
    const help = part(FIND, 'const helpButton =', '  return (\n    <Screen');
    inOrder(help, "formShown || step.kind === 'none' ? (", '<HelpVideoButton', 'spot="find"', "words={step.kind === 'none' && findNoneCard(from) !== 'list' && none.card === 'inGym' && link && notListed ? 'notOnList' : 'join'}", 'busy={wait}', ') : undefined;');
    expect(FIND).toMatch(/<Screen title=[^\n]* right=\{helpButton\}>/);
  });
  it('verify page: beside the title of the page and of the two "not on the list" cards', () => {
    inOrder(
      VERIFY,
      '{title ?? GYM_FIRST_WORDS.verifyTitle}',
      '</WholeWordsText>',
      '{joinVideoOnVerify(shows, null) ? <HelpVideoButton kind="join" spot="verify" busy={wait} /> : null}',
      "show.view === 'declined'",
      '{FRONT_DESK_WORDS.askDeclinedTitle(gymName)}',
      '</Text>',
      `{joinVideoOnVerify('notOnList', show.view) ? <HelpVideoButton kind="join" spot="verify" words="notOnList" busy={busy || asking || reading} /> : null}`,
      '{FRONT_DESK_WORDS.title}',
      '</Text>',
      `{joinVideoOnVerify('notOnList', show.view) ? <HelpVideoButton kind="join" spot="verify" words="notOnList" busy={busy || asking || reading} /> : null}`,
    );
  });
  it('My membership: beside the title of the card', () => {
    inOrder(CARD, '{v.title}', '</WholeWordsText>', '{joinVideoOnMembership(shown.answer) ? <HelpVideoButton kind="join" spot="membership" words={joinWordsOnMembership(shown.answer)} /> : null}', 'testID="membership-verify"');
  });
  it('Workout tab: beside a title that fits on one line', () => {
    expect(PARTS).toContain("const UNDER_PLAN_HEADING = 'Or pick body parts';");
    inOrder(PARTS, '{SHORT_HEADING}', '</Text>', '{help}', '{underPlan ? UNDER_PLAN_HEADING : HEADING}', '</Text>', '{help}');
  });
  it('Workout tab: on the body-part card, or beside "Routines" in the short layout, never with an open workout', () => {
    inOrder(ROUTINES, "{!active && bodySize && !tidy ? <BodyPartCard size={bodySize} ", 'help={helpButton} /> : null}', '          Routines\n', '</WholeWordsText>', '{!active && bodySize && tidy ? helpButton : null}');
    expect(count(ROUTINES, '={helpButton}') + count(ROUTINES, '? helpButton :')).toBe(2);
    expect(TAB).toContain('helpButton={<FirstWorkoutVideo active={active} refreshKey={tick} />}');
  });
});

describe('LAB BAR: the workout row', () => {
  it('stands under the body-part card, or under the two buttons of the short layout, never with an open workout', () => {
    inOrder(
      ROUTINES,
      '<BodyPartCard size={bodySize}',
      '{!active && bodySize && !tidy ? helpVideo : null}',
      '          Routines\n',
      '      {buttons}\n',
      '{!active && bodySize && tidy ? helpVideo : null}',
      '<NotSavedCard',
    );
    expect(TAB).toContain('helpVideo={<FirstWorkoutVideo active={active} refreshKey={tick} bar />}');
    expect(FIRST).toContain('bar ? <HelpVideoRow kind="workout" spot="tab" /> :');
  });
});

describe('the workout video', () => {
  it('draws nothing until the count is known, and reads the "still coming" mark before the count', () => {
    expect(FIRST).toContain('useState<boolean | null>(null)');
    inOrder(FIRST, 'getMeta(MERGE_PENDING_KEY)', 'getWorkoutCounts(todayISO())');
    expect(FIRST).toContain('if (isNew !== true || active) return null;');
    expect(FIRST).toContain('<HelpVideoButton kind="workout" spot="tab" />');
  });
  it('stops its timer when the tab is left, and reads again at most 20 times', () => {
    expect(FIRST).toMatch(/return \(\) => \{\n\s*live = false;\n\s*if \(timer\) clearTimeout\(timer\);\n\s*\};/);
    expect(FIRST).toContain('const AGAIN_MS = 3000;');
    expect(FIRST).toContain('const AGAIN_MOST = 20;');
  });
  it('no workout page names a video row', () => {
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
    const files = walk(join(SRC, 'app/session'));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/HelpVideo|FirstWorkoutVideo/);
  });
});

describe('Settings', () => {
  it('Help and feedback: both videos right under Send, before the questions', () => {
    inOrder(FEEDBACK, 'testID="feedback-send" />', '<HelpVideosSection />', '<HelpQuestions />');
  });
  it('the row in Settings has the grey line only with a link', () => {
    expect(SETTINGS).toContain('const videos = useHelpVideoLinks();');
    expect(SETTINGS).toContain('feedback: videos.join || videos.workout ? HELP_VIDEOS_SETTINGS_LINE : null,');
  });
});
