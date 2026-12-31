# Review of the plan (F673)

Two fresh readers, 31 Dec 2026. They saw only the plan and the code.

## Reader 1: promises, money and words (15 points, all checked again in the code by the author)
| # | Point | Answer |
| --- | --- | --- |
| 1 | Days by hand with the word "medical" are never asked about | Right (ExtendMembershipSheet opens with "medical"). D11: any reason counts for a challenge |
| 2 | "You won 7 free days" goes to people who can not get them | Right. D6: new message |
| 3 | "Everyone who reaches the goal wins" is not true any more | Right. D6: all lines change; the lock says "changed", and his Yes names it. Not taken: "only for challenges that start later", because a pass member could never get those days |
| 4 | Challenge days look like a pause that was given by hand | Right (planRequests handPauseFor). D11 and a scenario |
| 5 | The note under the winners says "give by hand" under the new Give button | Right. D10 |
| 6 | "on 4 days" changes after 62 days | Right. D10: saved on the line; notice changed (D22) |
| 7 | A workout deleted on a new phone stays counted | Right. D22: the notice says it |
| 8 | Alert, Today and page show different numbers with a pass member | Right. D8: one rule, sent by the server |
| 9 | Ready-made card says "is on" between the end and noon | Right. D10 |
| 10 | "starts again from zero" and "Today or a later day" become wrong | Right. D14, D17 |
| 11 | "The same workouts" is wrong for visits | Right. D13 |
| 12 | "what members will read" is not what they read | Right. D14; the app shows the prize in the next version (Mobile) |
| 13 | Help: "Copy this list" is wrong; no text about noon | Right. D23 |
| 14 | Today stops after 60 days | Right. D12: 365 days |
| 15 | "Message with pop-up" is not true for iPhone | Right. Plan words changed |

## Reader 2: the code (19 points, all checked again in the code by the author)
| # | Point | Answer |
| --- | --- | --- |
| 1 | SERIOUS: days two times when the second phone verifies after the first Give | Right (0189 clears the number, 0104 the record). D2 is new: it compares by the plan that got the days, and by `merged_into`. Scenario added |
| 2 | SERIOUS: an Android phone from a backup has the same key, so the count still falls | Right. D3 is new and simpler: a day before today never loses a workout. The trigger and both columns are gone |
| 3 | The second phone says "11 of 12" after noon | Right. D5, scenario |
| 4 | Between the end and noon the page loses the ended challenge | Right. D10, tasks 2.1 |
| 5 | The alert can fail without a trace | Right. D7, scenario |
| 6 | Slow in a gym of 1,000 | Right. D1: no count of winners, early stop, limits |
| 7 | A paying member with an old pass mark | Right. D6, scenario |
| 8 | Job or news: plan against itself | Right. Job on both sides, task 2.5 |
| 9 | The morning could not be tested | Right. D5, task 1.7 |
| 10 | Test 0198 would fail each morning | Right. Task 1.8, also 0222 |
| 11 | The member does not see the ended challenge when a new one starts | Right. D5: until noon the ended one |
| 12 | Words for a past start not complete | Right. D14 |
| 13 | A pass line could close for ever | Right. D6: it stays |
| 14 | "The same workouts" and visits | Right. D13 |
| 15 | The job: paused gyms, 20 in one run | Right. D7: 5 a run, 60 days |
| 16 | Three time limits | Right. Today and page 365 days; the job 60 |
| 17 | Days by hand before a freeze | Known limit, D11 |
| 18 | Possible deadlock of trigger and join | Gone with the trigger |
| 19 | Open decisions | D2, D8, D10 say it |

