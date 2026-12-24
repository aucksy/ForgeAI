# Review: receipt-shows-plan (F455)

goldfish-critic, 19 Dec 2026 (extra high effort), on the change, the system map, openspec/specs and the code.

| # | Finding | Fix in the plan |
| --- | --- | --- |
| SERIOUS 1 | "still due" was the member's whole debt as of today, so next to a plan total it disagreed with the printed receipt (open gap FN-L5-panel-screens-2-03) | D6-D7: this plan's due (unpaidForMembership) apart from "Other dues"; scenarios "a part payment with older dues", "a resent receipt of a paid plan"; task 1.9 |
| A2 | A PT pack is a membership, so "no plan line for PT" could not happen | D2: "Your PT pack: ..."; scenario "a PT pack"; test built with ptSessions |
| A3 | A cancelled plan would still say "Your plan" | D2: "This plan was cancelled." only; scenario |
| B4 | With no UPI ID a part payment said nothing about the due | D8: the due line shows always; scenarios "no UPI ID", "a debt with no plan" |
| B5 | "₹1,200 plan" vs the printed "Plan price"; R-893 row 9 planned discount and pay-by here | D4, D5 ("for the plan"), D6 pay-by; scenario "a discount" |
| B6 | Approve on an online payment and pay-link receipts change too | still-works scenarios and e2e steps |
| B7 | Task counts, ADMIN_NEWS vs ADMIN_NEWS_PENDING, help article id | tasks 1.1, 1.7, 1.8 rewritten |
| B8 | review.md missing; no owner line | this file; Gate wording-owner line (main chat's decision) |
| C9 | extensionWords has no full stop | D3 |
| C10 | "Thank you!" sat before the plan lines | D9: at the end |
| C11 | "Your plan: Imported plan" | D2: no name for imported plans |
