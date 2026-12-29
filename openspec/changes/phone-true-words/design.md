# Design: phone-true-words

Paths are under apps/mobile. Read at 297c072c1.

## 1. The change
1. **Price.** `src/shop/planRequest.ts`: `renewPlanValue(p)` loses its second argument and always joins the length and `rupees(p.priceP)` when `priceP` is not null. `renewSheetWords(..., list: { noPlanYet, anyPrice } = both false)`: on the desk list with a price, help = `renewHelpFirst` for a first plan: "Pick a plan and pay at the desk. The desk may add a joining fee.", and `renewHelpPriced` for all others: "Pick a plan. The desk sets it up and tells you the total. You pay at the desk." With no price: `renewHelp` as today. `src/shop/PlanRequestPanel.tsx` passes the object at the call that draws the words (the other call reads only `paying`). The file head and the comment of `priceP` say the new rule.
2. **Download my data.** `src/backup/backupText.ts` savedText: `Your file is ready: ${name} (${size}): ${what}.${left} If you did not choose where to keep it, tap "Save the backup file" again.` The button text is the one of `BackupFilePanels.tsx`; a test reads it there.
3. **Drive.** `src/cloud/backupWords.ts`: full: "Your Google Drive is full. Free some space in Drive, then try again." (No member can meet it now: the app no longer writes to Drive. Unit test only.) Damaged: one constant `DAMAGED_BACKUP`, moved here from `src/backup/backupFormat.ts` (which hands it on), = "That backup file is damaged, so it can’t be restored. Nothing was changed. For help, write to contact@mettleup.fit." used by backupVersionWords, `src/cloud/snapshot.ts` (parseSnapshot, before anything is written) and the file restore. `src/store/backupStore.ts`: on the Drive page the app picks the file, so `driveBackupWords` (`src/backup/backupOpen.ts`) turns NOT_A_BACKUP ("Pick the file that starts with ...") into DAMAGED_BACKUP, and "Pick it again" into "MettleUp couldn’t open your backup. Nothing was changed. Try again."
4. **Units.** `src/onboarding/components/WelcomeScreen.tsx` STEP_TEXT 1: "You can change it in Settings."
5. **Sounds.** `src/tracker/components/WorkoutPrefsCard.tsx`: "A sound when rest is over, a chime for a new record".
6. **Reminders.** `src/tracker/phone/reminders.ts` channel description: "On the days and at the time you chose in Settings → Reminders".
7. **Routine folder.** `src/tracker/services/folderChoice.ts`: new pure `savedRoutineLine(folders, folderId)`: the followed folder: "It is in <name>, your plan — Up next will include it."; else "It is in <name>. Your plan has not changed.", where with no pick the name is the first label of `folderChoices(folders)`, the same label the member tapped. `src/tracker/lib/useWorkoutActions.ts` uses it. `src/tracker/services/saveFirstRoutine.ts` savedLine: "Next time, find it on the Workout tab." (this card has no folder list, and the folder can be either).
8. **A way to reach us.** `src/lib/feedback.ts` serverTrouble: "MettleUp has a problem right now. Your message is still here. Try again in a few minutes, or write to contact@mettleup.fit." `src/shop/gym.ts` unknownCodeWords gets `help`: "If you are sure the code is right, write to contact@mettleup.fit." (with no code: "If the poster does not work, write to contact@mettleup.fit."), drawn by `src/shop/GymNotFoundCard.tsx` as a muted line under the buttons. `src/components/ScreenErrorBoundary.tsx`: `SCREEN_CRASH_HELP` = "If this happens again, write to contact@mettleup.fit.", a muted line under the buttons. Both lines are `selectable`, so the address can be copied.
9. **Plus (asleep).** `src/plan/planWords.ts` restoreNone (Google): "This Google account has no MettleUp Plus. Paid with another one? Choose it in Google Play, then tap "I already paid" again." The Apple line says this already.
10. **Help.** `deploy/panel/helpArticles.js`, member article "See your membership, pause or renew your plan", step 3: "To renew, tap "Renew my plan" and pick a plan. The newest app shows its price. Then tap "Send to the desk". You pay there." (three other lines of that article are a little shorter, same meaning) Owner article about plans: the first sentence "Plans are what you sell, and for how much." goes, and step 4 also says "Members see the price of plans for sale in the newest app." The help goes live with the panel deploy after the app release, not before. The total stays under its limit. What's new for members: "When you renew your plan, you now see the price of each plan." News for owners, in the panel deploy after the app release: "Members now see the price of each plan when they ask to renew in the app."

