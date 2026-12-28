# Tasks: visits-count-in-challenges (R-1380)

## 1. Tests first
- [x] 1.1 supabase/tests/0223_visit_challenges.sql: four ways on one day are one visit; a family on one number; a visit taken back; two phones of one person; a cancelled challenge; a gym of 1,000 members. Proof: red without 0223.
- [x] 1.2 supabase/tests/0091_challenge_checkins.sql stays as the proof of the rules. Proof: green with 0091 empty and 0223 in place.
- [x] 1.3 apps/dashboard/test/crm/challenges.test.ts "however the member checked in". Proof: red on the old words.

## 2. Build
- [x] 2.1 supabase/migrations/0223_visit_challenges.sql (D1 to D4). Proof: 1.1, 1.2.
- [x] 2.2 supabase/migrations/0091_challenge_checkins.sql is empty and says why. Proof: 1.2.
- [x] 2.3 apps/dashboard/src/crm/logic/readyChallenges.ts, apps/dashboard/src/crm/logic/challenges.ts, apps/dashboard/src/crm/ui/screens/Challenges.tsx, apps/dashboard/src/crm/lang/hinglish.ts (D5). Proof: 1.3 and challenges-ready-uat.spec.mjs.

## 3. Check and land
- [x] 3.1 A fresh reader of this plan and the code, openspec/changes/visits-count-in-challenges/review.md. Proof: each point answered there.
- [x] 3.2 Cloud run and pictures read, then land/, openspec/changes/visits-count-in-challenges/verify.md. Proof: run ids there.
- [x] 3.3 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md. Proof: the line.
- [ ] 3.4 After the live step: docs/qa/live-db-changes.txt holds 0223, and deploy/panel/helpArticles.js says that a challenge can count visits. Proof: a dated line.

- [ ] 3.5 Ask the app team for a reason line on the member's card when no visit can count (another number, or a family on one number), openspec/changes/visits-count-in-challenges/verify.md. Proof: the board line of 27 Dec 2026 and their answer.

## Open from build
