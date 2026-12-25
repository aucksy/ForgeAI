# Design: the gym leaderboard shows the kg you lift

Code read on 24 December 2026 at branch build/words-true (390e687a4). Paths that start with `src/`, `test/` or `qa/` are under `apps/mobile/`.

**Base for the build:** a fresh worktree of origin/main after the Saturday release (26 December 2026).

**Never edit:** `src/engine/*`, `src/db/schema.ts`, `src/shop/mateProfile.ts`, `src/shop/trainerShare.ts`, `supabase/*`, `apps/hq/*`, `android/wear/*`. In `src/tracker/services/volumeService.ts` add only; no function that exists changes.

## How it works today

- `src/shop/leaderboardSync.ts` (`days`) reads `getSessionTotalsBetween` for the past 31 days and hands it to `boardDays` (`src/shop/leaderboard.ts`), which makes one line for each day: `d`, `w`, `kg`.
- That total comes from `setVolumeKg` (`src/tracker/engine/volume.ts`). For the kinds `reps`, `weighted` and `assisted` it adds the exercise's share of the body weight (`bwShare`, 1 for the pull-up and dip families, else 0).
- The same file has `barSetKg` (R-858): the typed weight × reps with the counting (two dumbbells, one side) and no body weight. The share picture, the share text and the period pictures use it.
- When it sends (`leaderboardPush.ts`): at each app start, back in the app and on the Gym tab at most every 10 minutes, and at once after a workout is saved or deleted.
- Server (`supabase/migrations/0037_leaderboard.sql`, `0091_challenge_checkins.sql`): `member_board_push` deletes the member's days from 31 days ago on and writes the new ones. The phone sends 31 days: this day and the 30 before (`boardFromDay`). The list adds up the past 30 days. A challenge adds up its own days (7 to 31). `_challenge_results` keeps who hit the goal at the first look after the end; from then on only the kept result is read: by the member for 7 days, by the panel for up to 12 months. Days are deleted after 62 days.

## Decisions

**D1. One rule, the one that exists.** The leaderboard uses `barSetKg`. No second copy of the rule is written.

**D2. An assisted machine counts 0.** The number that the member types there is the help of the machine, stored below zero. It is not a weight that the member lifts. With the help as kg, more help would give a better place. Below 0 is cut per set, so the help never takes kg away from another exercise.

**D3. A new read, beside the old one.** In `src/tracker/services/volumeService.ts`, directly after `getSessionTotalsBetween`; add `barSetKg` to the import from `../engine/volume`:

```ts
/** What the gym leaderboard counts for one workout: the kg on the bar, the dumbbells, the machine or the belt (`barSetKg`). */
export interface LiftedTotals {
  sessionId: string;
  dateISO: string;
  liftedKg: number;
  /** Working sets (warm-ups never count; a plank or a run is a set too). */
  sets: number;
}

/** Every workout between two days that has a working set, by the leaderboard's rule. The member's own totals keep `getSessionTotalsBetween`. */
export async function getLiftedTotalsBetween(fromISO: string, toISO: string): Promise<LiftedTotals[]> {
  const { rows, ctx } = await readRange(fromISO, toISO);
  const out = new Map<string, LiftedTotals>();
  for (const r of rows) {
    if (r.is_warmup === 1) continue;
    const t = out.get(r.session_id) ?? { sessionId: r.session_id, dateISO: r.date_iso, liftedKg: 0, sets: 0 };
    t.liftedKg += barSetKg(
      { weightKg: r.weight_kg, reps: r.reps, isWarmup: false, loadMode: isLoadMode(r.load_mode) ? r.load_mode : null },
      ctx.exercises.get(r.exercise_id) ?? PLAIN,
    );
    t.sets += 1;
    out.set(r.session_id, t);
  }
  return [...out.values()];
}
```

