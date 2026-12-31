/**
 * "1 members" guard (R-894, 4 Dec 2026). The Today page said "Fees due: 1 members": a count was pasted in front of a
 * plural word with no one-or-many choice. This scans the admin app (src/) and the panel Worker (deploy/panel/*.js) for
 * "{n} members", "${n} days" and a typed "1 days", and fails on any new one.
 *
 * A count is fine when:
 *  - it goes through countOf (logic/plural.ts, deploy/panel/plural.js) or oneOrMany (logic/plural.ts), or the line or
 *    the 3 lines above choose "=== 1" / "!== 1" / "> 1" (the older way: n === 1 ? '1 day' : `${n} days`);
 *  - the count is a fixed UPPER_CASE constant (or a number other than 1), which is never 1;
 *  - it is in ALLOWED below, by file and exact text, with the reason it is never 1. An allowance that is no longer
 *    needed fails too, so the list only shrinks.
 * Comments, console logs and the Hinglish dictionary are skipped.
 *
 * What this guard cannot see (out of scope, on purpose): the singular used for many ("5 member"); counts joined
 * with + (n + ' days'); a tag between the number and the word (<b>{n}</b> members); nouns not in NOUNS; a "=== 1"
 * about a different value inside the 3-line window.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));
const PANEL = fileURLToPath(new URL('../../../../deploy/panel/', import.meta.url));

const NOUNS =
  'members|days|visits|sessions|payments|receipts|check-ins|weeks|months|years|plans|memberships|workouts|exercises|' +
  'credits|questions|answers|minutes|hours|seconds|photos|rows|items|bookings|classes|rewards|orders|products|' +
  'branches|meals|winners|people|messages|offers|ideas|devices|steps|birthdays|times|leads|enquiries|trainers|' +
  'machines|challenges|batches|dues|names';
/** "${expr} noun", "{name} noun" or a typed "1 noun"; not a JSX prop ("{x} orders={orders}"). */
const HIT = new RegExp(String.raw`(\$\{([^{}]+)\}|\{(\w+)\}|(?<![\w.,])1) (` + NOUNS + String.raw`)\b(?!=)`, 'g');
const GUARD = /[!=]==?\s*1\b|>\s*1\b|countOf\(|oneOrMany\(/;
const CONSTANT = /^([A-Z][A-Z0-9_]*(\.\w+)*|\d+)$/;
const LOG = /console\.(log|info|warn|error|debug)\(/;

/** Each is never 1 (or is not shown to a person), with why. Same text twice in a file = listed twice. */
const ALLOWED: readonly (readonly [file: string, text: string, why: string])[] = [
  ['crm/assistant/answer.ts', '{minutes} minutes', 'INSIDE_MINUTES, a fixed window'],
  ['crm/assistant/plan.ts', '{days} days', 'EXTEND_MAX_DAYS, the most days the assistant may add'],
  ['crm/assistant/suggestions.ts', '{days} days', 'WINBACK_DAYS, a fixed window'],
  ['crm/assistant/ui/Cards.tsx', '{credits} credits', 'PLAN_CREDITS (3), the plan price'],
  ['crm/assistant/ui/Cards.tsx', '{n} credits', 'PLAN_CREDITS (3)'],
  ['crm/assistant/ui/Cards.tsx', '{n} members', '"{n} members are called {name}": the chooser shows only for 2 or more'],
  ['crm/assistant/ui/CreditsSheet.tsx', '{n} credits', 'a typed 3 (workout plan price)'],
  ['crm/assistant/ui/VoiceSheet.tsx', '{n} seconds', 'MAX_CLIP_SECONDS'],
  ['crm/data/local.ts', '${days} days', 'the stored note format "+N days (reason)", read back by extensionLine; the page shows it through historyLine'],
  ['crm/logic/challenges.ts', '{n} days', 'L.aheadMax, a fixed limit'],
  ['crm/logic/challenges.ts', '{n} days', 'pastDays of the server (21), a fixed limit'],
  ['crm/logic/challenges.ts', '{days} days', 'said only for a length of 7 days or more (daysOk)'],
  ['crm/logic/challenges.ts', '{max} days', 'L.daysMax, a fixed limit'],
  ['crm/logic/dates.ts', '${days} days', 'describeSpan: 2 to 13 days (0 and 1 are today/tomorrow/yesterday)'],
  ['crm/logic/dates.ts', '${Math.round(days / 7)} weeks', 'describeSpan: 14 to 59 days = 2 weeks or more'],
  ['crm/logic/dates.ts', '${Math.round(days / 30)} months', 'describeSpan: 60 days or more = 2 months or more'],
  ['crm/logic/dates.ts', '${Math.floor(days / 30.44)} months', 'describeSpan: 18 to 23 months'],
  ['crm/logic/dates.ts', '${Math.round(years)} years', 'describeSpan: 2 years or more'],
  ['crm/logic/ownerNumbers.ts', '${kind} days', 'the presets 7 / 30 / 90'],
  ['crm/logic/ownerNumbers.ts', '${range.kind} days', 'the presets 7 / 30 / 90'],
  ['crm/logic/ownerNumbers.ts', '${range.kind} days', 'the presets 7 / 30 / 90'],
  ['crm/logic/workoutOffer.ts', '{workouts} workouts', 'an offer asks for 2 workouts or more (OFFER_LIMITS)'],
  ['crm/logic/readyChallenges.ts', '{goal} workouts', 'askWorkouts is for a goal of 2 or more; askWorkout says "1 workout"'],
  ['crm/logic/readyChallenges.ts', '{days} days', 'a challenge runs for its minimum days or more'],
  ['crm/logic/readyChallenges.ts', '{days} days', 'a challenge runs for its minimum days or more'],
  ['crm/logic/readyChallenges.ts', '{days} days', 'a challenge runs for its minimum days or more'],
  ['crm/logic/readyChallenges.ts', '{days} days', 'a challenge runs for its minimum days or more'],
  ['crm/logic/readyChallenges.ts', '{days} days', 'a challenge runs for its minimum days or more'],
  ['crm/logic/selling.ts', '${diffDays(s.today, s.startsOn)} days', 'shown only past FAR_START_DAYS'],
  ['crm/logic/settingLines.ts', '{n} days', 'GYM_UNLOCK_GRACE_DAYS, a fixed grace'],
  ['crm/logic/trainerView.ts', '${quiet} days', 'shown only from QUIET_DAYS'],
  ['crm/logic/trainerView.ts', '${quiet} days', 'shown only from QUIET_DAYS'],
  ['crm/logic/webPush.ts', '{n} seconds', 'tooSoon; AlertsCards picks tooSoonOne for 1 second'],
  ['crm/machines/entryMachineAdmin.ts', '${brand.label} machines', 'a brand name, not a count'],
  ['crm/machines/handler.ts', '${visits.length} visits', 'the reply log line for the door machine, not shown to a person'],
  ['crm/shop/ShopScreen.tsx', "${STATUS_LABEL[filter as OrderStatus]?.toLowerCase() ?? ''} orders", 'a status word, not a count'],
  ['crm/ui/GetStartedCard.tsx', '{total} steps', 'the Get started list has several steps'],
  ['crm/ui/OwnerNumbers.tsx', '${range.kind} days', 'the presets 7 / 30 / 90'],
  ['crm/ui/OwnerNumbers.tsx', '${range.kind} days', 'the presets 7 / 30 / 90'],
  ['crm/ui/OwnerNumbers.tsx', '${range.kind} days', 'the presets 7 / 30 / 90'],
  ['crm/ui/OwnerNumbers.tsx', '${range.kind} days', 'the presets 7 / 30 / 90'],
  ['crm/ui/OwnerNumbers.tsx', '${range.kind} days', 'the presets 7 / 30 / 90'],
  ['crm/logic/needsYou.ts', '{n} people', 'its helper `counted` takes the line for one and the line for many'],
  ['crm/logic/needsYou.ts', '{n} people', 'its helper `counted` takes the line for one and the line for many'],
  ['crm/logic/needsYou.ts', '{n} people', 'its helper `counted` takes the line for one and the line for many'],
  ['crm/logic/todayCalm.ts', '{n} days', 'away: the list begins at 7 days'],
  ['crm/logic/todayCalm.ts', '{n} days', 'its helper `days` picks "Joined yesterday" for 1'],
  ['crm/logic/todayCalm.ts', '{n} days', 'away: the list begins at 7 days'],
  ['crm/logic/todayCalm.ts', '{n} days', 'away: the list begins at 7 days'],
  ['crm/logic/todayCalm.ts', '{n} days', 'away: the list begins at 7 days'],
  ['crm/logic/todayCalm.ts', '{gap} days', 'a gap of 1 says "every day"'],
  ['crm/logic/todayCalm.ts', '{k} times', 'only for 2 or more times a week; less often says "every {gap} days"'],
  ['crm/ui/ProgressView.tsx', '{n} workouts', '"Show all {n} workouts" shows only past the short list'],
  ['crm/ui/TodayNeeds.tsx', '{n} members', '`one` is set for a single member: "Geeta Rawat: fees due today"'],
  ['crm/ui/TodayNeeds.tsx', '{n} plans', '`one` is set for a single plan: "Ravi Kumar: plan ends today"'],
  ['crm/ui/forms/ExtendMembershipSheet.tsx', '${d} days', 'QUICK_DAYS 7 / 15 / 30'],
  ['crm/ui/forms/SellMembershipSheet.tsx', '{n} days', 'DESK_BACKDATE_DAYS (31), a fixed limit'],
  ['crm/ui/screens/Challenges.tsx', '{days} days', 'the days of a form without a fault: 7 or more'],
  ['crm/ui/screens/Challenges.tsx', '{n} days', 'pastDays of the server (21), a fixed limit'],
  ['crm/ui/screens/Challenges.tsx', '{n} winners', 'the question of "Give all": the button shows only for 2 winners or more'],
  ['crm/ui/screens/Today.tsx', '{days} days', 'WINBACK_WINDOW_DAYS'],
  ['crm/ui/screens/Trainers.tsx', '${l} minutes', 'LENGTHS, class lengths of 30 minutes or more'],
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

/** Every unguarded count in one file's text, as its exact matched text. PURE. */
function unguarded(text: string): string[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || LOG.test(line)) return;
    for (const m of line.matchAll(HIT)) {
      const expr = (m[2] ?? m[3] ?? '1').trim();
      if (expr !== '1') {
        if (CONSTANT.test(expr)) continue;
        if (GUARD.test(lines.slice(Math.max(0, i - 3), i + 1).join('\n'))) continue;
      }
      out.push(m[0]);
    }
  });
  return out;
}

const sources = [
  ...walk(SRC)
    .map((p) => ({ file: p.slice(SRC.length).replace(/\\/g, '/'), p }))
    .filter(({ file }) => file !== 'crm/lang/hinglish.ts'),
  ...readdirSync(PANEL)
    .filter((f) => f.endsWith('.js') && !f.includes('.test.'))
    .map((f) => ({ file: `deploy/panel/${f}`, p: join(PANEL, f) })),
];

const key = (file: string, text: string) => `${file} | ${text}`;

describe('R-894: no "1 members" — every count picks one or many', () => {
  it('scans the admin app and the panel Worker', () => {
    expect(sources.length).toBeGreaterThan(300);
    expect(sources.some((s) => s.file === 'deploy/panel/joinPay.js')).toBe(true);
  });

  it('every count in front of a plural word has a one-or-many choice, or a listed reason', () => {
    const found = sources.flatMap(({ file, p }) => unguarded(readFileSync(p, 'utf8')).map((t) => key(file, t))).sort();
    const allowed = ALLOWED.map(([file, text]) => key(file, text)).sort();
    // A new line here: use countOf / oneOrMany (logic/plural.ts). A line that left: take it out of ALLOWED.
    expect(found).toEqual(allowed);
  });

  it('every allowance says why', () => {
    for (const [file, text, why] of ALLOWED) expect(why.length, key(file, text)).toBeGreaterThan(5);
  });

  it('catches each way of writing it, and not the guarded or quiet ones', () => {
    expect(unguarded("line('Fees due: {n} members', { n: dues.length })")).toEqual(['{n} members']);
    expect(unguarded('return `${d} days ago`;')).toEqual(['${d} days']);
    expect(unguarded("const s = '1 days';")).toEqual(['1 days']);
    expect(unguarded('<p>{count} members</p>')).toEqual(['{count} members']);
    // Guarded: the older ternary, countOf, oneOrMany, and the ternary on the line above.
    expect(unguarded("n === 1 ? '1 day' : `${n} days`")).toEqual([]);
    expect(unguarded("const x = `${countOf(n, 'day')} later`;")).toEqual([]);
    expect(unguarded("oneOrMany(n, line('1 member'), line('{n} members', { n }))")).toEqual([]);
    expect(unguarded('const w = m.n === 1\n  ? "1 visit"\n  : `${m.n} visits`;')).toEqual([]);
    // A fixed constant, a JSX prop, a comment, a log, a bigger typed number: not counts to choose.
    expect(unguarded('`Up to ${LIMITS.photos} photos`')).toEqual([]);
    expect(unguarded('<Card items={list} orders={orders} />')).toEqual([]);
    expect(unguarded("// it said '{n} members' here")).toEqual([]);
    expect(unguarded('console.log(`sent ${n} messages`);')).toEqual([]);
    expect(unguarded("'Members see tips after 4 right weeks'")).toEqual([]);
    expect(unguarded("'in 11 days'")).toEqual([]);
  });
});
