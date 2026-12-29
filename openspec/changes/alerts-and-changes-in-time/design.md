# Design

All paths are under apps/mobile/ unless the path starts with openspec/ or docs/. The builder makes no decision. Read the named lines before each edit; line numbers are of commit b065ac3e3.

## Part 1. The app shows the change

### D1. One mark: "the gym said that this changed" (new file src/shop/gymFresh.ts)
No native imports; only zustand, and `noteKindFromTap` and `gymIdFromTap` from ./pushPlan.

```ts
export type FreshKind = 'workout_plan' | 'diet_plan' | 'measurement';
const KINDS: readonly string[] = ['workout_plan', 'diet_plan', 'measurement'];
/** How often the gym said so in this app run. A screen that is open reads again when its number goes up. */
export const useGymFresh = create<Record<FreshKind, number>>(() => ({ workout_plan: 0, diet_plan: 0, measurement: 0 }));
/** The number that the newest good answer covered. */
const covered: Record<FreshKind, number> = { workout_plan: 0, diet_plan: 0, measurement: 0 };
/** The newest TAP on a workout_plan pop-up: its number, and the gym that it named ('' = it named none). */
let planTap: { n: number; gymId: string } | null = null;
```
- `gymSaidChanged(data: unknown, tapped: boolean): void`: kind = noteKindFromTap(data); not one of KINDS: do nothing. Else the kind's number + 1; when `tapped` and the kind is workout_plan: planTap = { n: the new number, gymId: gymIdFromTap(data) }.
- `freshNumber(kind): number` = the number now. `freshWanted(kind): boolean` = number > covered[kind].
- `freshCovered(kind, n): void`: covered[kind] = max(covered[kind], n); for workout_plan, when planTap is there and n >= planTap.n: planTap = null.
- `planTapGym(): string | null` = the gym of the tap that waits ('' = it named none); null = no tap waits.
- New PURE `gymIdFromTap(raw: unknown): string` at the end of src/shop/pushPlan.ts: the same walk as `noteKindFromTap`; the `gymId` text of the record that holds `push`; '' when it has none. The gym's server puts gymId in each pop-up (deploy/hq/push.js:127).
- `resetGymFreshForTests()`.

Memory only: after the app was closed, each page asks the gym anyway.

### D2. Where the mark is set
- A tap: `src/tracker/components/WorkoutPresenceHost.tsx`, first line of `openWorkout(route, data)`: `gymSaidChanged(data, true);`. It covers Android and iPhone, warm and cold. The gym of the tap is not compared here, because on a cold start the app has not read its gym link yet; D3 compares it with the gym of the answer.
- An arrival (Android): `src/shop/noticeAlertsRun.ts` `onPushArrived(raw)`, first line inside `try`: `gymSaidChanged(raw, false);`. The push task runs for each push while the app lives.
- A workout reminder also has the route '/workout', but its data has no `push`, so it sets no mark.

### D3. The three reads obey the mark
- `src/tracker/services/gymPlansSync.ts` `syncGymPlans`: `const wanted = freshWanted('workout_plan')`. The 10-minute window counts only when `!opts.force && !wanted`. When `running` is set: `wanted` false: return `running` as today; `wanted` true: `return running.then((a) => syncGymPlans(link, opts).then((b) => a || b))`. At the start of a read: `const n = freshNumber('workout_plan'); const tap = planTapGym();`. When a good answer is in: `const tapped = tap !== null && (tap === '' || tap === gymId)`, with the gymId of the ANSWER, never of the link. So an old pop-up of another gym costs one read and brings nothing back, on a cold start too. After an answer that is not offline and not timeout (a good answer, "see the desk", missing, or a server error): `freshCovered('workout_plan', n)`. Offline or timeout: the mark stays, so the next look asks again.
- `src/tracker/services/gymBodySync.ts` `due()`: a new last parameter `wanted: boolean`; the window counts only when `!force && !wanted`. `syncGymMeasures` uses 'measurement', `syncGymDiets` uses 'diet_plan'; both take `n` at the start and call `freshCovered` with the same rule.
- An older answer never overwrites a newer one (gymBodySync.ts, measurements and diet plans): `const newest = new Map<string, number>()`; `due()` raises the number of its slot by 1 when it lets a read start, and the read keeps that number. After the answer, when the slot's number is higher: save nothing, do not call `freshCovered`, and return false (measurements) or `{ kind: 'kept' }` (diet plans). `syncGymPlans` needs no such rule: `running` holds its reads apart.

