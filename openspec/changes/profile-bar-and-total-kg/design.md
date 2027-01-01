# Design: profile-bar-and-total-kg

## D1 The bar (F679)
- New file `apps/mobile/src/tracker/components/profile/ProgressFold.tsx`, export `ProgressFold({ children })`.
- Look: the row of Calendar right under it (`profile.tsx`, `testID="profile-calendar"`): minHeight 56, gap `space.md`, padding `space.lg` and `space.md`, `radius.md`, border 1, `color.surface`, pressed `color.surfaceRaised`. When it is open the border is `color.borderStrong`, as in `FoldSection.tsx`. Left: `Icon name="chart" size={22} color={color.ink}`. Middle: title "Your progress" (`type.bodySemi`, `type.size.body`, `color.ink`), under it "Charts, exercises, records, body and reports" (`type.body`, `type.size.sub`, `color.inkMuted`; it may take two lines). Right: `Icon name="chevron-right" size={18} color={color.inkMuted}`, turned: it points down when closed and up when open (changed 1 Jan 2027 after the fresh-eyes review: the arrow to the right of the Calendar row means "opens a new page").
- `FoldSection` itself is not used: it needs a count ("12 sets · see them"), and five pages are not a count.
- `testID="profile-progress-bar"`, `accessibilityRole="button"`, `accessibilityState={{ expanded: open }}`, `accessibilityLabel="Your progress. Charts, exercises, records, body and reports"`.
- A tap gives the same light tick as Calendar (`tap()`), and the rows show at once, with no movement (as each fold of the app).
- Open or closed: a variable of the file, closed at the start of the app. It is not saved. So: closed after the app is fully closed and started again; it stays as it is when the member opens Charts and comes back, or goes to another tab.
- `profile.tsx`: the block with the heading "Your progress" becomes `<ProgressFold>` with the same children in the same order: Charts, Exercises, Records, Body, the reports, and the line "Your monthly report and year in review show here after your first workout." The four rows and the report rows keep their words, icons, test ids and targets. The old heading (small capital letters) goes; the bar has the name.
- The order of the page stays: name and numbers, hint, chart, next-workout line, bar, Calendar, Badges, workouts.

## D2 The words (F680)
- `apps/mobile/src/lib/units.ts`: new `workoutLiftedWords(u = current, capital = false)`: "total kg lifted", "Total kg lifted", "total lb lifted", "Total lb lifted". It is built on `liftedWords`, which stays as it is.
- The rule: a label over the number of ONE workout uses the new words. A chart, a period, a report, the ranking, a challenge, one exercise, and the line that counts during a workout ("1,470 kg lifted · 3 sets") use the old ones.

| Place | File | Before | After |
|---|---|---|---|
| Workout in the list of Profile | `src/tracker/services/feedCard.ts` | Kg lifted | Total kg lifted |
| Page of a workout | `src/tracker/services/workoutDetail.ts` | Kg lifted | Total kg lifted |
| Orange card after a workout | `src/tracker/services/kgHero.ts` | Kg lifted | Total kg lifted |
| Tile in the summary | `src/tracker/components/SessionSummary.tsx` | Kg lifted | Total kg lifted |
| Card of a logged workout in the chat | `src/components/chat/cards/WorkoutLoggedCard.tsx` | kg lifted | total kg lifted (centred, two lines when the card is narrow) |
| Workout of a gym mate | `src/shop/mateProfile.ts`, `MATE_WORDS.stats` | Kg lifted, Lb lifted | Total kg lifted, Total lb lifted |
| Line for a missing body weight | `WorkoutDetail.tsx`, `SessionSummary.tsx` | Log your body weight so pull-ups and dips count in your kg lifted. | Log your body weight so pull-ups and dips count in your total kg lifted. |

- A screen reader hears the same words, because each label is also what it reads.

## D3 How the number is made
- New pure function `liftedHelp(data, units)` in `src/tracker/services/workoutDetail.ts`. It gives null when the workout shows no kg (`totalVolumeKg` not over 0.5). `WorkoutDetail.tsx` shows it right under the numbers, `testID="workout-lifted-help"`, `type.body`, `type.size.sub`, `color.inkMuted`, line height 20. The line about the missing body weight stays under it.
- First part, always: "Total kg lifted is weight × reps, all sets added up. Example: 60 kg × 10 reps = 600 kg." In pounds: "Total lb lifted is weight × reps, all sets added up. Example: 135 lb × 10 reps = 1,350 lb."
- Then only the sentences that are true for THIS workout, in this order, each after a space:
  1. A counted set of an exercise typed as one of two dumbbells (`both`, `both_side`): "Both dumbbells count: two of 20 kg are 40 kg." In pounds: "Both dumbbells count: two of 45 lb are 90 lb."
  2. A counted set of an exercise typed for one side (`side`, `both_side`): "With one side at a time, both sides count."
  3. A counted set of an exercise with body weight in it (`bwShare` over 0, an assisted one too), and `needsBodyweight` is false: "Exercises like pull-ups and dips also count your body weight."
  4. A counted set of an assisted exercise (the machine takes weight off), and `needsBodyweight` is false: "The help of an assisted machine is taken off."
  5. A warm-up set is in the workout: "Warm-up sets do not count."
