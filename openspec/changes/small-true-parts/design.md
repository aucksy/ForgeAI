# Design: small-true-parts

Paths are under apps/mobile. Read at 71c4a133c.

## 1. The change
1. **Shared text.** `src/tracker/services/plansService.ts` `sharedRoutinesOf(routines, choice: RepRangeChoice = 'goal')`: `repMin` and `repMax` come from `logType === 'time' ? the row : rangeForRow(row, pe.exercise, choice)` (`src/tracker/engine/repRanges.ts`), the same rule as `setsLine` in `src/app/routines/view/[id].tsx`. `src/tracker/services/routineShare.ts` `shareRoutinesAsText` passes the setting: `useTrackerPrefs.getState().repRange`, or 'goal' when `isRepRangeChoice` says no. `routineFileOf` does not pass it, so the file is byte for byte as today.
2. **"Open Profile".** `src/onboarding/components/StraightInNoteCard.tsx`: `router.push('/edit-profile')`. The words stay: that page has the title "Your profile".
3. **Widget.** `modules/forge-phone/android/src/main/java/com/forgeai/phone/Widgets.kt`, two states of the gym widget: no reading: line "It shows here as soon as we know" (true for a gym with few check-ins, whose Gym tab shows no card, and for an app that did not ask the gym yet); old reading: word "Not known now", line "The Gym tab in MettleUp shows how busy it is now". The time line "Last checked ..." stays. The new lines are shorter than the longest line of today (50 letters).
4. **Read aloud.** The app's own way, `useAnnounce` (`src/components/ui/useAnnounce.ts`), which speaks on Android and iPhone:
   - `src/components/settings/BackupCard.tsx`: the result lines `note`, `error` and `saveNote` (saving the workouts or the measurements to a file, bringing back an old Google Drive backup).
   - `src/onboarding/components/BootErrorScreen.tsx`: `saveNote`.
   - `src/onboarding/components/WelcomePhone.tsx`: `useAnnounce(error ? null : signInResultLine(step, restored))` (after a join that failed, only the reason is said) and `useAnnounce(step.kind === 'saving' ? null : backupLine)`. The live regions of the backup line and of "Opening <gym>…" go, so nothing is said two times.
   - `signInResultLine(step: { kind: string; matches?: readonly SignInMatch[]; gymName?: string }, restored: Restored | null): string | null` is new and pure, in `src/onboarding/phoneSignIn.ts`: 'found' = `foundLine` of the one gym, or `severalLine` for more; 'entering' = `SIGN_IN.opening(gymName)`; 'none' = the title of the not-found card; any other step = null.
   - `src/tracker/components/MonthGrid.tsx`: the number of each day gets `accessibilityLabel`: the day, then ", today", then ", trained".
5. **The note only when it is true.** `src/onboarding/phoneSignInApi.ts` `finishStraightIn`: "We set you up as New to lifting and Build muscle" is due only when the app was set up with these answers; a member whose saved profile came back gets no note, and an old mark of a try that failed goes. The first half came with 0.89.0 (R-1406).
6. **"No joining fee."** (Decision of the main manager, 30 Dec 2026, 04:32: only for a member who renews.) The panel charges the fee on a member's first gym plan of 7 days or more; a day pass or a PT pack does not count (`firstPlanDone`, apps/dashboard/src/crm/logic/selling.ts). The app knows the dates of the running plan and of the next one, and for an ended plan only its last day. New pure function `joiningFeeDone(m: { current: { startsOn: string; endsOn: string; ptSessions: number | null } | null; next: { startsOn: string; endsOn: string } | null }): boolean` in `src/shop/planRequest.ts`: true when the running plan has no PT sessions and covers 7 days or more. A next plan alone does not count, because it can be a PT pack and the answer does not say so. `src/shop/MembershipCard.tsx` gives it to `PlanRequestPanel` as `feeDone`, and `src/shop/PlanRequestPanel.tsx` shows `W.noJoiningFee` only then. A person with no plan yet reads "The desk may add a joining fee." (`W.feeMayCome`, the words of the desk list, R-1301), because the desk adds the fee when it approves a first plan, after the online payment. In every other state no line about the fee shows in the online list, because the app does not know it. A gym plan with a PT pack beside it comes from the server with the PT sessions, so it also has no line.