**D4. `src/shop/leaderboard.ts`.** `WorkoutTotal` becomes `{ dateISO: string; liftedKg: number; sets: number }`, its comment "What `getLiftedTotalsBetween` gives for one workout (volumeService.ts), as far as this needs.", and `boardDays` adds `t.liftedKg` in place of `t.volumeKg`. In the head comment, "(the app's ONE volume rule, tracker/engine/volume.ts)" becomes "(the weight on the bar, the dumbbells or the machine: `barSetKg`, tracker/engine/volume.ts)". All limits stay.

**D5. `src/shop/leaderboardSync.ts`, `days`:**

```ts
  days: async () => {
    const { getLiftedTotalsBetween } = await import('@/tracker/services/volumeService');
    const today = todayISO();
    return boardDays(await getLiftedTotalsBetween(boardFromDay(today), today), today);
  },
```

**D6. The change of rule is at the first open, for all 31 days.** The send at the app start already carries all 31 days and replaces the old ones, so no extra code and no mark on the phone is needed. I looked at three ways:

| Way | Good | Bad |
|---|---|---|
| At the first open, all 31 days (picked) | The number and its reason come at the same moment. A member's days never mix two rules. No new state. | A running kg challenge moves once |
| From the 1st of the next month | One day for the whole gym | The news comes weeks before the drop, so the drop has no reason. The list covers 30 days and not a month, so two rules still mix. |
| Keep the old count for the days of a kg challenge that ran at the update | The updated member's progress does not move | The challenge and the list add up the same stored days (`gym_member_days`), so body weight would stay on the list for up to 31 days, against the owner's words. The other half stays uneven: an old version keeps its count in every later challenge too. New state on the phone and a read before each send. |
| Start the new rule for a challenge at its next start | Even for everyone with the new version | The server would need a second kg for each day: a database change, and old versions could not send it |

So the simplest true way is: one rule from the first open, and the gym is told both halves (D9). The gym confirms each winner and can add free days by hand, as today.

**D7. No server change.** The two numbers and their form stay. The old version keeps working. The server does not know which rule made a number, and it does not need to.

**D8. The words on the card.** In `BOARD_WORDS` (`src/shop/boardWords.ts`) three new lines:
- `kgNote`: "Your number here counts the weight on the bar, dumbbells or machine. Pull-ups and dips count only the weight you add. Assisted pull-ups and dips count 0." It speaks of the member's own number, so it is also true beside a member with an old version, and it has no "kg" for a member who uses pounds.
- `kgEmpty`: "Nobody has logged a weight yet. Log a set with a weight to start this list."
- `kgNotListed`: "You are not on this list yet. Log a set with a weight to join."

In the same file a pure function; an ended challenge shows a kept result, perhaps by the old rule, so the line does not stand there:

```ts
/** Does the challenge block say what counts? Only a kg challenge that still runs: an ended one shows its kept result. PURE. */
export function kgNoteInChallenge(c: Pick<BoardChallenge, 'measure' | 'endsOn'> | null, today: string): boolean {
  return c != null && c.measure === 'kg' && c.endsOn >= today;
}
```

In `src/shop/LeaderboardCard.tsx`, each new text with `textStyle()`:
- directly under `SegmentedTabs`: `kgNote` when `tab === 'kg' && !kgNoteInChallenge(board.challenge, today)`;
- in `ChallengeBlock`, first `const says = kgNoteInChallenge(c, today);`, then directly under its progress line: `{says ? <Text style={textStyle()}>{BOARD_WORDS.kgNote}</Text> : null}`; the block's `accessibilityLabel` becomes `` `${c.title}. ${line}.${says ? ` ${BOARD_WORDS.kgNote}` : ''}${c.hit ? ` ${BOARD_WORDS.hit(c.prizeDays)}` : ''}` ``;
- the empty line: `tab === 'kg' ? BOARD_WORDS.kgEmpty : BOARD_WORDS.empty`;
- the not-listed line: `tab === 'kg' ? BOARD_WORDS.kgNotListed : BOARD_WORDS.notListed`.