### D4. The open page reads again
- `src/tracker/components/WorkoutRoutines.tsx:421-437`: `const planNews = useGymFresh((s) => s.workout_plan);` and `[gymLink, planNews]` as the list of the focus effect. In the same effect: `AppState.addEventListener('change', (st) => { if (st === 'active') ask(); })`, where `ask` is the present call; remove the listener in the clean-up. The 10-minute window still holds there.
- `src/app/measures/index.tsx:165`: the same with 'measurement': the number joins the list of the effect that calls `syncGymMeasures`.
- `src/shop/DietPlanScreen.tsx` `refresh`: the number of 'diet_plan' joins the list of the focus effect. `refresh` keeps `const n = freshNumber('diet_plan')` at its start; at its end, when `freshNumber('diet_plan') !== n`, it runs `refresh(false)` once more. (Not `freshWanted`: offline that would never end.)

### D5. A deleted plan comes back after the tap (src/tracker/lib/gymPlanSteps.ts, gymPlansSync.ts)
The rule: a tap brings back at most ONE deleted plan, and never one that did not change. The pop-up does not say which plan it means (its data has the kind, the page, the note and the gym), so the app takes the plan that the gym changed most recently.
- New PURE `planPrint(plan: GymPlan): string`: FNV-1a, 32 bit, over `JSON.stringify(plan.file.routines)`, as 8 hex letters, then '-' and the length of that text. Not `plan.version` for "did it change?": the gym's row version also goes up when the trainer only gives the plan to one more member.
- The known list (GYM_PLANS_KNOWN_KEY) stays a list of strings. Beside `<gym>:<plan>` it now also holds one `<gym>:<plan>#<print>`. New PURE `withPrint(known: Set<string>, key: string, print: string): Set<string>` takes older prints of the key away and adds this one; `printOf(known, key): string | null`.
- `gymSyncSteps(gymId, plans, folders, known, tapped = false)`: `newest` = the plan with the highest `version` in the whole answer (`version` is one counter for the whole gym). For a known plan with no folder, in place of line 44: `const was = printOf(known, key); if (!tapped || plan !== newest || was === null || was === planPrint(plan)) continue;`. Each part has its reason:
  - `plan !== newest`: plan A was deleted and changed long ago, and the member taps the pop-up of plan B or of a new plan: A stays away.
  - `was === planPrint(plan)`: the plan has the routines that the member deleted.
  - `was === null`: a plan that was deleted before this app version. The phone cannot know whether it changed, so it stays away.
- `syncGymPlans` writes the prints after its saves, for each plan of the answer whose key is known: (1) saved in this read: its print; (2) a folder on the phone with the same version, and no print yet: its print; (3) no folder and no print (deleted before this app version): its print, so that its NEXT change can come back; (4) no folder, with a print: nothing, because that print is the plan as the member deleted it. It writes the list when it changed (compare the sorted lists, not the size).
- It comes back as a new folder, not followed, as a new gym plan does. "gym-wod" is not touched.
- Known limit: plan A changed, then plan B of the same member changed, and the member taps the older pop-up of A: only B is the newest, so A stays away until its next change. Both choices have a price; this one never brings back a plan that nobody asked for.