## Who sees what
| Who | Before | After |
|---|---|---|
| Member with "Match my goal" who shares a routine | the routine's own ranges | the same |
| Member with another "Rep range" | other ranges than on their page | the ranges of their page |
| The person who opens a routine file | their own setting decides | the same |
| Member in no gym, with the widget | "Join your gym in the app to see how busy it is" | the same |
| Member with a fresh reading on the widget | the word and "as of" | the same |
| Member with a running gym plan of 7 days or more, gym takes money online | "No joining fee." | the same |
| Person with no plan yet | "No joining fee." | "The desk may add a joining fee." |
| Member with only a day pass, a PT pack (also beside a gym plan), or an ended plan | "No joining fee." | no line about it |
| Member with a screen reader | silence after a result | the result, one time |
| iPhone | the same shared screens, no widget | the same |

## Other side
| Who | What they see | How they are told |
|---|---|---|
| The person who gets the shared text | the ranges that the sender sees in the app | the message itself |
| Gym owner, desk, trainer, HQ | nothing changes; the desk adds a fee as today | nothing to tell |

## Impact map
| Touched | Connected journeys | Still works |
|---|---|---|
| plansService.ts, routineShare.ts | share a routine as text, share a routine as a file, open a routine file | still works: share a routine as text with "Match my goal"; still works: share a routine as a file; still works: open a routine file |
| StraightInNoteCard.tsx, phoneSignInApi.ts | the note on the Workout tab | still works: the note on the Workout tab closes for good with both buttons |
| planRequest.ts, PlanRequestPanel.tsx, MembershipCard.tsx | renew a plan and pay online, choose a first plan | still works: renew a plan and pay online with the same prices, buttons and amounts; still works: choose a first plan |
| Widgets.kt | the gym widget | still works: the gym widget with a fresh reading, with no gym, and its tap to the scanner |
| BackupCard.tsx, BootErrorScreen.tsx, WelcomePhone.tsx, MonthGrid.tsx | Google Drive backup, the start-up error page, sign in with the phone number, the monthly report | still works: Google Drive backup shows the same lines; still works: the start-up error page; still works: sign in with the phone number; still works: the monthly report looks the same |

## Test cases
| Test | File | Red before |
|---|---|---|
| S1 on the real test database: with each choice, the shared text of a routine has the range that `rangeForRow` gives; a plank has only sets; the file is the same with each choice | test/tracker/sharedRanges.test.ts | yes |
| S2 the note drawn: "Open Profile" goes to /edit-profile and closes the note; "Got it" goes nowhere | test/onboarding/straightInNoteCard.test.ts | yes |
| S3 the widget's words: no line tells the member to open something that the tap does not open; "Check again" is gone; each line is at most 50 letters | test/tracker/r320Widgets.test.ts | yes |
| S2b a member whose saved profile came back gets no note; a new member gets it | test/cloud/unitsAndGymComeBack.test.ts | yes |
| S6 `joiningFeeDone` for each state: a running plan of 7 days or more; of 6 days; a day pass; a PT pack; a plan with PT sessions; no plan yet; an ended plan; only a next plan; and the panel shows the line only with it | test/shop/renewPay.test.ts | yes |
| S4 the calendar drawn: "5, trained", "6", "30, today", "30, today, trained" | test/tracker/monthGrid.test.ts | yes |
| S5 the backup card, the start-up error page and the phone sign-in give each result line to `useAnnounce`, and none of these lines also has a live region; on the drawn sign-in page the found gym is said | test/words/resultsSpoken.test.ts, test/onboarding/drawnJoinMore.test.ts | yes |

No phone flow reads a changed word.
