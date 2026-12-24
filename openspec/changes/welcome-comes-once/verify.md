# Verify: welcome-comes-once

| What | Result |
|---|---|
| New tests on the old code, 24 Dec 2026 10:29 | red: r1144WelcomeOnce 10 of the first 15, autoReminders 5 of 32 |
| The same tests on the repair | green: 17 of 17, 32 of 32; gymReminders 9, d24Freshness 18, gymRemindersErase 1, trainerSince 7, r893.feeDue 6 |
| Type check, map test, all other tests | waits for the cloud run |
| Review by a fresh helper, 24 Dec 2026 10:34 | 1 SHOULD (the join day waited behind a slow read: older workouts could go to a trainer) and 1 SMALL repaired, each with a test; 1 SMALL is a known limit |