### D6. "Your own changes in Push 1 are kept." 
- `src/tracker/db/folderRepo.ts`: `FromGym` gets `keptIn?: string[]`. Its reader (line 132-134) keeps up to 20 strings that are not empty; none: no field.
- `src/tracker/services/routineMerge.ts` `saveImportedFolder`: a new option `noteKept?: boolean`. Inside the same transaction, after the block `if (!opts.addOnly) { ... }` (line 379): when `opts.noteKept`, `before` is set and the settings of the row (read there, with `parseFolderSettings`) have a `fromGym`: write `fromGym` with `keptIn` = the ids of the first 20 routines with kept changes (ids since the review of part 1, so a rename or a delete later is right in the line), or without `keptIn` when `keptEdits` is empty, and leave every other setting as the row has it. So a new version that keeps nothing takes the line away.
- `gymPlansSync.ts:125`: the settings go in as `{ fromGym }` and no longer as `{ ...(before?.settings ?? {}), fromGym }`, and the options get `noteKept: true`. The function reads the folder's settings itself, inside its transaction (line 304), so the old copy only wrote over a choice that the member made during the read (Follow, an easy week). Never `setFolderSettings` for the kept names. `gymWodSync.ts:99` has the same old copy; it stays, because that folder is not followed and its save runs only when the member opens the workout of the day.
- `src/shop/gymPlans.ts`: new PURE `keptLine(names: readonly string[]): string`: 1 name: `Your own changes in ${a} are kept.`; 2: `Your own changes in ${a} and ${b} are kept.`; 3 or more: `Your own changes in ${n} routines are kept.`
- `WorkoutRoutines.tsx:747`: under the `fromGymLine` text, a second Text with the same style and colour, only when `keptIn` is there and the plan is not "gone". `flexBasis: '100%'` puts it on its own line.
- `src/tracker/lib/workoutTab.ts:72` `folderA11y(f, open, tag, kept: string | null = null)`: `kept` is the last part of the text, so a screen reader says "QA Plan folder, 1 routine, open, Your own changes in Push 1 are kept." WorkoutRoutines.tsx:733 passes the same `keptLine` that it draws, or null. The button has its own label, so without this a screen reader and an iPhone flow never meet the line. The three-argument calls give the same text as today.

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
export type AlertKindState = 'ok' | 'all-off' | 'kind-off' | 'silent' | 'app-rings' | null; // null: not known, or an iPhone
/** PURE. */
export function alertKindFrom(granted: boolean | null, ch: { importance: number; hasSound: boolean; vibrates: boolean } | null, imp: { NONE: number; DEFAULT: number }, appRings: boolean, takesSound: boolean): AlertKindState
```
- In this order: granted false: 'all-off'. granted null: null. `ch` null: 'ok' (the kind is made with the first alert). importance NONE: 'kind-off'. importance under DEFAULT: 'silent'. A sound: 'ok'. No sound, `appRings` and `takesSound`: 'app-rings'. No sound and `appRings`: 'ok'. No sound, with buzz: 'ok'. Else 'silent'.
- `readAlertKind(channelId, appRings)`: Android only; `getNotificationChannelAsync`; never throws. On iPhone null: an iPhone has one switch for the whole app, and the present lines cover it.
- `appRings` is true only for 'gym-messages' (D9). `takesSound` = new `phoneTakesSound(): boolean` in `src/tracker/services/restCard.ts`: the native `Function("phoneTakesSound")` in ForgeRestModule.kt, `AlertRing.takesSound(Build.MANUFACTURER)` (D9); false without the native part.
- New native `openChannelSettings(id)`: `RestCard.kt` `fun openChannelSettings(ctx: Context, id: String): Boolean`, the same intent as `openAlertChannelSettings` with this id and no `ensureChannels`; it falls back to `openNotificationSettings(ctx)`. `ForgeRestModule.kt`: `Function("openChannelSettings") { id: String -> ... }`. `src/tracker/services/restCard.ts`: `openChannelSettings(id: string): boolean`, false without the native part. The caller then uses `Linking.openSettings()`.
- New component `src/components/settings/AlertKindRow.tsx`, props `{ kind: 'gym-messages' | 'gym-reminders' | 'workout-reminders'; on: boolean }`. It reads the state when it opens and when the app comes to the front. It draws a `LinkRow` (the row that GymSettings.tsx uses today) only when `on` and the state is 'kind-off' or 'silent'. A tap opens the setting of this kind. When `on` and the state is 'app-rings' it draws one text and no row (caption size, `color.inkMuted`, testID `alert-kind-app-rings`): `MettleUp can play the sound for these messages itself, even if you choose "None" in your phone's settings. To stop the sound and the pop-ups, turn off "Messages from my gym".` The name of the switch comes from `NOTICE_SWITCH_TITLE` (noticeAlertWords.ts).

