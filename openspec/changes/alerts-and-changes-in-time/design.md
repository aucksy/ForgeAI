# Design

All paths are under apps/mobile/ unless the path starts with openspec/ or docs/. The builder makes no decision. Read the named lines before each edit; line numbers are of commit b065ac3e3.

## Part 1. The app shows the change

### D1. One mark: "the gym said that this changed" (new file src/shop/gymFresh.ts)
No native imports; only zustand and `noteKindFromTap` from ./pushPlan.

```ts
export type FreshKind = 'workout_plan' | 'diet_plan' | 'measurement';
const KINDS: readonly string[] = ['workout_plan', 'diet_plan', 'measurement'];
/** How often the gym said so in this app run. A screen that is open reads again when its number goes up. */
export const useGymFresh = create<Record<FreshKind, number>>(() => ({ workout_plan: 0, diet_plan: 0, measurement: 0 }));
/** The number that the newest good answer covered. */
const covered: Record<FreshKind, number> = { workout_plan: 0, diet_plan: 0, measurement: 0 };
let planTap = 0; // the workout_plan number of the newest TAP; 0 = none
```
- `gymSaidChanged(data: unknown, tapped: boolean): void`: kind = noteKindFromTap(data); not one of KINDS: do nothing. Else the kind's number + 1; when `tapped` and the kind is workout_plan: planTap = the new number.
- `freshNumber(kind): number` = the number now. `freshWanted(kind): boolean` = number > covered[kind].
- `freshCovered(kind, n): void`: covered[kind] = max(covered[kind], n); for workout_plan, when n >= planTap: planTap = 0.
- `planTapped(): boolean` = planTap > 0.
- `resetGymFreshForTests()`.

Memory only: after the app was closed, each page asks the gym anyway.

### D2. Where the mark is set
- A tap: `src/tracker/components/WorkoutPresenceHost.tsx`, first line of `openWorkout(route, data)`: `gymSaidChanged(data, true);`. It covers Android and iPhone, warm and cold.
- An arrival (Android): `src/shop/noticeAlertsRun.ts` `onPushArrived(raw)`, first line inside `try`: `gymSaidChanged(raw, false);`. The push task runs for each push while the app lives.
- A workout reminder also has the route '/workout', but its data has no `push`, so it sets no mark.

### D3. The three reads obey the mark
- `src/tracker/services/gymPlansSync.ts` `syncGymPlans`: `const wanted = freshWanted('workout_plan')`. The 10-minute window counts only when `!opts.force && !wanted`. When `running` is set: `wanted` false: return `running` as today; `wanted` true: `return running.then((a) => syncGymPlans(link, opts).then((b) => a || b))`. At the start of a read: `const n = freshNumber('workout_plan'); const tapped = planTapped();`. After an answer that is not offline and not timeout (a good answer, "see the desk", missing, or a server error): `freshCovered('workout_plan', n)`. Offline or timeout: the mark stays, so the next look asks again.
- `src/tracker/services/gymBodySync.ts` `due()`: a new last parameter `wanted: boolean`; the window counts only when `!force && !wanted`. `syncGymMeasures` uses 'measurement', `syncGymDiets` uses 'diet_plan'; both take `n` at the start and call `freshCovered` with the same rule.

### D4. The open page reads again
- `src/tracker/components/WorkoutRoutines.tsx:421-437`: `const planNews = useGymFresh((s) => s.workout_plan);` and `[gymLink, planNews]` as the list of the focus effect. In the same effect: `AppState.addEventListener('change', (st) => { if (st === 'active') ask(); })`, where `ask` is the present call; remove the listener in the clean-up. The 10-minute window still holds there.
- `src/app/measures/index.tsx:165`: the same with 'measurement': the number joins the list of the effect that calls `syncGymMeasures`.
- `src/shop/DietPlanScreen.tsx` `refresh`: the number of 'diet_plan' joins the list of the focus effect. `refresh` keeps `const n = freshNumber('diet_plan')` at its start; at its end, when `freshNumber('diet_plan') !== n`, it runs `refresh(false)` once more. (Not `freshWanted`: offline that would never end.)

