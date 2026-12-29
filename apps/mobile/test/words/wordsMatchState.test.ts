/**
 * R-1145: the words on a screen match what happened.
 * A line that states a fact gets its row here, with the state that makes it false.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MORE_WORKOUT_ROWS, settingsGroups } from '@/components/settings/settingsLines';
import { FEEDBACK_WORDS, feedbackAnswer } from '@/lib/feedback';
import { signInFindWords } from '@/onboarding/phoneSignIn';
import { ASK_WORDS, askErrorWords } from '@/shop/askTrainer';
import { checkProblemWords, findProblemWords } from '@/shop/findGym';
import { classifyRpcError, failedSend, UNLINKED_TEXT } from '@/shop/gym';
import { GYM_REPORT_WORDS } from '@/shop/gymReport';
import { TALK_WORDS, talkErrorWords } from '@/shop/gymTalk';
import { MATE_WORDS } from '@/shop/mateProfile';
import { PAY_WORDS } from '@/shop/memberPay';
import { NOTICE_CHANNEL_DESCRIPTION, noticeSwitchCaption } from '@/shop/noticeAlertWords';
import { PLAN_REQUEST_WORDS } from '@/shop/planRequest';
import { BADGES, badgeHowTo, EARLY_BEFORE_HOUR, EARLY_FROM_HOUR } from '@/tracker/engine/badges';
import { tipWhy } from '@/tracker/engine/muscleBalance';
import { machineStepKg } from '@/tracker/engine/weightLadder';
import { apartText } from '@/tracker/lib/months';
import { startedWords, upNextCard } from '@/tracker/lib/upNext';
import { PROGRAMS } from '@/tracker/plans/programs';
import { NO_ROUTINES_BUILT, routinesAheadText } from '@/tracker/services/importFlowWords';
import { findRoutines, MIN_ROUTINE_USES, type RebuildWorkout } from '@/tracker/services/routineRebuild';
import { weightStepShown } from '@/tracker/services/setEntry';
import { choiceDetail, MACHINE_STEP_CHOICES, MACHINE_STEP_WHY_POUNDS, machineStepLine } from '@/tracker/services/targetChoices';

describe('part A: lines of a normal week', () => {
  it('the alerts of the gym name an offer and replies, and no "few minutes"', () => {
    for (const line of [noticeSwitchCaption('Iron Den'), NOTICE_CHANNEL_DESCRIPTION]) {
      expect(line).toMatch(/offer/);
      expect(line).toMatch(/repl(y|ies)/);
      expect(line).not.toMatch(/few minutes/);
    }
  });

  it.each([
    ['a message', talkErrorWords, TALK_WORDS],
    ['a question', askErrorWords, ASK_WORDS],
  ] as const)('%s that was not confirmed: the line of its reason', (_what, words, W) => {
    expect(words(undefined, 'offline')).toBe(W.failedOffline);
    expect(words(undefined, 'noAnswer')).toBe(W.failedNoAnswer);
    expect(words(undefined)).toBe(W.failedUnsure);
    expect(words('NEW_WORD')).toBe(W.failedUnsure);
    for (const why of ['offline', 'noAnswer', 'unsure'] as const) expect(words('BAD_KEY', why)).toBe(UNLINKED_TEXT);
    expect(words('TOO_MANY', 'offline')).toBe(W.errTooMany);
    // A paused gym (0069, 0074): one line for both, and never "try again".
    expect(words('SUSPENDED')).toBe('Messages to your gym are paused for now. Please ask at the front desk.');
    expect(W.failedOffline).toBe('Could not send. Check your internet and try again.');
    expect(W.failedNoAnswer).toBe('Your gym did not answer, so we could not confirm that this was sent. Try again in a few minutes.');
    expect(W.failedUnsure).toBe('Something went wrong, so we could not confirm that this was sent. Try again in a few minutes, or ask at the front desk.');
  });

  it('why a send failed: no server reached, no answer in time, a slow server, anything else', () => {
    expect(failedSend({ error: { kind: 'offline' }, unreached: true })).toBe('offline');
    expect(failedSend({ error: { kind: 'timeout' } })).toBe('noAnswer');
    // The server answered, with "timeout" in its text: the internet works.
    expect(failedSend({ error: classifyRpcError({ message: 'canceling statement due to statement timeout' }, 500) })).toBe('noAnswer');
    expect(failedSend({ error: { kind: 'other' } })).toBe('unsure');
    expect(failedSend({ error: { kind: 'BAD_KEY' } })).toBe('unsure');
  });

  it('the number check and the search: "did not answer" and "No internet" are two lines', () => {
    const silent = 'MettleUp did not answer. Try again in a moment.';
    for (const words of [checkProblemWords, findProblemWords, signInFindWords]) {
      expect(words('SLOW')).toBe(silent);
      expect(words('OFFLINE')).toMatch(/internet/);
    }
  });

  it('the help box: a server fault never names the internet', () => {
    const trouble = { ok: false, words: 'MettleUp has a problem right now. Your message is still here. Try again in a few minutes, or write to contact@mettleup.fit.' };
    expect(feedbackAnswer(503, null)).toEqual(trouble);
    expect(feedbackAnswer(500, { error: 'x' })).toEqual(trouble);
    expect(feedbackAnswer(400, null)).toEqual(trouble);
    expect(feedbackAnswer(429, { error: 'Wait a minute.' })).toEqual({ ok: false, words: 'Wait a minute.' });
    expect(FEEDBACK_WORDS.intro).toBe(
      'Ask a question. You often get an answer in a few seconds. If not, the MettleUp team replies under "Your questions". Or tell us what works, what is hard, or what you want next. Tap Speak and talk, or type.',
    );
    expect(FEEDBACK_WORDS.sentNoAnswer).toBe('Thanks! We read every message. When we reply, you see it under "Your questions".');
  });

  it('a line for more than one reason names no reason', () => {
    expect(TALK_WORDS.failedRead).toBe('Could not load your messages. Pull down to try again.');
    expect(ASK_WORDS.failedRead).toBe('Could not load your questions. Pull down to try again.');
    expect(TALK_WORDS.replyUnsure).toBe('We could not confirm that this was sent. Pull down, and look at the conversation before you send it again.');
    expect(TALK_WORDS.replyOffline).toBe(
      'We could not confirm that this was sent. Check your internet. Then look at the conversation before you send it again.',
    );
    expect(ASK_WORDS.takeBackFailed).toBe('We could not take your question back. Try again in a moment.');
    for (const line of [GYM_REPORT_WORDS.failed, PLAN_REQUEST_WORDS.failed]) {
      expect(line).toBe("Couldn't send it. Try again in a moment. If it still does not work, tell the desk.");
    }
    expect(MATE_WORDS.failed).toBe("Couldn't load their workouts. Try again in a moment.");
  });
});

describe('a line that a timeout can show', () => {
  it.each([
    ['TALK_WORDS.failedNoAnswer', TALK_WORDS.failedNoAnswer],
    ['TALK_WORDS.failedUnsure', TALK_WORDS.failedUnsure],
    ['TALK_WORDS.replyUnsure', TALK_WORDS.replyUnsure],
    ['ASK_WORDS.failedNoAnswer', ASK_WORDS.failedNoAnswer],
    ['ASK_WORDS.failedUnsure', ASK_WORDS.failedUnsure],
    ['FEEDBACK_WORDS.serverTrouble', FEEDBACK_WORDS.serverTrouble],
    ['PAY_WORDS.orderNoAnswer', PAY_WORDS.orderNoAnswer],
    ['the number check', checkProblemWords('SLOW')],
    ['Find my gym', findProblemWords('SLOW')],
    ['the sign-in with a number', signInFindWords('SLOW')],
  ])('%s never blames the internet of the phone', (_name, line) => {
    expect(line.length).toBeGreaterThan(20);
    expect(line).not.toMatch(/check your internet|no internet/i);
  });
});

describe('part B: lines that a member meets sometimes', () => {
  const at = (y: number, m: number, d: number, hour: number): number => new Date(y, m - 1, d, hour, 30).getTime();
  const cardOf = (started: string | null) =>
    upNextCard({ today: null, open: { name: 'Pull 1', countsLine: '3 sets done', started }, editing: false, weeklyGoal: null, doneThisWeek: null, hasWorkouts: true, demo: false });

  it('an open workout names its day only when it is from an earlier day', () => {
    expect(startedWords(null, '2026-03-04')).toBeNull();
    expect(startedWords(at(2026, 3, 4, 0), '2026-03-04')).toBeNull();
    expect(startedWords(at(2026, 3, 5, 9), '2026-03-04')).toBeNull();
    expect(startedWords(at(2026, 3, 3, 23), '2026-03-04')).toBe('Started 3 Mar');
    expect(startedWords(at(2025, 12, 31, 9), '2026-03-04')).toBe('Started 31 Dec 2025');
    expect(cardOf('Started 3 Mar').line).toBe('Started 3 Mar · Pull 1 · 3 sets done');
    expect(cardOf('Started 3 Mar').title).toBe('Workout in progress');
    expect(cardOf(null).line).toBe('Pull 1 · 3 sets done');
  });

  it('a past workout being logged never says "Started": that day is the day it was done', () => {
    const tab = readFileSync(join(__dirname, '../../src/app/(tabs)/workout.tsx'), 'utf8');
    expect(tab).toContain('const pastLog = useActiveWorkout((s) => s.pastLog);');
    expect(tab).toContain('started: pastLog ? null : startedWords(startedAt, todayISO())');
    expect(tab.match(/startedWords\(/g)).toHaveLength(1);
  });

  it('two photos a year or more apart say years and months, in both orders', () => {
    const rows = [
      ['2026-01-01', '2026-12-31', '52 weeks apart'], // 364 days
      ['2026-01-01', '2027-01-01', '1 year apart'],
      ['2027-03-01', '2028-02-29', '1 year apart'], // 365 days, and one day short of the 12th month
      ['2026-01-01', '2027-02-05', '1 year 1 month apart'], // 400 days
      ['2026-01-15', '2028-01-15', '2 years apart'],
      ['2026-01-15', '2028-04-20', '2 years 3 months apart'],
      ['2026-01-01', '2026-03-26', '12 weeks apart'],
    ];
    for (const [a, b, said] of rows) {
      expect(apartText(a, b)).toBe(said);
      expect(apartText(b, a)).toBe(said);
    }
  });

  it('the way to Muscle tips is made of the rows that Settings has', () => {
    const why = tipWhy({ kind: 'add', group: 'calves', routineNames: ['Legs'], timesPerWeek: 1, rows: [], exerciseName: 'Standing Calf Raise', routineName: 'Legs', addSets: 3 });
    const rows = settingsGroups({ gymName: null, canAddGymLogo: false, hasHealth: false, coach: false }).flatMap((g) => g.rows);
    const more = rows.find((r) => r.key === 'moreWorkout')?.title;
    const tips = MORE_WORKOUT_ROWS.find((r) => r.key === 'muscleTips')?.title;
    expect(rows.some((r) => r.key === 'muscleTips')).toBe(false);
    expect(why.off).toBe(`You can turn these suggestions off in Settings → "${more}" → "${tips}".`);
  });

  it('the badges say the rule that the code counts with', () => {
    expect(badgeHowTo('early_5')).toBe('Start 5 workouts between 4 and 7 in the morning.');
    expect(badgeHowTo('early_5')).toContain(`between ${EARLY_FROM_HOUR} and ${EARLY_BEFORE_HOUR}`);
    const big = BADGES.filter((b) => b.family === 'day');
    expect(big).toHaveLength(2);
    for (const b of big) expect(badgeHowTo(b.id)).toMatch(/^Lift .+ in one workout\. Each set counts as weight × reps\. Warm-up sets do not count\.$/);
  });

  it('a home program names all its gear, and the days of the line above it', () => {
    const days = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
    const home = PROGRAMS.filter((p) => p.equipment === 'home');
    const keysOf = (p: (typeof PROGRAMS)[number]) => p.routines.flatMap((r) => r.exercises.map((e) => e.key));
    const rows = home.filter((p) => keysOf(p).includes('inverted_row'));
    expect(rows.map((p) => p.name).sort()).toEqual(['Calisthenics', 'Home Upper / Lower']);
    for (const p of rows) {
      expect(p.summary).toContain('a low bar for rows');
      expect(p.summary).toContain('a pull-up bar');
      expect(p.summary).toMatch(/chairs?\b/);
      expect(p.summary.toLowerCase()).toContain(`${days[p.daysPerWeek]} days a week`);
    }
  });

  it('routines after an import: the number is the one that the import uses', () => {
    for (const line of [routinesAheadText('hevy'), routinesAheadText('strong'), NO_ROUTINES_BUILT]) expect(line).toContain(`${MIN_ROUTINE_USES} times or more`);
    const ahead = 'After your workouts come in, we build routines from the workouts that have their own name and that you did 3 times or more.';
    expect(routinesAheadText('hevy')).toBe(ahead);
    expect(routinesAheadText('strong')).toBe(`Strong doesn’t export saved routines. ${ahead}`);
    expect(NO_ROUTINES_BUILT).toBe(
      'We made no routines. We make one from a workout that has its own name and was done 3 times or more. You can make one on the Workout tab.',
    );
  });

  it('60 workouts with the name that the app gave make no routine, and the lines say why', () => {
    const file = (title: string, times: number): RebuildWorkout[] =>
      Array.from({ length: times }, (_, i) => ({
        title,
        dayType: 'push',
        dateISO: `2026-0${1 + Math.floor(i / 28)}-${String(1 + (i % 28)).padStart(2, '0')}`,
        exercises: [{ title: 'Bench Press (Barbell)', sets: [{ reps: 10, isWarmup: false }] }],
      }));
    expect(findRoutines(file('Evening workout', 60))).toEqual([]);
    expect(findRoutines(file('Push A', MIN_ROUTINE_USES - 1))).toEqual([]);
    expect(findRoutines(file('Push A', MIN_ROUTINE_USES)).map((r) => r.title)).toEqual(['Push A']);
    // True for both files above: the two conditions, and no "no workout was done 3 times".
    expect(NO_ROUTINES_BUILT).toMatch(/has its own name and was done 3 times or more/);
    expect(NO_ROUTINES_BUILT).not.toMatch(/no workout/);
    for (const app of ['hevy', 'strong'] as const) expect(routinesAheadText(app)).toMatch(/have their own name/);
  });

  it('machine steps in pounds: the numbers of the + and − buttons', () => {
    expect(machineStepLine('kg2_5', 'imperial')).toBe('In pounds, the + and − buttons and the warm-up sets use steps of 5 lb on machines and cables.');
    expect(machineStepLine('kg5', 'imperial')).toBe('In pounds, the + and − buttons and the warm-up sets use steps of 10 lb on machines and cables.');
    for (const step of ['kg2_5', 'kg5'] as const) {
      const lb = `${weightStepShown(machineStepKg(step), 'imperial')} lb`;
      expect(machineStepLine(step, 'imperial')).toContain(`steps of ${lb}`);
      expect(MACHINE_STEP_WHY_POUNDS).toContain(`${machineStepKg(step)} kg counts as ${lb}`);
    }
  });

  it('still works: machine steps on Automatic, and in kilograms', () => {
    expect(machineStepLine('learn', 'imperial')).toBe("The app learns each machine's steps from the weights you log.");
    for (const c of MACHINE_STEP_CHOICES) expect(machineStepLine(c.value, 'metric')).toBe(choiceDetail(MACHINE_STEP_CHOICES, c.value));
  });
});