| kind | 'kind-off' title | 'silent' title |
|---|---|---|
| gym-messages | Messages from your gym are off in your phone's settings | Messages from your gym make no sound on this phone |
| gym-reminders | Reminders from your gym are off in your phone's settings | Reminders from your gym make no sound on this phone |
| workout-reminders | Workout reminders are off in your phone's settings | Workout reminders make no sound on this phone |

Under line: 'kind-off': "Tap to turn them on." 'silent': "Tap to turn the sound on."
- Placed in `GymSettings.tsx` under the "blocked" row of each of the two switches (lines 151 and 197), and in `src/tracker/phone/PhoneCard.tsx` directly under the "Workout reminders" ToggleRow (line 491) with `on={on}`.
- `src/tracker/phone/PhoneCard.tsx` needs "all off" and "only this kind off" apart. New in `src/tracker/phone/reminders.ts`: `remindersBlockedBy(): Promise<'all' | 'kind' | null>`: null when `remindersBlocked()` is not true; 'all' when `nativeNotificationsEnabled()` is false or `notificationsGranted()` is false; else 'kind'. `remindersBlocked()` stays as it is (D10 uses it). In RemindersRow the state `blocked` becomes `blockedBy: 'all' | 'kind' | null`, with `const blocked = blockedBy !== null`; the 4 places that set it (lines 438, 443, 453, 458) use `remindersBlockedBy()` and null.

| `blockedBy` | Caption under "Workout reminders" | Button "Turn on notifications" | New row |
|---|---|---|---|
| 'all' | as today: "Notifications are off for MettleUp, so no reminder can arrive." | as today | none |
| 'kind' | "This switch is on, but your phone blocks workout reminders, so you will not get any." | none | "Workout reminders are off in your phone's settings", "Tap to turn them on." |
| null | as today | none | only when the state is 'silent' |

`reminderCaption` gets one more field `kindOnly?: boolean`: with `blocked` and `kindOnly` it gives the caption of 'kind'. "Try again" (line 504) keeps its rule `!blocked`.

### D9. A gym message rings on a phone that takes the sound (OPPO, OnePlus, realme)
- `AlertRing.kt`: new PURE `fun takesSound(maker: String?): Boolean` = the maker, trimmed and in lower case, is "oppo", "oneplus" or "realme". New PURE `fun askedFor(channelId: String, maker: String?): Int` = IMPORTANCE_HIGH when the id is "gym-messages" and `takesSound(maker)`; else IMPORTANCE_DEFAULT. `ForgeRestModule.kt` `ringIfMuted`: `AlertRing.ringIfMuted(c, channelId, askedImportance = AlertRing.askedFor(channelId, Build.MANUFACTURER))`, with the import of android.os.Build. The kind is made at HIGH in noticeAlertsRun.ts (ensureNoticeChannel).
- On every other phone nothing changes: asked stays DEFAULT, so a member who picks "None" is obeyed, also with the banner off.
- On these three makers the phone lowers the kind, takes the sound and marks it as set by the member. That is the same reading as a member who picked "None", so the app cannot tell them apart, and it rings. The switch "Messages from my gym" in MettleUp stops the sound and the pop-ups; the text of D8 ('app-rings') says so.
- "Rest is over" is never cut off: both sounds that the app makes share one player, and a new one stops the old one (AlertRing.kt:171). `Facts` gets `sinceRestRingMs: Long = -1`; `REST_SOUND_MS = 2_000L` (the longest rest sound is 1.25 seconds); `plan()`, before "just-rang": `f.sinceRestRingMs in 0 until REST_SOUND_MS -> "rest-rings"`. In `ringIfMuted`, inside the same `synchronized` block: a call with `sound != null` is the rest's own ring: it passes -1 and, when it rings, keeps the time in `lastRestRingAt`; a call with `sound == null` passes the time since then. The gym's pop-up still shows; only its sound is left out.