Reason: a member with only body-weight sets has workouts, so "Log a workout to join" would send them the wrong way.

**D9. The panel.** Its words go live before the app release, so each names the app version and is true before and after it. `0.87.0` is the version of the release it ships in (first planned for 0.88.0). When that release gets another number, the main chat changes it in all places of D9 and D10 before the panel deploy.

- `apps/dashboard/src/crm/ui/screens/Challenges.tsx`, `goalHint` for kg: "Total kg that each member lifts on the days of the challenge, from the workouts saved in the app. From app version 0.87.0, pull-ups and dips count only the added weight. For these two, older versions also count body weight."
- The same file, the empty list: when `tab === 'kg'`, "No kg to show yet. Totals appear after members save a workout with weights in the MettleUp app."; else the sentence of today.
- `apps/dashboard/src/crm/lang/hinglish.ts`: the pair of the old hint is replaced, and one pair is new. Hint: "In dino mein member kul kitne kg uthata hai, app se gina jaata hai. App version 0.87.0 se pull-ups aur dips mein sirf joda hua weight ginta hai. In dono mein purane versions body weight bhi ginte hain." Empty list: "Abhi dikhane ke liye koi kg nahi hai. Members ke MettleUp app mein weight wala workout save karne ke baad total dikhte hain."
- `ADMIN_NEWS` (`apps/dashboard/src/crm/logic/whatsNew.ts`), entry of the panel's deploy day, two lines:
  1. "From app version 0.87.0, \"Kg lifted\" counts only the added weight for pull-ups and dips. A member's number can go down when they update the app." with `go: { label: 'Open Challenges', path: '/challenges' }`
  2. "Older app versions still count body weight. So in a running kg challenge, a member who updates the app can drop below the goal. The owner can then add the free days for that member by hand."

**D10. Help articles** (`deploy/panel/helpArticles.js`), at the end of the text of each. Both articles were shortened in the build, because all articles share one limit of 46,500 letters:
- `challenges-and-leaderboard`: "\"Kg lifted\" counts the weight on the bar, dumbbells or machine. From app version 0.87.0, pull-ups and dips count only added weight, not body weight."
- `gym-privacy-and-leaving`: "\"Kg lifted\" counts the weight on the bar, dumbbells or machine. From app version 0.87.0, pull-ups and dips count only added weight. The totals in Profile also count body weight."

**D11. What's new for the member**, a line for the owner's pick: "On the gym leaderboard, pull-ups and dips now count only the weight you add. Your kg may be lower than before." with `go: { label: 'Open the leaderboard', href: '/shop', section: 'board' }`. If he does not pick it, the line on the card still gives the reason.

**D12. Texts that stay, read one by one.** The privacy notice (section 4B "Leaderboard numbers: how many workouts you logged and kg you lifted, each day of the last 31 days. Nothing else", the 62 days, the Hindi copy), the data agreement ("your workout totals for our leaderboard"), the terms (no sentence on it), the join screen ("the total weight you lifted"), "What my gym can see", the store texts. Each is true under the new rule, so none changes.

**D13. Order.** The panel and the help articles go live first, then the app release (his rule of 21 December 2026). No database part.

## Example numbers

An example member of 70 kg. "Old" adds the body weight for the pull-up and dip families.