## Reader 2, second look: the new parts (13 points and 2 open decisions)
| # | Point | Answer |
| --- | --- | --- |
| 1 | SERIOUS: a workout with a new date would count two times | Right. D3: the sum decides first; scenario |
| 2 | D3 changes an agreed thing (R-133) | Right. In the lock, in "Goes away", named in his Yes |
| 3 | The guard misses a first line that was marked by hand | Right. D2 (c); scenario |
| 4 | A paused gym: nobody fixes the winners | Right. D7: fixed for all, told later |
| 5 | Members who reached the old goal lose it in silence | Right. D20: a message to them; the owner sees how many reach the new goal |
| 6 | A finished challenge blocks 30 December for good | Known: the running one ends on 21 January (REPAIR-ORDER.md), so 20 January stays the limit |
| 7 | The Replace form copies the id and a first day that is too old | Right. D20 |
| 8 | No rights for the new function | Right. D20, tasks 4.1 and 4.2 |
| 9 | A moved one more than 60 days ahead can not be changed | Right. D20; scenario |
| 10 | A lost answer looks like a failure | Right. D20; scenario |
| 11 | `CHANGED` does not see new dates | Right. D20: the days are sent too |
| 12 | Panel and server work out the moves twice | Right. One file of cases |
| 13 | Date and version of the notice | D22 |
| - | A replace on a future day? | No: today or earlier |
| - | The question again on "Change"? | Only when the number changed |

## D3, changed (31 Dec 2026, after MAIN gave D3 back)
MAIN: a wrong workout that is deleted the next day must leave at once; the count may stay only when the phone is new. The first version (sums on every push) is gone. The points 1 and 2 of the looks above speak about it.
The second version set one mark with a date on the member, and compared sums. A fresh reader (goldfish-critic, only this point, 31 Dec 13:55) broke it:
| # | Point | Answer |
| --- | --- | --- |
| 1 | SERIOUS: a workout of the day of the change fills the sum, the mark goes, an old day is deleted: a winner loses the prize | Right. No sums any more: each day has its own kept number |
| 2 | SERIOUS: a push and a join at the same moment can erase the mark, or lock each other | Right. The push takes the member's row first and looks at the key again |
| 3 | A workout made on the new phone counts two times when its date changes; after a join by number the new phone's own days are frozen | Right. Only the numbers of the old phone are kept. Test: 5new, 5newMoved, 5newDeleted, 5join |
| 4 | The kg of a kept day can fall | Right. The higher kg stays while the kept number stands. Test 5half |
| 5 | A workout of today-30 can not be deleted any more | Right. The server deletes from today-30. Test 5edge |
| 6 | Two ways without a mark: the owner removes a duplicate; a proof in a paused gym | Named as limits in D3 |
| 7 | Four sentences did not agree with the code | Repaired: D22, the impact row, the spec, the help article |
| 8 | The tests miss the real way | Right. 0151 now joins for real, signed in, and sends with the new key |
| 9 | 0189 or 0217 run again would take the line out | Right. A line in the header, a clear first check for 0217, and a read after the live step |
Second look of the same reader at the third form (14:20): "Good to land". Five small points, all taken in: a number is kept only where the new phone has fewer; the first push is not skipped; limits (a) and (e) say more; D15 names 0217.
**The case that no server rule can see:** a phone set up from its own backup (Android with Google). The key and the workouts are both in the backup, so the phone comes with the SAME key and with the workouts up to the night of the backup. No join runs. Example: 9 workouts, backup on Monday night, one workout on Tuesday, new phone on Wednesday: the phone sends 9 without Tuesday's, the count goes from 10 to 9. (An iPhone: not tested; when its backup has the key too, it is the same case.)
Signs that were looked at and are not good enough (the reader agrees):
| Sign | Why not |
| --- | --- |
| A new address for pop-ups (member_push_tokens) | On a new phone the app gets it only after the member allows notifications. The days are sent before that. It can also change on the same phone |
| The newest days are missing | The same picture as a member who deletes the newest workout: exactly the case that must work at once |
| A number of the install, sent by the app | Needs a new app version: step 2 |
Decision (accepted by MAIN, 31 Dec 2026): no exception. The phone is the truth here, as today, and nothing gets worse than today. The member can add the missing workout again in the app, and the owner can give days by hand. So his Yes for the live step names no change of R-133.