### D10. Settings tells the truth about reminders
`src/components/settings/settingsLines.ts` `notificationsLine(on, time, blocked = false)`: on and blocked: `Reminders on, but your phone blocks them`. `src/app/settings/index.tsx`: a state `remindersStopped`, read with `remindersBlocked()` on focus and when the app comes to the front; `true` only for the answer true. On iPhone the answer is null, so the line stays as it is.

### D11. The workout says it when only the rest alert is off
`src/tracker/components/RestTimerBar.tsx` `useAlertChecks`: `if (a.notifications === false)` becomes a check of `restAlertStatus(a)`: 'off' (all notifications off) keeps its words and opens the app's notification page; 'one-off' (new: notifications on, `channel` 'blocked') says "One rest alert is off in your phone's settings." and "Turn on" calls `openAlertChannelSettings()`, the page of the blocked alert. The row in Settings, Rest timer and sounds follows the same two states. "Once in each workout" stays. 'silenced' shows nothing in the workout: there the app rings for the rest itself.

### D12. No loud sound on a silent phone (Android)
Only the record sound and the end of a plank change. `src/tracker/services/restCard.ts`: new `phoneMayRing(): boolean` = `phoneRingerMode()` (line 664) is null or 'normal'; null is an iPhone or a build with no native part. `src/tracker/services/tickFollowUp.ts:58`: `if (phoneMayRing()) playWorkoutSound('record');`. `src/tracker/components/HoldTimerSheet.tsx:143`: `if (phoneMayRing()) playWorkoutSound('rest');`; the buzz before it stays.
`ringerAllowsSound()` and the rest of restTimerStore.ts stay as they are, and workoutSounds.ts does not change. Never use `ringerAllowsSound()` or `ringerMode()` for these two sounds: `ringerMode()` answers "silent" when a rest was handed to the phone's own alert (restCard.ts:678-682), and that stays so after the rest ended, so from the second set on a record would make no sound on a ringing phone.
Also new in restCard.ts: `setRestNativeForTest(n: unknown)`, tests only, as `setGymRingNativeForTest` in gymAlertRing.ts.

### D13. Undo stays long enough
- `src/app/session/active.tsx`: the effect at 566-570 goes. The hand-made bar at 1119-1142 becomes `<View style={{ marginBottom: space.sm }}><UndoBarSpot key={lastDeleted.set.key} message="Set removed" onAction={undoDelete} onDismiss={dismissUndo} /></View>`.
- `src/components/ui/undoClock.ts`: `UNDO_READER_MS = 20000`; PURE `undoStayMs(askedMs: number | undefined, phoneMs: number, readerOn: boolean): number` = the largest of UNDO_MIN_MS, askedMs, phoneMs, and UNDO_READER_MS when readerOn; `undoClock.stretch(s, extraMs)` adds to `remainingMs`.
- `src/components/ui/UndoBar.tsx`: once, when it opens: `AccessibilityInfo.isScreenReaderEnabled()` and `AccessibilityInfo.getRecommendedTimeoutMillis(UNDO_MIN_MS)` (a failed read counts as false and 6000); when `undoStayMs` is longer than the clock's start, stretch it by the difference. On iPhone: `AccessibilityInfo.announceForAccessibility(message)` (its live region works on Android only). Android keeps the live region and says it once.