- A counted set: not a warm-up, reps over 0, and it adds kg to the total: the exercise is of the kind weight and reps with a weight over 0, or it is of the body weight family and the body weight is known or weight was added. A set without weight adds 0, so the first sentence stays true for it.
- How a set was counted: `setMeta[set.id].loadMode` when it is there, else the one of the exercise (the rule of `setVolumeKg` in `engine/volume.ts`).
- Why the extra lines: without them a member who works it out for two dumbbells of 20 kg gets half of our number, and the help makes a new question. The two with a number in them show how to work it out.
- Gym mate page (`src/shop/mateProfile.ts` and the page that shows it): the number that a gym mate gets leaves body weight out, because body weight is private. So the line "You see the last 60 days." gets one more sentence, once on the page: "Body weight is not counted." The Gym feed does the same (task 2.16 of gym-feed).

## D4 Papers
- `deploy/panel/helpArticles.js` (plain straight quotes inside the texts, as the file has today; the whole file stays under its own limit of 47,500 letters): the words are right for the app of today and for the new one, because the panel can go live first:
  - `progress-and-records`: "Below the chart, \"Your progress\" has Charts, Exercises, Records, Body and Reports. If they do not show, tap it. " At the end: "Total kg lifted is weight × reps of all sets." Its other sentences are a little shorter, so that the article stays under 120 words and the file under 47,500 letters.
  - `exercises-and-your-own`: "1. On the Profile tab, open \"Your progress\" and tap \"Exercises\". "
  - `body-weight-and-photos`: "1. On the Profile tab, open \"Your progress\" and tap \"Body\". "
- What's new, for the release: "Each workout now says \"Total kg lifted\". Open a workout to see how it adds up." and "Your Profile is shorter: tap \"Your progress\" to open Charts, Exercises, Records, Body and Reports." with the button "Open Profile" (`/profile`) They wait in `PROGRESS.md` (waiting list of the next version).
- The hint "Progress is now on your Profile, below the chart." stays true.

## Android and iPhone
The same code and the same look. No part is different.

## Source of truth and refresh
The bar has no data of its own. The report rows come from the same read as today; when they come while the bar is open, they stand at the end of the list. The numbers of a workout do not change, only their name.

## Who sees what

| Who | Sees | Can do | Why |
|---|---|---|---|
| Member with workouts | The closed bar, then Calendar, Badges, and the workouts with "Total kg lifted" | Open the bar and each page in it | The workouts come sooner; the number is clear |
| New member with no workout | The closed bar; in it the four rows and the line about the monthly report; no number yet | Open the bar | The same place from day one |
| Member who counts in pounds | "Total lb lifted" and the example in lb | The same | Own unit |
| Member with a workout without kg (a run, a plank) | Reps or Distance as today, no help line | Read | A line about kg would be wrong |
| Gym mate | "Total kg lifted" on each workout of the member, and once "Body weight is not counted." | Read | The same words on both phones; the number has no body weight in it |
| Owner, staff, trainer, HQ | Nothing new | Nothing | Their pages show weeks, not one workout |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| A member opens or closes the bar | Nobody | Nothing | Not told; it never leaves the phone | none |
| A member gets the new version | The member | The two lines of "What's new" | In the app | At the first start |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| The rows in `profile.tsx` | Charts page | still works: Charts page | `uat-rel-f199-profile-progress.yaml`, `sub-progress-row.yaml` (38 flows) |
| The rows in `profile.tsx` | Exercises page, Records page, Body page | still works: Exercises page, Records page, Body page | `uat-rel-f199-profile-progress.yaml` |
| The report rows | Monthly report | still works: Monthly report | `uat-rel-r858-d-neighbours.yaml`, `uat-rel-f199-profile-progress.yaml` |
| Place of the bar on the page | Calendar row, Badges row | still works: Calendar row, Badges row | `sub-profile-tile.yaml` users, `uat-rel-f199-profile-progress.yaml` |
| Page order above the bar | Chart and next-workout line | still works: Chart and next-workout line | `f199ProgressInProfile.test.ts`, `uat-rel-f199-profile-progress.yaml` |
| `goBack.ts`: Back from the pages | Back button | still works: Back button | `f199ProgressInProfile.test.ts`, the flow |
| `units.ts` | Chart words, report words, ranking words | still works: Chart words, report words, ranking words | `memberWords.test.ts`, `d05CountsRecords.test.ts`, `redesignR5.test.ts` line 87, `boardWords.test.ts` |
| `kgHero.ts` | Orange card after a workout | still works: Orange card after a workout | `r147KgHero.test.ts`, `f438OrangeCard.test.ts`, `uat-a2.yaml`, `uat-f5.yaml` |
| `finishAnswer` (not changed) | Facts line and coach note | still works: Facts line and coach note | `finishFlow.test.ts`, `coachNote.test.ts` |
| `mateProfile.ts` | Gym mate page | still works: Gym mate page | `mateProfile.test.ts` |
| Share picture (not changed) | Share picture | still works: Share picture | `phase3PhoneReview.test.ts`, `v0251.test.ts`, `auditPhase5Body.test.ts` |
| Label read by the update test on the old and the new app | App update | still works: App update | `update-proof-read.yaml` |
| Help pages for members | Help page | still works: Help page | `deploy/panel/helpArticles.test.mjs`, `f199ProgressInProfile.test.ts` |

## Neighbour change
The Gym feed (`gym-feed`, branch lab/gym-feed-2) shows workouts of members with "Kg lifted" (`feedWords.ts`). When this change is joined there, the feed uses `workoutLiftedWords` too: one line in `feedWords.ts` and its test, the sentence "Body weight is not counted." once on the member's page, and a card that holds "Total kg lifted" at his text size. It is written into the tasks of gym-feed as 2.16. The old page of a gym mate goes away with the feed; until then it has the new words.
