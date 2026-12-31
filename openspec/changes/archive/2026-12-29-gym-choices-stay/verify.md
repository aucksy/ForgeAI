# Verify: gym-choices-stay (R-1278)

Whole check: run 52243572978 on commit e9ca07962 (the code of 0.88.0): green, all jobs. Phone test: run 52257286184 on the same commit, part u1023, the owner's phone size: green, 12 of 12. The picture rel-r1278-01-trainers-still-on was read on 28 Dec 2026.
All unit tests below stand in `apps/mobile/test/onboarding/gymChoicesStay.test.ts`, if no other file is named. C1 to C4 were red with the code of before (run 52213988302).

| Scenario | Proof: test file and test name, run or picture | Verdict |
|---|---|---|
| C1 trainers stay on | "C1: trainers stay on, and the gym is still to be told"; phone test uatr1278: the picture shows "Share my workouts with my trainers" switched on after the set-up. The sending code did not change; `apps/mobile/test/cloud/slowGymStop.test.ts`, "nothing happens: both go once, the start date is kept, and the next look waits", shows that the gym gets the workouts when the switch is on | PASS |
| C2 what was switched off stays off | "C2: machines and messages that were switched off stay off" | PASS |
| C3 the demo in a gym | "C3: in a gym, every gym setting stays as it was; the workout reminders stop" | PASS |
| C4 the next person joins | "C4: the next person on the phone joins: only that person's choices count; the name and the gym mates are off, and the gym is told" (the test reads the marks that the gym is still to be told) | PASS |
| still works: the next person joins no gym | "still works: the next person on the phone joins no gym: nothing of the person before is left" | PASS |
| still works: the phone's own settings | "still works: the phone's own settings start again (workout reminders, Health Connect)" | PASS |
| still works: the demo stays on the phone | `apps/mobile/test/cloud/slowGymStop.test.ts`: "the demo is loaded and both switches are on: the trainers get nothing", "... the gym mates get nothing", "R-1278: the demo is loaded and the name is on: the leaderboard gets nothing", "R-1278: the demo is loaded and the machines switch is on: the gym is asked which machines it has, and gets no workout start" | PASS |
| still works: an erase | "starts every gym setting again, also when the gym link is still there" | PASS |

Count: 8 PASS, 0 FAIL, 0 NOT PROVEN.

On the main code of 0.88.0: ci.yml 52448584662 on e63ed56ac ran every job itself (none taken over from an older run), all green; the two whole phone rounds 52368235456 and 52368239039 green.

Seen on a phone: C1 only, on Android. The other seven are proven by unit tests. No iPhone test looks at these settings by name; the code is shared, and no page changed.
