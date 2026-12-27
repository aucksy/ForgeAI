# Live proofs

Panel version d983f0d8, live 23 Dec 2026 23:20 IST; database file 0175, live since 23:12 IST.

| What was read | When (IST) | Answer | Result |
|---|---|---|---|
| The catalog: owner_remove_test_member, owner_start_test_member_fresh | 23 Dec 2026, 23:37 | one of each, 5 values each | PASS |
| The catalog: member_account_state, _alert_member_joined, hq_panel_push_instant | 23 Dec 2026, 23:37 | all there | PASS |
| Count of the owner's test numbers (no number read) | 23 Dec 2026, 23:37 | 3 | PASS |
| member_account_state with an id that does not exist | 23 Dec 2026, 23:37 | gone | PASS |
| The WhatsApp message for a new PIN, a new gym, a join, and the member app (made-up test numbers) | 23 Dec 2026, 23:30 | each names what its code does and says "Send this only if you asked for it" | PASS |
| The alert after a join, with real joins (totals of 3 days, gyms older than one day; no name, no gym, no row read) | 26 Dec 2026, 10:21 | 4 people joined; 3 alerts were sent in under 3 minutes; 1 was read in the panel before its turn, so no pop-up | PASS |
| One made-up person joins Crispy Curves: the tap opens the form, the reset | | | OPEN: it needs the owner's phone |
