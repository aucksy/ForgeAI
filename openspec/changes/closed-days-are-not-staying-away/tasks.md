# Tasks: closed-days-are-not-staying-away (R-1364)

Read proposal.md, design.md and the spec first. Nothing heavy on the laptop.

## 1. Tests first
- [x] 1.1 apps/dashboard/test/crm/quietDays.test.ts: each row of the table in D1, and each row of "Each state". Proof: red before 2.1, green after.
- [x] 1.2 The same file: the assistant's list, the message group, the menu count and Visits name the same people after a closure. Proof: red before 2.2.
- [x] 1.3 apps/dashboard/e2e/closed-days-uat.spec.mjs, phone 360x800 dark and computer 1280x900: Visits and the member's page after a 7-day closure, and a weekly member after 15 days. Proof: green try-out in the cloud, pictures read.

## 2. Build
- [x] 2.1 apps/dashboard/src/crm/logic/attendance.ts (D1, D2). Proof: 1.1; test/crm/freezeDays.test.ts, attendance.test.ts, demo.test.ts and assistant/awayIdea.test.ts: only an empty set is added to their calls, no expected number changes.
- [x] 2.2 apps/dashboard/src/crm/assistant/answer.ts and assistant/suggestions.ts (D2). Proof: 1.2.
- [x] 2.3 apps/dashboard/src/crm/ui/screens/MemberDetail.tsx (D2, D3). Proof: 1.3.
- [x] 2.4 apps/dashboard/src/crm/logic/whatsNew.ts (a waiting line), deploy/panel/helpArticles.js, docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md (one line: the away list leaves out days when nobody came). Proof: whatsNew.test.ts, helpArticles.test.mjs.

## 3. Check and land
- [x] 3.1 Card docs/changes/R-1364.json, row F635 in docs/OWNER-INBOX.md, and one row for each of the 9 finds of D-13 in verify.md. Proof: card_check.py, 0 problems.
- [x] 3.2 A fresh code review; whole run on check/, then land/. Proof: review.md, run ids in verify.md.
- [x] 3.3 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md; the live look on the test gym after the deploy. Proof: verify.md.

## Open from build
