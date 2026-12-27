# Review: watch-small-faults-2

Nothing was built or run in either round. **First round:** the planner himself, 25 Dec 2026, by reading the code again against the plan. It asked 14 questions about the plan before it was cut in two; the 9 below belong to this change, the other 5 stand in `erase-clears-the-watch`.

| # | Who asks | Question | Answer in the plan | Where |
|---|---|---|---|---|
| 1 | Tired owner | "Set 4" in the note: I told you to remove "Set x of y" | That was for the watch. The note is on the phone, and there the set number is what tells him which set to look for | lock L1 |
| 2 | Tired owner | The audit promised 48 dp for both buttons | It does not fit: 228 of 456 px for two buttons, and the words need 205. The plan says so and gives 32 dp from middle to middle, 24 before | proposal, Out of scope; design 2.5 |
| 3 | Wet hands | "Not now" is now wider. Do I hit it more often by mistake, and is it not for ever? | The wider part is to the sides, not towards Allow, and the free space is three times as big. A mistake is still for ever until the owner decides about the new line; that is said in the summary | design 2.5; proposal |
| 4 | Wet hands | Done is grey. Can the "button that is off" now swallow a tap or log twice? | No (changed). The first draft used a switched-off clickable, which can catch the touch. Now only the words for the screen reader change; there is no click on a grey Done | design 2.4; T7 |
| 5 | Wet hands | The words jump: Previous, Saving, Saved in two seconds | All three stand in one line of one height, and the tip gives way while saving, so no part moves. The test compares places with L01 (changed: the tip would have stayed as a second line and moved the name) | design 2.3; T6 |
| 6 | Old phone app | New watch app, old phone app: does something wait for ever? | No. The weight is as today, and "Saving…" ends with the same answer or after 10 seconds | Z7 |
| 7 | Member in pounds | I turn the crown up and back, and it says 49.6 again. What is saved? | 22.5 kg: he sees the planned number, so he gets the planned weight. The crown stops at whole steps, so this is rare | Z1; design, Known limits |
| 8 | Member in pounds | I typed 25 kg on the phone while the watch still said 49.6 lb. Which one wins? | The watch's number, as today: it is compared with the row as it is now, and 49.6 is not its box | Z2; T4 |
| 9 | Member in pounds | Is the closed-app path repaired too? | Yes. The phone's native part keeps the numbers as the watch sent them and makes no kilos; the app does that later in the same function | design 1, 2.1; T1 |

**Also found then.** The app's own note "Open MettleUp to log <name, set 1>" had the same fault as the native one, so it is in the change (design 2.6).

## Second round, 25 Dec 2026
A goldfish-critic that did not write the plan found 10 things (critic-25dec.md). Each one was read again in the code. All 10 are right; none is refused. Two are taken in another way than he proposed (7 and 10).

| Find | Priority | In the code | Answer |
|---|---|---|---|
| 1 A late "forget" wipes the new workout | P1 | Right | Belongs to `erase-clears-the-watch`, repaired there |
| 2 The old workout goes to the watch again after the clear | P2 | Right | Belongs to `erase-clears-the-watch`, repaired there |
| 3 The new workout's rest is wiped | P2 | Right | Belongs to `erase-clears-the-watch`, repaired there |
| 4 The pounds repair misses a cold start | P2 | Right: `decideRestDone` takes the hint of now (JS/restDone.ts:350), and its header :13-16 says that this is the workout before | His change is in: the box is compared with the hint that the card carried. design 2.1, Z5, T1 |
| 5 A clear older than 6 hours is thrown away | P3 | Right | Belongs to `erase-clears-the-watch`, repaired there |
| 6 The known limit "another install" can be closed | P3 | Right | Belongs to `erase-clears-the-watch`, closed there |
| 7 Task 1.1 can stop the build | P3 | Right: the scan was never run, and its list "waits for the answer" | The main chat runs the scan before the build (his "run it now" would search the whole repo on this laptop). The builder adds each missing file to the impact map with a test, and never waits. Task 1.1 |
| 8 The note says 10 minutes, the set is saved for 3 hours | P4 | Right: `LATE_MAX_AGE_MS`, JS/restDone.ts:111 | "Open MettleUp to save it." in both notes; no text holds "minutes". design 2.6, Z10, T9 |
| 9 A member without Plus gets the questions after an erase | P4 | Right | Belongs to `erase-clears-the-watch`, repaired there |
| 10 "These tests, and no other, are red" cannot be true | P4 | Right: a test with a new name also breaks the typecheck, and wear-build's `uat` needs `build` | Not "expect a red typecheck too", because that red would hide a real type error. The first commit uses only names that exist, so the typecheck stays green; design "Red first" lists each red and green check |

**His answer about false records** (yes, at 32.5 kg) was summed again here: 71.7 lb comes back as 32.523 kg, and the records take 32.5227 kg and more as heavier. It is the only multiple of 2.5 kg up to 300 kg; of whole kilos 119 kg does it too. So the pounds are P2, the first task group, with a test for no false record (T2) and one for "one weight" (T3). Old sets stay as they are; the owner summary says so.

**Found while repairing.** The two watch jobs run Gradle without `--continue` (wear-build.yml:112, ci.yml:991), so a red `:wear` can hide `RestCardNoteTest` in the first run; the table "Red first" says it.
