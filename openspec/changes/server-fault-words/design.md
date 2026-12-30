# Design: server-fault-words

Paths are under apps/mobile. Read at 297c072c1.

## 1. The change
1. **Server fault.** `src/cloud/copyPlan.ts`: `SendFailure` gets `'server'`. `classifyCopyError`: after all rules of today, a known HTTP `status` of 100 or more returns `'server'`; no status (0 or missing) stays `'offline'`. The wait before the next try is the same as for `'offline'`.
   - `src/cloud/copyLocal.ts`: `waitingReason` gives `'server'` for it already. `wakeOfflineCopies` also wakes `'server'` (`WHERE last_error = ? OR last_error = ?`).
   - `src/cloud/copySync.ts`: `readOffline` becomes `readFailure: 'offline' | 'server' | null`; `mergePending` gives `'offline'`, `'server'` or `'soon'`.
   - `src/cloud/accountWords.ts`: `copyFailureWords('server')` = "MettleUp has a problem right now. Your workouts are safe on this phone. Try again in a few minutes." `bringBackFailureWords('server')` = "MettleUp has a problem right now, so your workouts are not back yet. Try again in a few minutes." `copyStatusLine`: `mergePending: 'server'` shows "MettleUp has a problem right now. It tries again by itself." (a member who has all workouts on the phone can see it too).
   - `src/cloud/copyApi.ts`: a sign-in that could not be renewed gives `'server'` when the error has a status of 100 or more, else `'offline'`. The server library tries a renewal again for about 25 seconds and a read stops after 20, so `src/cloud/client.ts` notes how the newest try ended (`src/cloud/renewal.ts`), and a read that stops while it waits for the sign-in gives `'server'` when that try was answered with 500 or more.
   - Under-18 delete (`src/cloud/under18Run.ts`): not changed. A server fault now reads as `'failed'`: "We couldn't delete your saved copy yet. We will try again the next time you open the app." That is the true line.
2. **Report question.** (After the join with R-1300 the question has two paragraphs, `reportAskLines`: who and how long from here, the columns from R-1300.) `src/shop/gymReport.ts` `reportAskLine`: "{gym} wants a copy of your workouts from {day}, the day you joined: their names, dates and times, exercises, cardio, your notes, and each set with its type, weight, reps, time and effort. The gym's owner and staff can open and download it for 30 days. Older workouts stay on your phone." The comment above it too.
3. **Sharing switches.**
   - `src/components/settings/GymSettings.tsx`: the row "What my gym can see" shows for each member of a gym. The call `useBoardLive(link)` stays, for its question to the gym; its answer no longer decides about the row.
   - `src/app/settings/gym-sees.tsx`: the paragraph and the card with "Show my name on my gym's leaderboard" always show. The page asks the gym 4 questions (the leaderboard, gym mates, machines, trainers). `ready` = all 4 ended, with or without an answer; each has its own time limit. Before `ready` the page has the name switch, and "Let my gym mates see my workouts" right under it when that one is there already. At `ready` all other parts come in one step, so no switch moves under a finger. The lines stand under the first card.
   - `src/shop/leaderboardSync.ts`: `ensureBoardRead` returns what `readBoard` said; a gym that does not know this member any more gives `keyGone`. `src/shop/useBoardLive.ts`: `useBoardAnswer(link)` = `{ live, noAnswer, ended }`; `noAnswer` = kind `'keep'` without `keyGone`. A gym that answered "no leaderboard" (`'hidden'`) was reached. `src/shop/useMatesLive.ts`: `useMatesAnswer(link)` = `{ live, ended }`. With `noAnswer` one line: `BOARD_WORDS.notLive` = "We could not load your gym's settings. The app keeps what you change here and sends it when it reaches your gym." It is true for no internet, a slow server and a server error.
   - "Let my gym mates see my workouts": the gym can hold them, or the member shares, or a stop still waits; then it stays until the page closes.
   - "Share which machines I use" and its line: the gym has Busy machines on, or its own question ended with no answer (the line says "if").
   - The trainer card: `trainer || trainersShared || trainerSharePending`, and then it stays until the page closes. So the switch stays under the finger after a tap. With no `trainer`: only the switch, with the longer caption (`shareCaptionRecent`), no "Your trainer" and no button.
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
| client.ts, renewal.ts, copyPlan.ts, copyApi.ts, copyLocal.ts, copySync.ts, accountWords.ts | save workouts to the account, bring back, delete the account, under-18 delete | still works: save workouts to the account with no internet, and at once when it is back; still works: bring back; still works: delete the account; still works: under-18 delete, it tries again at the next opening |
| gymReport.ts | the gym asks for a report | still works: the gym asks for a report: yes, no, too big, try again |
| GymSettings.tsx, gym-sees.tsx, boardWords.ts, useBoardLive.ts, useMatesLive.ts, leaderboardSync.ts, newDotsStore.ts | sharing with trainers, gym mates, machines, the leaderboard name | still works: sharing with trainers, and a stop with no signal goes later; still works: gym mates; still works: machines; still works: the leaderboard name |

## Test cases
| Test | File | Red before |
|---|---|---|
| T1b a sign-in that could not be renewed: status 503 = 'server', none = 'offline' | test/cloud/copyApi test file | yes |
| T1c each renewal is answered with 503 and the read stops first = 'server'; a silent line after it = 'offline' | test/cloud/stalledLine.test.ts | yes |
| T5b the answers come one after another: no switch comes between two others; a server error, a member the gym does not know, the leaderboard answered and the machines not | test/shop/seesAlwaysThere.test.ts, test/shop/leaderboardSync.test.ts | yes |
| T1 status 500, 503, 429 and 400 with no known word = 'server'; status 0 or none = 'offline'; the known words keep their kind also with a status | test/cloud/copyPlan.test.ts | yes |
| T2 (the title of d46Outbox.test.ts:694 says also "a server fault") a put that failed with 'server' waits with reason 'server', is woken when the internet is back; a bring-back with 'server' gives mergePending 'server' | test/cloud/cloudCopy.test.ts | yes |
| T3 the words of 'server' never name the internet; the bring-back one never says "on this phone" | test/cloud/accountWords.test.ts | yes |
| T4 the report line names each column of the file: a table in the test gives a word for each header of hevyCsvEncoder, and a new column with no word fails; "owner and staff", "open and download", "30 days"; its own limit of 230 letters for the first paragraph (the others keep 200) | test/shop/gymReport.test.ts | yes |
| T5 GymSettings.tsx draws the row with no condition on the leaderboard; with no answer the page draws the name switch, the machine switch, and the trainer switch when the member shares, also after a tap that switches it off, and not when they never shared; the new line is there only after the question ended with no answer; with an answer all as before | test/shop/boardWords.test.ts and a new test/shop/seesAlwaysThere.test.ts | yes |

No phone flow reads a changed word. These flows open the page of point 3: uat-rel-r1278-choices, uat-rel-r551-gym-sees, uat-rel-r872-strip, uat-rel-r910-sees-switches, ios-r783-cards, ios-r862-help.
