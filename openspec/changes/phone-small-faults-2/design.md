# Design: phone-small-faults-2

Paths are under apps/mobile. Read at e528e43f4 (0.88.0 and R-1277).

## 1. The causes, in the code
1. `src/shop/gymReport.ts` reportAskLine is a fixed sentence. `src/shop/gymReportMake.ts` sends the columns of `hevyColumns` (`src/tracker/services/historyExport.ts`).
2. `src/backup/backupSettings.ts` apply puts `remindersOn` back and calls `refreshReminders`, which stops when `notificationsGranted()` is false. `src/components/settings/BackupFilePanels.tsx` adds a sentence for Health Connect only.
3. `src/tracker/components/MuscleTipNote.tsx`: `lastNotNow` changes the spoken name, not the text.
4. `src/lib/helpHistoryStore.ts` markSeen saves "seen" and leaves the pop-ups `help-reply-local` (`src/lib/helpReplyAlert.ts`) and `help-reply-<id>` (deploy/hq/push.js:171).
5. `src/tracker/services/restAlertAccess.ts` statusText 'on-time'.
6. `src/shop/leaveFlow.ts:24`, `src/tracker/components/TrackerTabBar.tsx:215`: confirmLabel 'OK'.

## 2. The change
1. **Report.** The sentence: "<Gym> wants a copy of your workouts from <day>, the day you joined: the name, start and end time of each workout, your exercises, sets, weights, reps, distances and times, how hard each set was, and your notes. The gym owner and desk can see it. Older workouts stay on your phone." A new test reads `hevyColumns` and fails when a column has no word in the sentence (a table column -> word stands in the test).
2. **Restore.** New `src/backup/remindersAfterRestore.ts`: `remindersAfterRestore(ask)` gives '' or the sentence. Steps: reminders off -> ''. `notificationsGranted()` not false -> ''. Else `ensureAlertPermission()`, read again; allowed now -> `refreshReminders({ force: true })` and ''. Still blocked -> REMINDERS_BLOCKED: "Workout reminders were on in your backup, but this phone blocks pop-ups from MettleUp. To get them, allow notifications for MettleUp in your phone’s settings." BackupFilePanels calls it after the result stands on the page and adds the sentence to the same note, if the note is still that result. It never throws and never changes "Restored".
3. **Tip.** The visible text is "Don't show again" when `lastNotNow`; the spoken name starts with the same words.
4. **Pop-up.** `clearHelpReplyPopups()` in helpReplyAlert.ts takes away each shown pop-up whose id starts with `help-reply-`. markSeen calls it after the save, only when no reply is unread any more.
5. **Rest line.** "Your phone buzzes when rest is over. A MettleUp watch buzzes too."
6. **Buttons.** "Close" in both notices.

## Who sees what
| Who | Before | After |
|---|---|---|
| Member of a gym that asks for a report | part of what is sent | all of it |
| Member with no gym | nothing of the report | the same |
| Member who restores with reminders on, pop-ups blocked | silence | the phone's question, or one sentence |
| Member who restores with reminders off, or pop-ups allowed | "Restored ..." | the same |
| New member who restores on the first pages | "Restored ..." | the same question, when reminders were on |
| Member with no watch | "phone and watch buzz" | "phone buzzes ... A MettleUp watch buzzes too." |

## Other side
| Who | What they see | How they are told |
|---|---|---|
| Gym owner and desk | the same file as today | nothing changes |
| Trainer | nothing | nothing changes |
| HQ | "seen" of a reply, as today | nothing changes |

## Impact map
| Touched | Connected journeys | Still works |
|---|---|---|
| gymReport.ts | gym asks for a report, member answers | still works: gym asks for a report, member answers (yes, no, too big, gone) |
| BackupFilePanels.tsx, remindersAfterRestore.ts | restore a backup, undo a restore | still works: restore a backup, undo a restore; Health Connect's sentence stays |
| MuscleTipNote.tsx | suggestion on the Workout tab: Add, Swap, Not now | still works: suggestion on the Workout tab: Add, Swap, first Not now |
| helpReplyAlert.ts, helpHistoryStore.ts | read a team reply, red dot | still works: read a team reply, red dot; the pop-up of an unread reply stays |
| restAlertAccess.ts | Rest alerts row in Settings | still works: Rest alerts row in Settings, its other five states |
| leaveFlow.ts, TrackerTabBar.tsx | leave a gym, remove the demo | still works: leave a gym, remove the demo |

## Test cases
| Test | File | Red before |
|---|---|---|
| T1 report sentence names each column | test/shop/gymReport.test.ts | yes |
| T2 restore: blocked and refused; blocked and allowed; allowed; off; a question that fails | test/backup/remindersAfterRestore.test.ts | yes (the first two) |
| T3 second "Not now" | test/tracker/muscleTipLabel.test.ts | yes |
| T4 the reply's pop-ups go; one unread reply keeps them | test/lib/helpReplyPopups.test.ts | yes (the first) |
| T5 rest line; T6 no 'OK' button in src | test/tracker/r1136Alerts.test.ts, test/lib/noOkButton.test.ts | yes |