## Finds of the critic of Mobile's plan (31 Dec 2026, 14:57)
| # | Find | What was done |
| --- | --- | --- |
| 1 | "Move" puts the later one on the day after, and then the winners do not see their free days in the apps of today | Right. 7 free days between them (0237, the panel, the shared cases), and one line in the form that says why |
| 2 | A pass member with no verified number gets the number of free days from the server, because the server does not know the person yet | Stays: the server can not know it. The panel says "Every member with a gym membership", never "every member". The new app promises nothing to a person that is not known |
| 3 | A second look within 15 seconds is skipped, also with a new workout | Right. Only the same days are skipped (D3b). Test 0037 part 15 |

## The changed screens, seen by a fresh reader (31 Dec 2026, 17:14, pictures of test round 4): 12 points
The reader said: the owner can replace the challenge and give the days without help.
1. After the replace the new challenge read "No member has logged a workout". Only the pretend server of the test said so; the real one counts at once (test 0237, 2counts). The pretend server now does the same, and the test looks for "2 of 9 members reached the goal."
2. The question about days by hand: it names the challenge now, and says to tap "No" when the days were for something else. The title and the buttons stay: the workout offer and the enquiries ask with the same words, and the mark has an Undo.
3. The advice to check a surprising number stands above the first name now. No Undo after "Give": that was so before this change too, and the line says the new last day of the plan.
4. The two round buttons cover a line in the middle of the page: they are on every page, and each line comes free with a scroll; the end of the page is tested.
5. The last day stands under "How many days".
6. A winner without a membership: a new line says what happens when they renew.
7. "Move" and "Cancel" are the same chips as in every other form; the picked one is filled and read out as pressed.
8. The summary at the end repeats one sentence on purpose: it is what the owner agrees to.
9. The owner reads "waiting for you"; the desk reads "waiting for the owner".
10. One problem at a time stands above the form, as in every other form.
11. "Turn on from 26 Nov" of a ready challenge: the owner picks that day alone, nothing is moved for them. "0 to 60" was the picture of a server of before.
12. Before noon the text says that the list is not final and when to come back.

### Second look of the same reader (17:47, pictures of round 5): NOT PASS, repaired
- "Skip" stands next to "Give", and a skip is final on the server. The panel asks first now, with the name of the member; "Cancel" changes nothing.
- "Give all 3 their free days" stood close under the last winner's own Give, in the same colour. A line and more space stand between them, and it is an outlined button.
- "Give by hand" and "you can give it here" seemed to say opposite things. The line says "Or wait until this member renews" now.
- The advice about a surprising number is gone when nobody waits any more.
- Left as it is: the leaderboard under the winner in the picture before noon is empty only on the pretend server.

### Third look of the same reader (18:27, pictures of round 6): PASS
- One new point, repaired: "Give all" looks like "Copy this list" next to it, and it has no undo. It asks first now: "Give 7 free days to all 3 winners? You cannot undo this here."
- Left as it is: the words on "Give by hand" and the two languages in "Nahi, 7 more days de do". Small, and they were so before.

### A new fresh reader on the final "Give all" (19:25, code and pictures of round 7, run 52974952376): PASS
- The question comes before anything is given, "Cancel" gives nothing, the words are true in both languages (also for 1 free day), and the single Give is unchanged. The question is the box of the browser: no picture can show it; the browser test reads its words.
- The look on a phone (360 wide): seen in the Hinglish picture of round 7; the button stands under a line, apart from the winners.
- Small, not a blocker, for the next change (offer-keeps-count): "to each of the 3 winners" is clearer than "to all 3 winners"; the number counts everybody who waits, so it can be too high when one of them got days by hand or has no plan (nobody gets too many days); in the rare mix of both, "2 winners are done" can say one too many. That last line is older than this change.

### One more point before the landing (F683, 31 Dec 21:22)
- "Copy this list" copies the challenge, its days, its goal, and the name and result of each winner. The rest stays on the page. Tests: two unit tests and one browser test read the copied text; red on the old text, green on the new one. All other copy buttons copy one link, one code, one message or one payment ID.
