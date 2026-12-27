# Tasks (apps/dashboard)

- [x] 1.1 `src/crm/logic/ptMessage.ts` (words), `src/crm/logic/trainerSchedule.ts` (`TRAINER_WORDS.cancelled`)
- [x] 1.2 `src/crm/ui/PtTellSheet.tsx`, `src/crm/ui/WhatsAppSheet.tsx` (`SendLink` is shared), `src/crm/ui/screens/Trainers.tsx` (`usePtTell`, both pages)
- [x] 1.3 `test/crm/ptMessage.test.ts`; `e2e/trainers-uat.spec.mjs` (steps 5 and 6, and R-845)
- [x] 1.4 Help article "Trainer pages and personal-training bookings"
- [x] 1.5 GitHub Actions green; pictures r1267-* read (Done: run 51978057883 on d76034db1, all jobs green. Pictures read in the runs 51754159910 and 51760180570: docs/changes/R-1267.json, G5.)
- [x] 1.6 A fresh critic: `review.md` (10 finds, 9 repaired, 1 left with the reason)
- [x] (25 Dec 2026, entry 2026-12-26) 2.0 One ADMIN_NEWS line in the commit of the panel deploy: "When you book or cancel a personal-training class, a WhatsApp message for the member now opens, ready to send."
- [x] 2.1 After the panel deploy (his yes): `verify.md` by a fresh agent; then archive (26 Dec 2026: the panel is live since 22:21 IST and `verify.md` is written, 10 of 10 PASS. Archived 27 Dec 2026.)
- [x] 1.7 One find of the reader of the code (25 Dec 2026): a booking that was cancelled before the second tap (`Trainers.tsx`, `TRAINER_WORDS.firstCancelled`).
