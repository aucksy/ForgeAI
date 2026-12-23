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
Updated 23 Dec 2026, 08:25 IST. The release check is being built (openspec/changes/faster-release-check).

| Part | State | Proof, or the real work that proves it |
|---|---|---|
| Night runs, landing robot, fault log, one second try, first-try pictures | works | in daily use |
| Last fixes: new run when Apple's test tool dies, camera question, certificate wait, rest and verify tests | in the landing queue | iPhone runs 51200830341, 51219494966 |
| Release check: one must-pass list, items of this release, his go-or-stop list | being built | first release after it lands |
| One end line for each old test part, one crash line for each piece | being built | next whole Android round |
| Release run without repeated tests | being built | next release tag |
| Update keeps a saved workout (Android, iPhone) | being built | next release (Android); first iPhone night run |
| The amount a member sees when the desk asks to pay | being built | first journeys run |
| iPhone names that ran only as trials, now each night | being built | first iPhone night run |
