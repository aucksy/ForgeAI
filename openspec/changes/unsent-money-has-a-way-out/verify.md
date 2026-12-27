# Verify: unsent-money-has-a-way-out (R-1363)

## The 5 finds of A-18, one row each (read in the code of this branch, 27 Dec 2026)

| Find | State | Where |
| --- | --- | --- |
| FN-L5-panel-auth-data-01: refused cash is missing beside the member | Closed by R-1183; the bar now also opens the member | ui/offline.tsx; e2e/offline-money-said.spec.mjs |
| FN-L5-panel-auth-data-02: "Remove from this device" does not name the receipt | Closed by R-1207 | ui/offline.tsx receiptOutWords |
| FN-L5-panel-auth-data-03: money of a refused new member is sent for nobody after 30 days | Closed by R-1183 | data/cloud.ts forgetOldHeld |
| FN-B-time-panel-auth-data-01: a person leaves, and nobody is told of the cash on the phone | Closed by this change | auth/PeopleScreen.tsx, ui/Welcome.tsx, branches/OtherBranchHere.tsx |
| FN-L5-server-database-2-03: receipts stay stuck when the gym's plan ran out | PARTLY: the bar says why and leads to "Pay now". If such a gym may still save receipts is a decision about price (Aakash), before PLAN_GATE_ON is turned on. Today no gym is in this state | ui/offline.tsx blockedWords |
