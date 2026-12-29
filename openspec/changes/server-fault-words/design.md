# Design: server-fault-words

Paths are under apps/mobile. Read at 297c072c1.

## 1. The change
1. **Server fault.** `src/cloud/copyPlan.ts`: `SendFailure` gets `'server'`. `classifyCopyError`: after all rules of today, a known HTTP `status` of 100 or more returns `'server'`; no status (0 or missing) stays `'offline'`. The wait before the next try is the same as for `'offline'`.
   - `src/cloud/copyLocal.ts`: `waitingReason` gives `'server'` for it already. `wakeOfflineCopies` also wakes `'server'` (`WHERE last_error = ? OR last_error = ?`).
   - `src/cloud/copySync.ts`: `readOffline` becomes `readFailure: 'offline' | 'server' | null`; `mergePending` gives `'offline'`, `'server'` or `'soon'`.
   - `src/cloud/accountWords.ts`: `copyFailureWords('server')` = "MettleUp has a problem right now. Your workouts are safe on this phone. Try again in a few minutes." `bringBackFailureWords('server')` = "MettleUp has a problem right now, so your workouts are not back yet. Try again in a few minutes." `copyStatusLine`: `mergePending: 'server'` shows "MettleUp has a problem right now. It tries again by itself." (a member who has all workouts on the phone can see it too).
   - `src/cloud/copyApi.ts`: a sign-in that could not be renewed gives `'server'` when the error has a status of 100 or more, else `'offline'`.
   - Under-18 delete (`src/cloud/under18Run.ts`): not changed. A server fault now reads as `'failed'`: "We couldn't delete your saved copy yet. We will try again the next time you open the app." That is the true line.
2. **Report question.** `src/shop/gymReport.ts` `reportAskLine`: "{gym} wants a copy of your workouts from {day}, the day you joined: their names, dates and times, exercises, cardio, your notes, and each set with its type, weight, reps, time and effort. The gym's owner and staff can open and download it for 30 days. Older workouts stay on your phone." The comment above it too.
3. **Sharing switches.**
   - `src/components/settings/GymSettings.tsx`: the row "What my gym can see" shows for each member of a gym. The call `useBoardLive(link)` stays, for its question to the gym; its answer no longer decides about the row.
   - `src/app/settings/gym-sees.tsx`: the paragraph and the card with "Show my name on my gym's leaderboard" always show. `noAnswer` = the first question to the gym ended with no answer: `ensureBoardRead` (`src/shop/leaderboardSync.ts`) now returns what `readBoard` said, and `src/shop/useBoardLive.ts` gets `useBoardAnswer(link)`: `{ live, noAnswer }` (`noAnswer` = kind `'keep'`). A gym that answered "no leaderboard" (`'hidden'`) was reached, so it gets no such line. With `noAnswer && !live` one more line under the paragraph: `BOARD_WORDS.notLive` = "We could not reach your gym. The app keeps what you change here and sends it the next time you open the app."
   - "Let my gym mates see my workouts": its condition of today (`matesLive || sharing`), and it stays until the page closes when it was on at the opening.
   - "Share which machines I use" and its line: `machinesOn`, or no answer (`machinesOn` is `null` until an answer) with `noAnswer && !live`.
   - The trainer card: `trainer || trainersShared || trainerSharePending ||` it was on when the page opened. So the switch stays under the finger after a tap. With `trainer` null: only the switch, with the longer caption (`shareCaptionRecent`), no "Your trainer" and no button.
   - `src/lib/newDotsStore.ts` line 103, comment: "only for a member of a gym"; its rule stays.

## Who sees what
| Who | Before | After |
|---|---|---|
| Member, signed in, our server answers with an error | "waiting for the internet" | "not saved to your account yet ... tries again by itself" |
| The same, no internet | "waiting for the internet" | the same |
| New phone, bring back, server error | "Check your internet" | "MettleUp has a problem right now ..." |
| Member not signed in | the sign-in card | the same |
| Member asked for a report | part of what is sent | all of it, who sees it, how long |
| Member of a gym, no answer yet | no row; the page says "not switched on yet" | the row, the name switch, the trainer switch when they share, and why |
| Member of a gym, the leaderboard answered | the row and all switches | the same |
| In no gym | no row | the same |
| iPhone | the same shared screens | the same |

## Other side
| Who | What they see | How they are told |
|---|---|---|
| Gym owner and desk | the same report | nothing changes |
| HQ | nothing | nothing to tell |
| Trainer | a member who stops sharing leaves the list when the app reaches the gym, as today | nothing changes |

## Impact map
| Touched | Connected journeys | Still works |
|---|---|---|
| copyPlan.ts, copyApi.ts, copyLocal.ts, copySync.ts, accountWords.ts | save workouts to the account, bring back, delete the account, under-18 delete | still works: save workouts to the account with no internet, and at once when it is back; still works: bring back; still works: delete the account; still works: under-18 delete, it tries again at the next opening |
| gymReport.ts | the gym asks for a report | still works: the gym asks for a report: yes, no, too big, try again |
| GymSettings.tsx, gym-sees.tsx, boardWords.ts, useBoardLive.ts, leaderboardSync.ts, newDotsStore.ts | sharing with trainers, gym mates, machines, the leaderboard name | still works: sharing with trainers, and a stop with no signal goes later; still works: gym mates; still works: machines; still works: the leaderboard name |

## Test cases
| Test | File | Red before |
|---|---|---|
| T1b a sign-in that could not be renewed: status 503 = 'server', none = 'offline' | test/cloud/copyApi test file | yes |
| T1 status 500, 503, 429 and 400 with no known word = 'server'; status 0 or none = 'offline'; the known words keep their kind also with a status | test/cloud/copyPlan.test.ts | yes |
| T2 (the title of d46Outbox.test.ts:694 says also "a server fault") a put that failed with 'server' waits with reason 'server', is woken when the internet is back; a bring-back with 'server' gives mergePending 'server' | test/cloud/cloudCopy.test.ts | yes |
| T3 the words of 'server' never name the internet; the bring-back one never says "on this phone" | test/cloud/accountWords.test.ts | yes |
| T4 the report line names each column of the file: a table in the test gives a word for each header of hevyCsvEncoder, and a new column with no word fails; "owner and staff", "open and download", "30 days"; its own limit of 330 letters (the others keep 200) | test/shop/gymReport.test.ts | yes |
| T5 GymSettings.tsx draws the row with no condition on the leaderboard; with no answer the page draws the name switch, the machine switch, and the trainer switch when the member shares, also after a tap that switches it off, and not when they never shared; the new line is there only after the question ended with no answer; with an answer all as before | test/shop/boardWords.test.ts and a new test/shop/seesAlwaysThere.test.ts | yes |

No phone flow reads a changed word. These flows open the page of point 3: uat-rel-r1278-choices, uat-rel-r551-gym-sees, uat-rel-r872-strip, uat-rel-r910-sees-switches, ios-r783-cards, ios-r862-help.
