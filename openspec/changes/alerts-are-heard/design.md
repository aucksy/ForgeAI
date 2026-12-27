# Design

Copied on 25 Dec 2026 from openspec/changes/alerts-and-changes-in-time, where this part was planned and read by a critic. The code has changed since then: read each file again before the build, and correct this page first.

<!-- from design.md -->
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
- New component `src/components/settings/AlertKindRow.tsx`, props `{ kind: 'gym-messages' | 'gym-reminders' | 'workout-reminders'; on: boolean }`. It reads the state when it opens and when the app comes to the front. It draws a `LinkRow` (the row that GymSettings.tsx uses today) only when `on` and the state is 'kind-off' or 'silent'. A tap opens the setting of this kind. When `on` and the state is 'app-rings' it draws one text and no row (caption size, `color.inkMuted`, testID `alert-kind-app-rings`): `MettleUp plays the sound for these messages, so choosing "None" in your phone's settings will not mute them. To stop the sound and the pop-ups, turn off "Messages from my gym".` The name of the switch comes from `NOTICE_SWITCH_TITLE` (noticeAlertWords.ts).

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
`src/tracker/components/RestTimerBar.tsx` `useAlertChecks`: `if (a.notifications === false)` becomes `if (restAlertStatus(a) === 'off')`. The words and "once in each workout" stay. 'silenced' shows nothing in the workout: there the app rings for the rest itself.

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