| Day | Exercise | Sets | Old kg | New kg |
|---|---|---|---|---|
| Push day | Bench press, 60 kg | 3 × 8 | 1,440 | 1,440 |
| | Incline dumbbell press, two of 20 kg | 3 × 10 | 1,200 | 1,200 |
| | Dips, no added weight | 3 × 10 | 2,100 | 0 |
| | Cable pushdown, 25 kg | 3 × 12 | 900 | 900 |
| | **Total** | | **5,640** | **3,540** |
| Pull day | Weighted pull-ups, +10 kg | 3 × 6 | 1,440 | 180 |
| | Barbell row, 50 kg | 3 × 10 | 1,500 | 1,500 |
| | Dumbbell curl, two of 12 kg | 3 × 10 | 720 | 720 |
| | **Total** | | **3,660** | **2,400** |
| Assisted day | Assisted pull-ups, 20 kg of help | 3 × 8 | 1,200 | 0 |
| | Pulldown, 45 kg | 3 × 10 | 1,350 | 1,350 |
| | **Total** | | **2,550** | **1,350** |
| Body-weight day | Pull-ups | 3 × 8 | 1,680 | 0 |
| | Push-ups 3 × 15, plank 3 × 60 s | | 0 | 0 |
| | **Total** | | **1,680** | **0** (1 workout counts) |

## Who else sees this member's kg

| Place | Who sees it | Rule today | After |
|---|---|---|---|
| Gym tab, "Kg lifted" list | Members of the gym | With body weight | `barSetKg` |
| Kg challenge: progress, who hit the goal | The member; owner and staff | With body weight | `barSetKg` for all days of a running one; a kept result stays (the member sees it for 7 days, without the line that says what counts) |
| Panel, Challenges: the top 10 | Owner and staff | With body weight | `barSetKg` for each member with the new version |
| Panel, winners of a challenge, and "Copy this list" (`winnersText`) for WhatsApp | Owner and staff, and who they send it to | With body weight | A running one: as the members' versions count. An ended one: the kept kg stay for up to 12 months, old count included |
| Gym mate's page | Members of the gym, when the switch is on | Typed weight × reps | the same |
| Trainer's chart and the "Progress" card on the panel | Trainer, owner | Typed weight × reps | the same |
| Share picture, share text, month and year pictures | Who the member sends them to | `barSetKg` | the same |
| Workout report that the gym asks for | The gym, after a yes | A list of sets, no total | the same |
| HQ | Nobody | No leaderboard there | the same |

## Which numbers stay (only the member sees them)

`setVolumeKg` and `getSessionTotalsBetween` do not change, so these stay: the running total in a workout, the finish screen, history, the Profile chart and week, Statistics, the monthly report, records, badges, the Next line, the recovery note, the Today widget, the watch.

## Source of truth and refresh

| Data | Source | How a screen gets it |
|---|---|---|
| The kg of a day | The phone's log; the server keeps the newest send | The Gym tab reads at once and again after its own send; the panel reads when the page opens |
| The result of a challenge | The server's kept result after the end | The same reads |

## Android and iPhone

The same shared code and the same words. No difference.

## User states

| State | What happens |
|---|---|
| No gym, signed out, sample data, under 18 | Nothing is sent, as today |
| New member | The first saved workout goes by the new rule; before it, "Workouts" says as today "No workouts logged yet..." or "You are not on the list yet...", "Kg lifted" says its own two lines |
| Only body-weight training | Counts on "Workouts"; on "Kg lifted" not listed, with the way to join |
| Plate machine, dumbbells | The weight as the member typed it; two dumbbells count both |
| Pounds | Saved in kg, sent in kg, shown in pounds, as today |
| Offline or slow line | No message; the next trigger sends it |
| App not opened for weeks | Old days leave the list after 30 days; the first open sends the rest |
| Imported history | Workouts of the past 31 days count by the kind of each exercise |
| Deleted or edited workout | A delete sends at once; an edit goes with the next send |
| Name off, hidden by the gym | "A member"; left out of the top 10, as today |
| Reinstall, and the gym joins the two entries | Each day keeps the greater kg (`0189_one_alert_for_a_new_person.sql`, line 375); the next send of the phone puts its 31 days right |
| Assisted exercise logged with a plain weight (old log, import) | Counts that weight, as a weight exercise does (`catalogSync.ts`, `linkLogType`); a known limit |
| Two phones, one with the old version | The newest send gives the number until both have the new version |
| Watch workout | Saved on the phone, counts there |
| Paused or expired membership | The same: the list does not look at the plan |
| App closed in the middle of a send | The server changes all days in one step or none; the next open sends again |

