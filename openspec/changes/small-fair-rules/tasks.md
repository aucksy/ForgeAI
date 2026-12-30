# Tasks: small-fair-rules (R-1421)

## 1. Tests
- [x] 1.1 supabase/tests/0232_small_fair_rules.sql (S1 to S8). Proof: each rule both ways; the old functions give another answer.
- [x] 1.2 apps/dashboard/test/crm/assistant/planExecute.test.ts, trainerSchedule.test.ts (S4, S7). Proof: the cloud check.

## 2. Build
- [x] 2.1 supabase/migrations/0232_small_fair_rules.sql. Proof: 1.1.
- [x] 2.2 apps/dashboard/src/crm/assistant/execute.ts, logic/trainerSchedule.ts. Proof: 1.2.

## 3. Check and land
- [ ] 3.1 A fresh reader, openspec/changes/small-fair-rules/review.md. Proof: each point answered there.
- [ ] 3.2 Cloud check with the database, openspec/changes/small-fair-rules/verify.md. Proof: the run id there.
- [ ] 3.3 Live after Aakash's yes: supabase/migrations/0232_small_fair_rules.sql on the live database. Proof: the line in docs/live-db-changes.

## Open from build
