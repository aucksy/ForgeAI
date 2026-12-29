# Review of make-my-plan (goldfish-critic, 28 Dec 2026, about 23:27 IST)

12 finds, all taken. Read only, nothing was run.

1. MUST: a scrolling page without `<BubbleRoom />` fails a present test. Fixed: tasks 2.4 and 2.6, design F20.
2. MUST: at home with no equipment a pull day has 2 or 3 exercises. Fixed: 5 and 6 days give 3 full-body workouts that repeat (design D11, spec "6 days at home with no equipment", tasks 1.1, 2.4); the test loops all answers and asks for 4 exercises (task 2.6).
3. MUST: the help button's strip cut "Next" and "Empty workout". Fixed: the card's line fits one row, the layout table counts the strip (design), the picture check names it (task 5.2).
4. MUST: a returning member got 4 questions and a false line. Fixed: no mark when a saved profile is used (design D3, F16, spec "a returning member with a saved profile", task 1.2).
5. MUST: rows looked chosen on first open. Fixed: the page's own set of answered questions (design D15, spec "no row looks chosen before a tap", task 2.4).
6. MUST: the old card flashed after a save and after workout 1. Fixed: the just-saved plan holds both cards back until it is read (design D14, spec "no old card right after a plan is saved", tasks 1.3, 2.3, 2.5).
7. MUST: Basic was offered 5 and 6 days. Fixed: only the days that fit (design D13, spec "Basic sees the days that fit", tasks 1.1, 1.3, 2.4, 4.2, proposal "Good to know").
8. SHOULD: Back or "Change my answers" during a slow save. Fixed: a busy state (design D6, spec "a tap or Back during a slow save", task 2.5).
9. SHOULD: the page test mostly read text. Fixed: uf649 checks that no row is selected and takes a picture right after the save (task 4.2).
10. NICE: "needs no equipment" was not exact. Fixed: spec "home with no equipment".
11. NICE: a member's own weekly goal wins. Fixed: spec "Start workout 1 and Save, start later".
12. NICE: the place pictures differed from the drawing. Fixed: design D11, task 1.1.

Taken out as advised: the minutes on the plan page and the offline phone step.
Not checked by the critic, checked after it: the phone flows (design, "Phone tests that the card moves").
