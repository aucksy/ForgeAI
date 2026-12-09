# R-951 (F350) example histories: which workout PREVIOUS and the Target come from

Setting "Previous values" = Same routine unless the row says otherwise. Today = Tue 8 Dec 2026 unless the row says
otherwise. Rule: this routine's own last time, unless it is over 8 weeks (56 days) old AND a newer workout with the
same exercise exists anywhere; then that newer one. Body-weight moves read every workout (unchanged).

| # | This routine's last time | Last time anywhere else | Setting | App's answer (compared with) |
|---|---|---|---|---|
| 1 | 26 Dec 2024, 3 x 105 kg (12, 9, 8) | Tue 1 Dec 2026 "Morning workout", 2 sets | Same routine | 1 Dec 2026 "Morning workout" (line names it) |
| 2 | 17 Nov 2026 (3 weeks) | 1 Dec 2026 | Same routine | 17 Nov 2026, this routine |
| 3 | none | 1 Dec 2026 | Same routine | 1 Dec 2026 (unchanged R-727 rule) |
| 4 | 26 Dec 2024 | 26 Dec 2024 (the same workout) | Same routine | 26 Dec 2024 |
| 5 | 26 Dec 2024 | 1 Jun 2024 (older) | Same routine | 26 Dec 2024 |
| 6 | 26 Dec 2024 | none | Same routine | 26 Dec 2024 |
| 7 | 13 Oct 2026 (exactly 56 days) | 1 Dec 2026 | Same routine | 13 Oct 2026, this routine |
| 8 | 12 Oct 2026 (57 days) | 1 Dec 2026 | Same routine | 1 Dec 2026 |
| 9 | 26 Dec 2024 | 20 Jan 2025 | Same routine, logging a past workout dated 1 Feb 2025 | 26 Dec 2024 (5 weeks old on that day) |
| 10 | 26 Dec 2024 | 1 Dec 2026 | Any workout | 1 Dec 2026 (newest anywhere, as always) |
| 11 | 26 Dec 2024 (Pull-Up, body weight) | 1 Dec 2026 | Same routine | 1 Dec 2026 (body-weight moves read every workout, R-136) |
| 12 | 26 Dec 2024 machine lift | 1 Dec 2026 | Same routine, Target | Target planned from 1 Dec 2026 with its weights (not "New in this routine", not "pick the weight") |

Warm-up and drop rows are never copied from another routine's workout (rows 1, 3, 8, 12), as R-727 already does.
