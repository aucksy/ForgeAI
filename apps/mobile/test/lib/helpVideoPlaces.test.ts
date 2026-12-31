/**
 * R-1334 and R-1428: where the help videos stand: a source check, for a page draws only on a phone. Since R-1428 each page has
 * the small round button beside the title, and the bar of 0.89.0 is gone; the two rows stand only in Settings.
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
    const row = part(ROW, 'function Row(', 'function HelpVideoRow(');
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
  it('the bar of 0.89.0 is on no page: the row is not even given out', () => {
    expect(ROW).not.toContain('export function HelpVideoRow');
    for (const s of [SIGN, QUIET, INVITE, JOIN_CARD, SHOP, FIND, VERIFY, CARD, FIRST, ROUTINES, TAB]) expect(s).not.toContain('<HelpVideoRow');
  });
  it('first page: a new person’s phone asks after the page is drawn, one time', () => {
    expect(SIGN).toMatch(/useEffect\(\(\) => \{\n\s*if \(useOnboarding\.getState\(\)\.status === 'welcome'\) void askHelpVideos\('welcome'\);\n\s*\}, \[\]\);/);
  });
  it('the Help section: no link gives nothing, one link gives one row', () => {
    const s = ROW.slice(ROW.indexOf('export function HelpVideosSection'));
    inOrder(s, 'if (!links.join && !links.workout) return null;', 'accessibilityRole="header"', '{HELP_VIDEOS_HEADING}', '{HELP_VIDEOS_LINE}', '<HelpVideoRow kind="join" spot="help" />', '<HelpVideoRow kind="workout" spot="help" />');
  });
});

describe('the small video button (R-1428)', () => {
  const small = part(ROW, 'function SmallButton(', 'function ButtonInApp(');
  it('says the language and YouTube to a screen reader, has a touch area of 48, and is a play sign with a small question mark (B)', () => {
    expect(small).toContain('accessibilityRole="button"');
    expect(small).toContain('accessibilityLabel={HELP_VIDEO_SPOKEN}');
    expect(small).toContain('testID={hidden ? undefined : `help-video-${kind}-${spot}`}');
    expect(small).toContain('minWidth: 48, height: 48');
    inOrder(small, '<PlaySign size={16} />', '<Text allowFontScaling={false}', '?\n', '</Text>');
    expect(small).not.toMatch(/\n\s*Help\n/);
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
  it('Find my gym: on the line of the title', () => {
    const help = part(FIND, 'const helpButton =', '  return (\n    <Screen');
    inOrder(help, "formShown || step.kind === 'none' ? (", '<HelpVideoButton kind="join" spot="find" busy={wait} />', ') : undefined;');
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
      `{joinVideoOnVerify('notOnList', show.view) ? <HelpVideoButton kind="join" spot="verify" busy={busy || asking || reading} /> : null}`,
      '{FRONT_DESK_WORDS.title}',
      '</Text>',
      `{joinVideoOnVerify('notOnList', show.view) ? <HelpVideoButton kind="join" spot="verify" busy={busy || asking || reading} /> : null}`,
    );
  });
  it('My membership: beside the title of the card', () => {
    inOrder(CARD, '{v.title}', '</WholeWordsText>', '{joinVideoOnMembership(shown.answer) ? <HelpVideoButton kind="join" spot="membership" /> : null}', 'testID="membership-verify"');
  });
  it('Workout tab: beside a title that fits on one line', () => {
    expect(PARTS).toContain("const UNDER_PLAN_HEADING = 'Or pick body parts';");
    // The slim card (she follows a plan): beside its row, never in it.
    inOrder(PARTS, '{SLIM_LINE}</Text>', '</Pressable>', '{help}', '{underPlan ?');
    inOrder(PARTS, '{SHORT_HEADING}', '</Text>', '{help}', '{underPlan ? UNDER_PLAN_HEADING : HEADING}', '</Text>', '{help}');
  });
  it('Workout tab: on the body-part card, or beside "Routines" in the short layout, never with an open workout', () => {
    inOrder(ROUTINES, "{!active && bodySize && !tidy ? <BodyPartCard size={bodySize} ", 'help={helpButton} /> : null}', '          Routines\n', '</WholeWordsText>', '{!active && bodySize && tidy ? helpButton : null}');
    expect(count(ROUTINES, '={helpButton}') + count(ROUTINES, '? helpButton :')).toBe(2);
    expect(TAB).toContain('helpButton={<FirstWorkoutVideo active={active} refreshKey={tick} />}');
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