## Who sees what
| Who | Before | After |
|---|---|---|
| Member with a plan, gym takes money at the desk | plans, no price | plans with the gym's price |
| Member with no plan yet, the same gym | plans, no price | price, and "The desk may add a joining fee." |
| A plan with no price or ₹0, or an old server that sends none | name and length | the same |
| Gym that takes money online | prices, "How you pay" | the same |
| No internet, or not on the gym's list | no renew button | the same |
| Saves the data file, or closes the window | "Saved" | "Your file is ready", and what to do if it was not kept |
| Restores a damaged Drive backup, in Settings or on the first pages | a button that is not there | the truth, and where to write |
| Follows a plan called "My routines", saves a workout as a routine | the wrong folder | the right folder |
| New member at setup | Profile | Settings |
| iPhone | the same shared screens | the same |

## Other side
| Who | What they see | How they are told |
|---|---|---|
| Gym owner and desk | the same request as today; the member has seen the list price | the help article and one line of news |
| Trainer | nothing | nothing changes |
| HQ | a few more mails to contact@mettleup.fit | the mail itself |

## Impact map
| Touched | Connected journeys | Still works |
|---|---|---|
| planRequest.ts, PlanRequestPanel.tsx | renew at the desk, renew online, become a member, pause | still works: renew online, pause, take back a request; still works: become a member (its new line is scenario "a first plan at the same gym", flow u1014) |
| backupText.ts | save a file, restore it | still works: save a file and restore it |
| backupWords.ts, snapshot.ts, backupFormat.ts, backupStore.ts | restore an old Drive backup in Settings and on the first pages | still works: the other Drive lines |
| folderChoice.ts, useWorkoutActions.ts, saveFirstRoutine.ts | save a workout as a routine (workout page, Profile feed, finish page) | still works: the picker, the routine limit, "Open routine" |
| feedback.ts, gym.ts, GymNotFoundCard.tsx, ScreenErrorBoundary.tsx | help message, join and check-in with a wrong code, a crash | still works: help message (sent, and refused), join and check-in with a wrong code (both buttons), a crash ("Try again") |

## Test cases
| Test | File | Red before |
|---|---|---|
| T1 desk list shows the price; no price stays empty; the first-plan line only with no plan yet and a price; the online list as before | test/shop/renewPay.test.ts | yes |
| T2 the saved words never say "Saved", and name the button that BackupFilePanels.tsx draws | test/backup/backupFormat.test.ts or a new test/words/namesThatExist.test.ts | yes |
| T3 no member line in src says "Back up now" except the card that has this button; full and damaged say the new words; snapshot.ts and backupFormat.ts use the constant; the Drive page never says "Pick the file" | test/cloud/backupWords.test.ts, test/words/namesThatExist.test.ts | yes |
| T4 setup, sounds and reminders name a place that exists: "Units" and "Reminders" are rows of settingsLines.ts | test/words/namesThatExist.test.ts | yes |
| T5 savedRoutineLine: no pick with a followed "My routines" says "Other routines"; no pick else; a picked folder; the plan | test/tracker/auditC3Routines.test.ts | yes |
| T6 the three help lines carry the address; the Google line of Plus gives a next step | test/plan/r899-words.test.ts, test/words/wordsMatchState.test.ts, test/lib/feedback.test.ts, test/onboarding/welcomeUat.test.ts, test/components/screenErrorBoundary.test.ts | yes |

Phone flows that read a changed word: `qa/uat-bk.yaml`, `qa/uat-rel-f438b-routine.yaml` (2 places). The price and the joining fee line: `qa/uat-r1014-declined.yaml` (part u1014) and `qa/ios-r1014-declined.yaml`, on the made-up plan of ₹1,500. "Renew my plan" of a member with a plan draws the same rows with the same function: unit test T1 and the same picture.