### D5. A deleted plan comes back after the tap (src/tracker/lib/gymPlanSteps.ts, gymPlansSync.ts)
- New PURE `planPrint(plan: GymPlan): string`: FNV-1a, 32 bit, over `JSON.stringify(plan.file.routines)`, as 8 hex letters, then '-' and the length of that text. Not `plan.version`: the gym's row version also goes up when the trainer only gives the plan to one more member.
- The known list (GYM_PLANS_KNOWN_KEY) stays a list of strings. Beside `<gym>:<plan>` it now also holds one `<gym>:<plan>#<print>`. New PURE `withPrint(known: Set<string>, key: string, print: string): Set<string>` takes older prints of the key away and adds this one; `printOf(known, key): string | null`.
- `syncGymPlans` writes the print after each save, and for each folder that is on the phone with the same version and has no print yet. It writes the list when it changed (compare the sorted lists, not the size).
- `gymSyncSteps(gymId, plans, folders, known, tapped = false)`: for a known plan with no folder: `if (!tapped || printOf(known, key) === planPrint(plan)) continue;`. So it comes back only after a tap, and only when its routines are not the ones that the member deleted. A list from an older app version has no print: after a tap the plan comes back.
- It comes back as a new folder, not followed, as a new gym plan does. "gym-wod" is not touched.

### D6. "Your own changes in Push 1 are kept." 
- `src/tracker/db/folderRepo.ts`: `FromGym` gets `keptIn?: string[]`. Its reader (line 132-134) keeps up to 20 strings that are not empty; none: no field.
- `gymPlansSync.ts`: take `{ folderId, keptEdits }` from `saveImportedFolder`. When `before` is set and `keptEdits` is not empty: `setFolderSettings(folderId, { ...(before.settings), fromGym: { ...fromGym, keptIn: keptEdits } })`. A new version that keeps nothing writes `fromGym` without `keptIn`, so the line goes.
- `src/shop/gymPlans.ts`: new PURE `keptLine(names: readonly string[]): string`: 1 name: `Your own changes in ${a} are kept.`; 2: `Your own changes in ${a} and ${b} are kept.`; 3 or more: `Your own changes in ${n} routines are kept.`
- `WorkoutRoutines.tsx:747`: under the `fromGymLine` text, a second Text with the same style and colour, only when `keptIn` is there and the plan is not "gone". `flexBasis: '100%'` puts it on its own line.

### D7. Read in the app: the pop-up goes (new file src/shop/trayClear.ts)
```ts
export type ReadKind = 'news' | 'trainer' | 'gym';
/** PURE. Which pop-ups a read takes away. `shown`: the ids in the phone's list before the read. */
export function readPopupIds(kind: ReadKind, ids: readonly string[], shown: readonly string[]): string[]
```
- news: `gym-notice-<id>` for each id. trainer: `trainer-reply-<id>` for each id. gym: each shown id that starts with `gym-talk-reply-` or `gym-gym_reply-`. Only ids that are in `shown` are returned.
- `shownPopupIds(): Promise<string[]>`: `getPresentedNotificationsAsync()`, the `request.identifier` of each. `clearReadPopups(kind, ids, shown)`: `dismissNotificationAsync` for each. Both load expo-notifications on Android and iPhone, and never throw (one `[ForgeErr] pop-ups:` line).
- `src/shop/InboxScreen.tsx:45-48`: after `markInboxSeen(ids)`: read `shownPopupIds()`, then `clearReadPopups('news', ids, shown)`.
- `src/shop/GymTalkScreen.tsx` `fetchAll`: `const shown = await shownPopupIds()` BEFORE the `Promise.all`; after it: `talk` not null: `clearReadPopups('gym', [], shown)`; `ask` not null: `clearReadPopups('trainer', <ids of the questions with answeredAt>, shown)`. A reply that lands during the read keeps its pop-up.
- The background jobs never call this file.

## Part 2. The alerts are heard

