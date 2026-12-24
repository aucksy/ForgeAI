# Testing framework: what is finished, and what real work still proves

**The owner's order (23 Dec 2026, about 08:14 IST, testing chat 934d14cf):** "I want testing framework to be finished by
4pm. Whatever can not be tested by that time will be tested with actual work. Let that be part of AISD to be understood
by other sessions."

## What this means for every chat
1. The testing framework is no longer a project of its own after 23 Dec 2026, 16:00 IST. No new framework work starts
   without his word. Fixes go through the weekly testing review.
2. The table below lists each part that nobody has seen work in the cloud yet. When your real work uses such a part for
   the first time, look at the result and write it in the table: worked (run id, date) or fault (run id, what happened).
3. A fault in one of these parts is a faulty test, not an app bug: log it in test-faults.jsonl, fix it in the same task,
   and tell the testing chat. By his hard rule small-failures-never-block-a-release it does not stop a release by itself.
4. Never skip a check to get round a fault. If a check of the major items (sign-up, gym join, workout, saved data, money,
   member and front desk, crashes, app updates, gym privacy) cannot give an answer, that item is not proven: say so to him.

## Parts and their proof
Closed 23 Dec 2026, 16:00 IST. "Proven" = seen in a real cloud run. "Real work" = the first real use proves it.

| Part | State | Proof, or the real work that proves it |
|---|---|---|
| Night runs, landing robot, fault log, one second try, first-try pictures | proven | in daily use |
| New run when Apple's test tool dies, camera question, certificate wait, rest and verify tests | proven | iPhone run 51265564125 (gym part green on attempt 2) |
| The big landing (release check, last test repairs) | on main since 15:35 (71f3d9a6e) | Android 51265558011; Android with his settings 51265561086 (its one red, U795, repaired and green alone: 51298184782, 51298224607); iPhone 51265564125, 51265571326, 51265567925; journeys 51265576337 |
| One end line for each test part, one crash line for each piece | proven | Android run 51265558011: 119 parts, 10 clean crash scans |
| Update keeps a saved workout, Android | proven as a try-out | 51238211191; the first real release runs it for real |
| Update keeps a saved workout, iPhone | proven both ways | green 51252899367 and 51285380212; red on purpose without the workout 51252904949 |
| The amount a member sees when the desk asks to pay (journey J8) | proven | 51265576337, and again 51529931397 on 24 Dec (all journeys green, after the panel words of step 3 were repaired; the red before it, 51493650491, was an old word in the test) |
| Follow-up fixes: last run after a second lost tap, link prompt, "In use" wait, refused download, push checks | on main since 16:40 (b5721a345) | iPhone run 51304022889 green with no second try; code checks 51315263990. The new try after a refused download has not been needed in the cloud yet |
| Release check: one must-pass list, items of this release, his go-or-stop list | first night round done; the first release is the last proof | main efc6e4139, 24 Dec: default phone 51518837603 green, journeys 51529931397 green, iPhone 51518893476 green; his phone 51518859165 has 1 red, a wrong test (TF-261, repaired in R-1247, waits for its try-out round) |
| Release run without repeated tests | real work | the next release tag |
| iPhone names that ran only as trials, now each night | proven | the first iPhone night run, 51518893476, green |

## Open after the closing (weekly testing review, not a project)
- The shared look step (sub-see, sub-see-id) accepts a strip of a button; about 400 taps use it (TF-223, TF-254).
- An UNKNOWN red that is green later must still be read (TF-254 waited one day).
- ios-r783-cards: right after ios-gate-qr it shows both gym cards (51304022889); on a whole run ios-share-r858 runs in between and takes the member out of the gym, so it shows "Join your gym".