### D14. A page for the phone tests (QA builds only)
New `src/app/qa-gym-note.tsx`, in the form of `src/app/qa-watch.tsx`. It works only with a new stand-in name `gymNote`, in the list `extra.qaStandIns` of app.json. .github/workflows/qa-device.yml (line 284) and the test build step of .github/workflows/ios.yml write that list. Another build only goes back. Address: `mettleup://qa-gym-note?step=<n>`.
- step=1: the gym's answer becomes plan "QA Plan" version 1 (one routine "Push 1": Bench Press, 3 sets of 8), through `setGymPlansAnswerForQa(answer)`, new in gymPlansSync.ts, which works only in a QA build. The page also calls `gymSaidChanged(data, false)`, so the next look at the Workout tab reads the gym also inside the 10 minutes. The gymId of each answer and of each pop-up is the gymId of the member's gym link.
- step=2: the answer becomes version 2 (4 sets of 8, and a second exercise, Squat), and the phone gets the pop-up "Your gym changed your workout plan: QA Plan. Tap to see it on the Workout tab." with the data `{ kind: 'gym-message', route: '/workout', push: 'workout_plan', gymId }`, through `postPushInFront`. On an iPhone no pop-up is posted: the page calls `gymSaidChanged(data, true)` and opens the Workout tab, which is what a tap does.
- step=4: the answer becomes two plans: "QA Plan" version 4 with other routines (Push 1: Bench Press, Squat, Barbell Row), and a new plan "QA Extra" version 3 (one routine "Legs 1": Squat). The pop-up of step=2 comes again, and the page calls `gymSaidChanged(data, false)`, an arrival with no tap. "QA Extra" on the Workout tab is the proof that this read is done; only then "QA Plan is not there" means something.
- step=3: a trainer's reply pop-up `trainer-reply-qa` and a gym news pop-up `gym-notice-qa` are put in the phone's list, and Messages holds one unread message with the id `qa`.

### D15. The steps of the Android phone flows
Flow 1, part 1 (part u1136a, uat-r1136-gym-change.yaml). A folder is read by its label: `^QA Plan folder, .*`. Never open step=1 or step=2 again after the delete: the member deleted version 2, so the app rightly keeps version 2 away.

1. Open qa-gym-note?step=1; Workout tab: wait for "QA Plan". Open the routine "Push 1", add a set, save.
2. Open step=2; open the phone's list and tap the pop-up; read "Squat" (picture 01) and `.*Your own changes in Push 1 are kept\..*` (picture 02).
3. Delete the folder "QA Plan" ("More for QA Plan") and wait until its Undo bar is gone.
4. Open step=4 and do not tap the pop-up. Workout tab: wait and scroll until `^QA Extra folder, .*` is in the middle of the screen: now the read is done. Then `assertNotVisible: "^QA Plan folder, .*"` (picture 03). This step goes red when a deleted plan comes back with no tap; step 5 proves that this same label is found when the plan is there.
5. Tap the pop-up of step=4: `^QA Plan folder, .*` is visible beside "QA Extra" (picture 04). This step goes red when the tap brings nothing back.
6. Open step=3, open Messages from the bell, open the phone's list: the news pop-up is gone and the reply pop-up is there (picture 05); open "Message your gym": the reply pop-up is gone (picture 06).

Flow 2, part 2 (part u1136b). A flow runs no adb command; run-device-qa.sh does that between the 4 flows. The part is red when one flow is red.

