# Review (goldfish-critic, 29 Dec 2026, 13:22)

One fresh reader got the change, the system map, the specs and the code. 10 points, all answered before the first cloud run.

| # | Point | Answer |
|---|---|---|
| 1 | An odd first weight (18 kg one time; 12 and 19 kg; 18, 20.5, 23 kg) still went up 2.5 kg | Repaired in weightLadder.ts, 3 examples in the test |
| 2 | The phone flow opened the page again when its title was scrolled away | Repaired: the page opens one time, in the flow itself |
| 3 | "Squat (Smith Machine)", the name of a Hevy file, was not a Smith machine | Repaired, with a test |
| 4 | A light cable goes from 5 to 10 kg | Kept: it is what the member said about the gym. The line names the way out ("Tap to change it.") |
| 5 | The + and − buttons and the watch moved a barbell by less than the plates allow | Repaired in memberStep.ts, with tests |
| 6 | The words promised too much: with a pick, and in pounds, the plates do not decide for machines | Repaired, with a test |
| 7 | "No plate under 5 kg is on" is also true with no plates at all; an added 0.5 kg plate switched the rule off | The rule asks for plates that are on; under 1.1 kg counts for bars only, with a test |
| 8 | Leg press and hack squat have plates on both sides; a Smith bar of 15 kg | Known limits in design.md |
| 9 | No test showed that the watch gets the new step | Added in notifAudit.test.ts: machine 5 kg, barbell 10 kg, dumbbell no change |
| 10 | A minimised workout kept the old next weight on the watch and the live card | Repaired in targetStore.ts, shown by the real database test |
