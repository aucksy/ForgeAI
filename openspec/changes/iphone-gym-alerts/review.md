# Review: iphone-gym-alerts (F444), 18 Dec 2026

Two fresh reviewers: goldfish-critic (code) and goldfish-promises (notice, agreement, help, store). Every finding is
fixed in design.md R1-R15 and tasks section 6, or answered here.

## goldfish-critic
- S1 (proven) iPhone hides and saves OFF "Messages from my gym" (termsReask.ts:173,181-187; 3 join paths; terms sheet).
  Fixed: R1, task 6.1, new scenarios.
- A1 (proven) No switch-off clean-up on iPhone (noticeTaskSync.ts:52-56). Fixed: R2.
- A2 (proven) Notes are marked done before the send; "left for next run" impossible. Fixed: R3, spec.
- A3 (proven) Google's sender would delete iPhone addresses; help replies only via Google. Fixed: R4, spec, 6.3.
- A4 (proven) GymSettings.tsx:167 is the reminders switch; reminders are local and Android-only. Fixed: R5.
- A5 (proven) No "notifications off" hint on iPhone. Fixed: R6, spec.
- A6 (proven) 1b test clash; 1b design claim; "shipped" undefined. Fixed: R7, 6.4; 1b design corrected.
- A7 (suspected) Bad key could use Android's budget. Fixed: R8.
- B: paths, workout sound, probe rule, token per copy, proofs, getReady, key tool folder. Fixed: R2, R9-R12.

## goldfish-promises
- S1 (proven) Same as critic S1. Fixed: R1; owner and member words now true.
- S2 (proven) Owners' data agreement names only Google; "we tell you before". Answered: his question 3 (R13).
- A1-A6, B1-B4 (proven) data-flows rows, help replies via Google, EU table, Apple row, App Review 4.5.4 consent words,
  re-ask "What changed", public pages, help ids and pointers, App Store docs, parity list. Fixed: R4, R14, R15, 6.7.