### D8. What the phone allows for one kind of alert (new file src/tracker/services/alertKind.ts)
```ts
export type AlertKindState = 'ok' | 'all-off' | 'kind-off' | 'silent' | null; // null: not known, or an iPhone
/** PURE. */
export function alertKindFrom(granted: boolean | null, ch: { importance: number; hasSound: boolean; vibrates: boolean } | null, imp: { NONE: number; DEFAULT: number }, appRings: boolean): AlertKindState
```
- granted false: 'all-off'. granted null: null. `ch` null: 'ok' (the kind is made with the first alert). importance NONE: 'kind-off'. importance under DEFAULT: 'silent'. No sound and no buzz: 'silent', and 'ok' when `appRings`. Else 'ok'.
- `readAlertKind(channelId, appRings)`: Android only; `getNotificationChannelAsync`; never throws. On iPhone null: an iPhone has one switch for the whole app, and the present lines cover it.
- `appRings` is true only for 'gym-messages' (D9).
- New native `openChannelSettings(id)`: `RestCard.kt` `fun openChannelSettings(ctx: Context, id: String): Boolean`, the same intent as `openAlertChannelSettings` with this id and no `ensureChannels`; it falls back to `openNotificationSettings(ctx)`. `ForgeRestModule.kt`: `Function("openChannelSettings") { id: String -> ... }`. `src/tracker/services/restCard.ts`: `openChannelSettings(id: string): boolean`, false without the native part. The caller then uses `Linking.openSettings()`.
- New component `src/components/settings/AlertKindRow.tsx`, props `{ kind: 'gym-messages' | 'gym-reminders' | 'workout-reminders'; on: boolean }`. It reads the state when it opens and when the app comes to the front. It draws a `LinkRow` (the row that GymSettings.tsx uses today) only when `on` and the state is 'kind-off' or 'silent'. A tap opens the setting of this kind.

| kind | 'kind-off' title | 'silent' title |
|---|---|---|
| gym-messages | Messages from your gym are off in your phone's settings | Messages from your gym make no sound on this phone |
| gym-reminders | Reminders from your gym are off in your phone's settings | Reminders from your gym make no sound on this phone |
| workout-reminders | Workout reminders are off in your phone's settings | Workout reminders make no sound on this phone |

Under line: 'kind-off': "Tap to turn them on." 'silent': "Tap to turn the sound on."
- Placed in `GymSettings.tsx` under the "blocked" row of each of the two switches, and in `src/tracker/phone/PhoneCard.tsx` under the "Workout reminders" switch. PhoneCard: `remindersBlocked()` is also true when only this kind is off; its caption and its button "Turn on notifications" stay for 'all-off'; for 'kind-off' the new row takes the place of the button.

### D9. A gym message rings on a phone that takes the sound (OPPO, OnePlus)
`AlertRing.kt`: new PURE `fun askedFor(channelId: String): Int = if (channelId == "gym-messages") NotificationManager.IMPORTANCE_HIGH else NotificationManager.IMPORTANCE_DEFAULT`. `ForgeRestModule.kt` `ringIfMuted`: `AlertRing.ringIfMuted(c, channelId, askedImportance = AlertRing.askedFor(channelId))`. The kind is made at HIGH in noticeAlertsRun.ts (ensureNoticeChannel). `plan()` does not change: a member who picks "None" keeps the importance HIGH, so that choice is still obeyed.

### D10. Settings tells the truth about reminders
`src/components/settings/settingsLines.ts` `notificationsLine(on, time, blocked = false)`: on and blocked: `Reminders on, but your phone blocks them`. `src/app/settings/index.tsx`: a state `remindersStopped`, read with `remindersBlocked()` on focus and when the app comes to the front; `true` only for the answer true. On iPhone the answer is null, so the line stays as it is.

### D11. The workout says it when only the rest alert is off
`src/tracker/components/RestTimerBar.tsx` `useAlertChecks`: `if (a.notifications === false)` becomes `if (restAlertStatus(a) === 'off')`. The words and "once in each workout" stay. 'silenced' shows nothing in the workout: there the app rings for the rest itself.

### D12. No loud sound on a silent phone (Android)
Move `ringerAllowsSound()` from `src/tracker/store/restTimerStore.ts` to `src/tracker/services/workoutSounds.ts` (exported). `playWorkoutSound` returns before it plays when it is false. `restTimerStore.ts:133` then calls `playWorkoutSound('rest')` with no check of its own. `previewRestSound` does not change: the member asks for it. The buzz does not change.