1. Flow `uat-r1136-alerts-a.yaml`: open qa-gym-note?step=2 (it makes the kind gym-messages; a kind is there only after its first alert). Settings, Reminders: "Messages from my gym" is on; switch "Workout reminders" on when it is off; back in Settings the row says `^Reminders on, \d.*`.
2. Shell: `adb shell am start -a android.settings.CHANNEL_NOTIFICATION_SETTINGS --es android.provider.extra.APP_PACKAGE "$PKG" --es android.provider.extra.CHANNEL_ID gym-messages`.
3. Flow `uat-r1136-alerts-b.yaml`: on the phone's page switch the kind off; open the app; Settings, Reminders: read "Messages from your gym are off in your phone's settings" (picture 01); tap it: the phone's page of this kind opens; switch it on, come back: the line is gone (picture 02).
4. Shell: `adb shell pm revoke "$PKG" android.permission.POST_NOTIFICATIONS` (Android stops the app), as part un does (run-device-qa.sh:1863).
5. Flow `uat-r1136-alerts-c.yaml`: open the app; Settings says "Reminders on, but your phone blocks them" (picture 03).
6. Shell, also when a flow was red: clear the permission flags and `pm grant` it again, as part un does (lines 1872-1873).
7. Flow `uat-r1136-alerts-d.yaml`: a workout; remove a set, wait 5 seconds, tap "Undo", the set is back (picture 04); remove it again, wait 8 seconds, the bar is gone.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| WorkoutPresenceHost.tsx (tap), pushPlan.ts (one new function) | rest alert, workout reminder, "you are verified" note, orders, the team's reply | still works: every other pop-up opens its own page | part b (rest alert), test/tracker/f445TapRoute.test.ts ("you are verified" note), new cases in test/tracker/r1136GymChange.test.ts (workout reminder, orders, the team's reply) |
| gymPlansSync.ts, gymPlanSteps.ts | leaving a gym, a withdrawn plan, the workout of the day, the trainer's videos | still works: a plan that is no longer sent keeps its folder | test/shop/gymPlans.test.ts (leaving a gym, a withdrawn plan, the trainer's videos), test/shop/gymWod.test.ts (the workout of the day) |
| routineMerge.ts (saveImportedFolder) | a Hevy link copied again, a routine file, the workout of the day | still works: the member's own folders do not change | test/db/auditC3RoutinesReal.test.ts and test/db/importsPacketCReal.test.ts (a Hevy link copied again, a routine file), test/shop/gymWod.test.ts (the workout of the day) |
| gymBodySync.ts | the Gym tab, the Body page off-line | still works: measurements and diet plans show off-line | test/lib/d46Outbox.test.ts (the Gym tab, the Body page off-line) |
| folderRepo.ts FromGym | the member's own folders, shared links, Hevy copy | still works: the member's own folders do not change | test/db/r1136GymPlansReal.test.ts, new (the member's own folders, shared links, Hevy copy) |
| WorkoutRoutines.tsx, workoutTab.ts (folderA11y) | new routine, follow a plan, start a routine | still works: a tab switch does not ask the gym each time | part ur (start a routine), test/tracker/auditC3Routines.test.ts (new routine, follow a plan) |
| InboxScreen.tsx, GymTalkScreen.tsx | the bell, the red count, the "seen" number at the desk | still works: the desk sees that the member read the message | test/shop/noticeAlertsRun.test.ts (the bell, the "seen" number at the desk), test/shop/askReplyAlerts.test.ts (the red count), part uatgt |
| noticeAlertsRun.ts onPushArrived | the 15-minute check, a gym that the member left | still works: one message pops up once | test/shop/noticeAlertsRun.test.ts (the 15-minute check, a gym that the member left) |
| AlertRing.kt, ForgeRestModule.kt | "Rest is over" on the phone, "Rest is over" on the watch | still works: "Rest is over" rings once | AlertRingTest.kt and part b ("Rest is over" on the phone), test/tracker/restCard.test.ts ("Rest is over" on the watch), the 3 ios-rest-alert flows |
| AlertRing.kt (one player for both sounds of the app) | a gym message during a rest with the screen off | still works: a gym message during a rest | AlertRingTest.kt (a gym message during a rest with the screen off) |
| PhoneCard.tsx, reminders.ts | all notifications off, the days and the time of the reminders | still works: all notifications off on the Reminders page | part i2 (all notifications off), test/tracker/phase6PhoneA.test.ts (the days and the time of the reminders) |
| restCard.ts, tickFollowUp.ts, HoldTimerSheet.tsx | the rest bell, the plank bell, the sound choice in Settings | still works: the rest bell and the sound choice | test/tracker/restTimerExpiry.test.ts, auditC5RestBell.test.ts and phase2RestTimer.test.ts, none of them changed (the rest bell), new cases in test/tracker/r1136Alerts.test.ts (the plank bell, the sound choice in Settings) |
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
| Phone blocks one kind (Android) | a line that names this kind; under "Workout reminders" also a caption that says why none comes | tap, turn on |
| OPPO, OnePlus, realme | a gym message rings, also with "None" picked in the phone's settings; a text under the switch "Messages from my gym" says that this switch stops the sound and the pop-ups; a line says that reminders make no sound | turn the switch off; tap the line, turn the sound on |
| Member who tapped an old pop-up of another gym | the Workout tab with the plans of the present gym; no deleted plan comes back | go on |
| Member on a new phone or after a restore | a gym plan deleted on the old phone shows again, as today | delete it once more |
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
