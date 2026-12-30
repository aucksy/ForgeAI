# Design: phone-small-faults-2

Paths are under apps/mobile. Read at e528e43f4 (0.88.0 and R-1277).

## 1. The causes, in the code
1. `src/shop/gymReport.ts` reportAskLine is a fixed sentence. `src/shop/gymReportMake.ts` sends the columns of `hevyColumns` (`src/tracker/services/historyExport.ts`).
2. `src/backup/backupSettings.ts` apply puts `remindersOn` back and sets the reminders, also when the phone blocks pop-ups. Nobody looks at that. The restore of a file, in Settings and on the first pages, and the Google Drive restore, in Settings and on the first pages, all go through this apply.
3. `src/tracker/components/MuscleTipNote.tsx`: `lastNotNow` changes the spoken name, not the text.
4. `src/shop/leaveFlow.ts:24`, `src/tracker/components/TrackerTabBar.tsx:215`: confirmLabel 'OK'.

## 2. The change
1. **Report.** reportAskLine becomes `reportAskLines(gymName, fromDay, today): [string, string]`, drawn as two paragraphs by GymReportPanel.tsx, each under 200 letters:
   - "<Gym> wants a copy of your workouts from <day>, the day you joined. The gym's owner and staff can open and download it for 30 days. Older workouts stay on your phone." (who and how long: R-1302)
   - "It has each workout's name, start, end, exercises, supersets and all your notes. For each set it has the kind, weight, reps, distance, time, effort, and the machine's speed, incline and level."
2. **Restore.** New `src/backup/remindersAfterRestore.ts`:
   - `noteRestoredReminders(blob)`: called at the end of apply when `fromBackup`. It remembers, in memory, that the file's own `forgeai-phone-prefs` had `remindersOn: true`.
   - `askAboutRestoredReminders()`: takes that note once. No note, or `usePhonePrefs` has `remindersOn` false now, or the onboarding status is not `ready` -> nothing. `remindersBlockedBy()` null -> nothing. 'all' -> `ensureAlertPermission()`, then read again; null now -> `refreshReminders({ force: true })` and nothing more. Still blocked -> one `askConfirm`: title "Your workout reminders are silent", confirm "Open settings" (the same openings as the reminder row of PhoneCard.tsx: `openFixFor('off')` for 'all'; for 'kind' `openChannelSettings('workout-reminders')`, and `openFixFor('off')` when that page does not open), cancel "Not now". Body for 'all': "They were on in your backup, but this phone blocks pop-ups from MettleUp. Allow them to get your reminders." Body for 'kind': "They were on in your backup, but “Workout reminders” is off in this phone’s settings. Turn it on to get your reminders." If another question of the app stands on the screen, it waits for that answer. It never throws.
   - Four callers, each after the app shows the restored data: BackupFilePanels.tsx after `onRestored` (file, both places), BackupCard.tsx after its done line, WelcomeGoogle.tsx after `boot()`.
   - The phone's question comes one time in one run of the app (`ensureAlertPermission`). If it came before in this run, only the notice comes.
3. **Tip.** `tipNotNowLabels(last): { text, spoken }` in `src/tracker/engine/muscleBalance.ts`: first time "Not now" and "Not now. Ask again in 4 weeks"; second time "Don't show again" for both.
4. **Buttons.** "Close" in both notices.

## 3. The report's columns and their words
| Column (metric or imperial) | Word in the question |
|---|---|
| title | name |
| start_time, end_time | start, end |
| description, exercise_notes | all your notes |
| exercise_title, superset_id | exercises, supersets |
| set_index, set_type | each set, its kind |
| weight_kg, weight_lbs | weight |
| reps | reps |
| distance_km, distance_miles | distance |
| duration_seconds | time |
| rpe | effort |
| speed_kmh, speed_mph | speed |
| incline_percent | incline |
| level | level |

## Who sees what
| Who | Before | After |
|---|---|---|
| Member of a gym that asks for a report | part of what is sent | all of it |
| Member who said yes before, and the sending failed | the old question and "Try again" | the new question and "Try again" |
| Member with no gym | nothing of the report | the same |
| Restores a file or a Drive backup with reminders on, pop-ups blocked | silence | the phone's question, or one notice |
| Restores with reminders off, or pop-ups allowed | the result | the same |
| Uses "Add to what's here" | the result | the same: Add brings no settings |
| Restores on the first pages, the backup has no profile | the name page | the same, no question |
| iPhone | no reminders | the same |

## Other side
| Who | What they see | How they are told |
|---|---|---|
| Gym owner and desk | the same file as today | nothing changes |
| Trainer | nothing | nothing changes |
| HQ | nothing | nothing changes |

## Impact map
| Touched | Connected journeys | Still works |
|---|---|---|
| gymReport.ts, GymReportPanel.tsx | gym asks for a report, member answers | still works: gym asks for a report, member answers (yes, no, too big, gone) |
| backupSettings.ts, remindersAfterRestore.ts, BackupFilePanels.tsx, BackupCard.tsx, WelcomeGoogle.tsx | restore a backup, undo a restore, start on a new phone | still works: restore a backup, undo a restore, start on a new phone; the Health Connect sentence stays |
| muscleBalance.ts, MuscleTipNote.tsx | suggestion on the Workout tab | still works: suggestion on the Workout tab: Add, Swap, first Not now |
| leaveFlow.ts, TrackerTabBar.tsx | leave a gym, remove the demo | still works: leave a gym, remove the demo |

## Test cases
| Test | File | Red before |
|---|---|---|
| T1 each column of hevyColumns, both units, has its word of part 3 in the question; each paragraph under 200 letters | test/shop/gymReport.test.ts | yes |
| T2 blocked and refused, for 'all' and 'kind'; blocked and allowed; not blocked; reminders off in the file; no profile yet; taken only once; a reading that fails | test/backup/remindersAfterRestore.test.ts | yes (the first two) |
| T2b the four callers call it, after the app shows the data (read in the code) | test/backup/remindersAfterRestore.test.ts | yes |
| T3 the label of the second "Not now" | test/tracker/muscleTipLabel.test.ts | yes |
| T4 no button reads 'OK' in src | test/lib/noOkButton.test.ts | yes |