### D13. Undo stays long enough
- `src/app/session/active.tsx`: the effect at 566-570 goes. The hand-made bar at 1119-1142 becomes `<View style={{ marginBottom: space.sm }}><UndoBarSpot key={lastDeleted.set.key} message="Set removed" onAction={undoDelete} onDismiss={dismissUndo} /></View>`.
- `src/components/ui/undoClock.ts`: `UNDO_READER_MS = 20000`; PURE `undoStayMs(askedMs: number | undefined, phoneMs: number, readerOn: boolean): number` = the largest of UNDO_MIN_MS, askedMs, phoneMs, and UNDO_READER_MS when readerOn; `undoClock.stretch(s, extraMs)` adds to `remainingMs`.
- `src/components/ui/UndoBar.tsx`: once, when it opens: `AccessibilityInfo.isScreenReaderEnabled()` and `AccessibilityInfo.getRecommendedTimeoutMillis(UNDO_MIN_MS)` (a failed read counts as false and 6000); when `undoStayMs` is longer than the clock's start, stretch it by the difference. On iPhone: `AccessibilityInfo.announceForAccessibility(message)` (its live region works on Android only). Android keeps the live region and says it once.

### D14. A page for the phone tests (QA builds only)
New `src/app/qa-gym-note.tsx`, in the form of `src/app/qa-watch.tsx`. It works only with a new stand-in name `gymNote`, in the list `extra.qaStandIns` of app.json. .github/workflows/qa-device.yml (line 284) and the test build step of .github/workflows/ios.yml write that list. Another build only goes back. Address: `mettleup://qa-gym-note?step=<n>`.
- step=1: the gym's answer becomes plan "QA Plan" version 1 (one routine "Push 1": Bench Press, 3 sets of 8), through `setGymPlansAnswerForQa(answer)`, new in gymPlansSync.ts, which works only in a QA build.
- step=2: the answer becomes version 2 (4 sets of 8, and a second exercise, Squat), and the phone gets the pop-up "Your gym changed your workout plan: QA Plan. Tap to see it on the Workout tab." with the data `{ kind: 'gym-message', route: '/workout', push: 'workout_plan' }`, through `postPushInFront`. On an iPhone no pop-up is posted: the page calls `gymSaidChanged(data, true)` and opens the Workout tab, which is what a tap does.
- step=3: a trainer's reply pop-up `trainer-reply-qa` and a gym news pop-up `gym-notice-qa` are put in the phone's list, and Messages holds one unread message with the id `qa`.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| WorkoutPresenceHost.tsx (tap) | rest alert, workout reminder, "you are verified" note, orders, the team's reply | still works: every other pop-up opens its own page | part b (rest alert), test/tracker/f445TapRoute.test.ts ("you are verified" note), new cases in test/tracker/r1136GymChange.test.ts (workout reminder, orders, the team's reply) |
| gymPlansSync.ts, gymPlanSteps.ts | leaving a gym, a withdrawn plan, the workout of the day, the trainer's videos | still works: a plan that is no longer sent keeps its folder | test/shop/gymPlans.test.ts (leaving a gym, a withdrawn plan, the trainer's videos), test/shop/gymWod.test.ts (the workout of the day) |
| gymBodySync.ts | the Gym tab, the Body page off-line | still works: measurements and diet plans show off-line | test/lib/d46Outbox.test.ts (the Gym tab, the Body page off-line) |
| folderRepo.ts FromGym | the member's own folders, shared links, Hevy copy | still works: the member's own folders do not change | new cases in test/shop/gymPlans.test.ts (the member's own folders, shared links, Hevy copy) |
| WorkoutRoutines.tsx | new routine, follow a plan, start a routine | still works: a tab switch does not ask the gym each time | part ur (start a routine), test/tracker/auditC3Routines.test.ts (new routine, follow a plan) |
| InboxScreen.tsx, GymTalkScreen.tsx | the bell, the red count, the "seen" number at the desk | still works: the desk sees that the member read the message | test/shop/noticeAlertsRun.test.ts (the bell, the "seen" number at the desk), test/shop/askReplyAlerts.test.ts (the red count), part uatgt |
| noticeAlertsRun.ts onPushArrived | the 15-minute check, a gym that the member left | still works: one message pops up once | test/shop/noticeAlertsRun.test.ts (the 15-minute check, a gym that the member left) |
| AlertRing.kt, ForgeRestModule.kt | "Rest is over" on the phone, "Rest is over" on the watch | still works: "Rest is over" rings once | AlertRingTest.kt and part b ("Rest is over" on the phone), test/tracker/restCard.test.ts ("Rest is over" on the watch), the 3 ios-rest-alert flows |
| workoutSounds.ts, restTimerStore.ts | the rest bell, the plank bell, the sound choice in Settings | still works: the rest bell and the sound choice | test/tracker/restTimerExpiry.test.ts (the rest bell), new cases in test/tracker/r1136Alerts.test.ts (the plank bell, the sound choice in Settings) |
| UndoBar.tsx, undoClock.ts | a deleted routine, import, a deleted measurement, a deleted photo, copied sets | still works: every other Undo bar | test/components/ui/sharedPieces.test.ts and test/lib/undoBarHidesBubble.test.ts (a deleted routine, import, a deleted measurement, a deleted photo, copied sets: all draw the one bar) |
| settingsLines.ts, settings/index.tsx | the other rows of Settings | still works: the other lines of Settings | test/lib/releaseA.test.ts (the other rows of Settings) |
| RestTimerBar.tsx | the ask for "Alarms & reminders", the iPhone's line | still works: the ask for alerts on time | test/tracker/phase2RestTimer.test.ts (the ask for "Alarms & reminders"), the 3 ios-rest-alert flows (the iPhone's line) |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member in no gym | the record sound, the Undo bar and the Settings line repaired; no gym rows | as now |
| Member in a gym, app closed | the pop-up; the tap opens the new plan | read it |
| Member in a gym, app in the background | the same; without a tap, the Workout tab asks the gym when the app comes back | read it |
| Member in a gym, app open on the Workout tab | the pop-up, and the plan changes under it | go on |
| Member in an open workout | the quiet pop-up, as now; no plan changes the open workout | go on |
| Member off-line, then on-line | the kept copy; the next look on-line shows the new one | nothing to do |
| Phone blocks all notifications | the present line, and "Reminders on, but your phone blocks them" in Settings | tap, turn on |
| Phone blocks one kind (Android) | a line that names this kind | tap, turn on |
| OPPO, OnePlus | a gym message rings; a line says that reminders make no sound | tap, turn the sound on |
| iPhone | items 1 to 6 after iphone-gym-alerts is live; items 3, 5 and 11 from the first day | as now |
| Trainer, owner, desk, HQ | nothing new | as now |
| Watch (Wear OS, Apple Watch) | nothing new | as now |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| The trainer changes a workout plan | the member | Workout tab | the present pop-up | new plan 5 seconds after the tap |
| The trainer saves measurements or a diet plan | the member | Body page, Diet plan page | the present pop-up | 5 seconds after the tap |
| The gym or a trainer replies | the member | red count on the Gym tab | the present pop-up | at once with the app open (Android) |
| The member reads a message | the gym | "seen" in the admin app | as now | as now |
| The member deletes a plan or keeps a change | the trainer | nothing (needs a server change, "Needs the owner's yes" 3) | not told | not in this plan |

## Truth and refresh
- Workout plans, measurements, diet plans: the gym's server is the truth. The phone keeps a copy. It reads again: at a tap (at once), at an arrival (Android, at once), when the page opens or the app comes to the front (at most each 10 minutes), and with a pull where a page has one.
- Read marks: the gym's server; the phone clears its own list only.
- What the phone allows: read from the phone each time, never kept.

## Android and iPhone
Android only, because an iPhone has no such thing: D8 (kinds of alerts), D9, D12 (an iPhone obeys its silent switch), the arrival half of D2. Every other part is the same code on both.