## Impact map

The scan tool did not finish within 2 minutes on the laptop and was stopped. These rows come from a code search, folder by folder, and from the system map rows F-phone-328, F-phone-419, F-phone-230, F-panel-207, F-panel-208, F-panel-527, F-panel-617, F-panel-1127. Task 6.1 runs the scan in the build.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `src/tracker/services/volumeService.ts` (one function added) | the Profile chart; history; the finish screen; reports; badges; the Next line | still works: the Profile chart, history, the finish screen, reports, badges and the Next line | test/db/r688LiveTotalReal.test.ts; test/tracker/r499NextGoal.test.ts; test/db/leaderboardLiftedReal.test.ts (new) |
| `barSetKg` in `src/tracker/engine/volume.ts` (read, not changed) | the share picture; the share text | still works: the share picture and the share text | test/tracker/shareText.test.ts; the R-858 test file |
| `src/shop/leaderboard.ts` (`boardDays`) | the Workouts list; a workouts challenge; a day above the kg limit; the fourth workout of a day | still works: the Workouts list and a workouts challenge; still works: a day above 60,000 kg and a fourth workout on one day | test/shop/leaderboard.test.ts; supabase/tests/0037_leaderboard.sql |
| `src/shop/leaderboardSync.ts` (`days`) | sends after a deleted, edited, imported or watch workout; the name switch; under 18; no gym; sample data | still works: a deleted, edited, imported or watch workout; still works: name switch off, hidden member, under 18, no gym, sample data | test/shop/leaderboardPush.test.ts; test/shop/leaderboardSync.test.ts |
| The workouts that leave the phone | the gym mate's page; the trainer's chart | still works: the gym mate's page and the trainer's chart | test/shop/mateProfile.test.ts; test/shop/trainerShare.test.ts |
| `src/shop/boardWords.ts`, `src/shop/LeaderboardCard.tsx` | What my gym can see; the join screen; the privacy notice | still works: What my gym can see, the join screen and the privacy notice | test/shop/boardWords.test.ts |
| `apps/dashboard/src/crm/ui/screens/Challenges.tsx`, `lang/hinglish.ts`, `logic/whatsNew.ts`, `deploy/panel/helpArticles.js` | none: new words only, no number and no control changes | none: the scenarios of "The gym knows what the kg mean" cover it | the panel's word tests and the help article tests in the CI run |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| Member in a gym, new version | The kg that they lifted, and the line that says what counts | As today |
| Member with only body-weight training | "Workouts" as today; "Kg lifted" with the way to join | Log a set with a weight |
| Member with an old version | The old count for themselves, the new count for members with the new version | Update the app |
| Member in a running kg challenge | Progress by the new rule, with the line that says what counts | As today |
| Member after a kg challenge ended | The kept result for 7 days, without that line | As today |
| Member with no gym | No change | As today |
| Owner | New numbers, the kg goal's hint, two news lines; past winners with their kept kg | Set a goal that fits; add free days by hand, as today |
| Front desk | New numbers and the news lines, no change of a challenge | As today |
| Trainer, HQ, visitor of the website | No change | As today |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| First open of the new version | Gym mates, owner, staff | The member's new number | The list; the owner by the panel's news on the deploy day | Under 60 seconds with internet; seen at the next look |
| A workout is saved or deleted | The same | The new total | The list | Under 60 seconds with internet |
| The owner starts a kg challenge | Members | The goal, their progress, what counts | The Gym tab, as today | Up to 10 minutes, as today |
| The member's progress goes down in a running kg challenge | The member, the owner | The new progress; the line that says what counts | What's new, the line on the card, the panel's news | At the first open |
