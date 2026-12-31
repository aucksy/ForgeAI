# Critic of the plan watch-no-set-number (24 Dec 2026, fresh reader, read only)

Result: 2 P1, 1 P2, 5 P3, 4 P4. All answered in the plan.

| # | P | Find | Answer |
|---|---|---|---|
| 1 | P1 | With rest "Off", or a drop set next, no rest page comes, so "Saved" never shows; two equal sets look the same and somebody can log a false set. | Taken. "Saved" stands in the last line over the boxes for 2 seconds; no other part moves. The redraw exists (`MainActivity`, 2.05 s after "Saved"). Done sleeps from the tap until the answer, and 1 second after it; that stays. N8, L71, `savedNeverShowsAfterNotSaved`; "Risk" and "What you lose" corrected. |
| 2 | P1 | The K- checks run only in `watch-feel.yml`, started by hand, and a push to `lab/` starts a phone round. | Taken. Branch `try/`, each run started by hand, `watch-feel.yml` with `part=rest` after the green wear-build (task 3.3). Cost corrected. |
| 3 | P2 | The list of red pictures is too short. | Taken. Red = 1.1 and every logging picture with a named set; the green ones are named (task 1.3). Added to the critic's green list: the two other effort pages, L43-effort and L44-effort. |
| 4 | P3 | The scripts give the watch an alert text that the phone never sends. | Taken, 5 scripts (tasks 3.1 and 3.2). No check compares the text: they look for the number of the card. |
| 5 | P3 | The work for phone apps from before watch logging helps nobody. | Dropped: old section 5, old task 2.4, old N8, `withoutSetNumber`, their pictures. The old pages stand under "Out of scope". |
| 6 | P3 | The plan does not name the older spec lines that it replaces. | Taken, task 4.2. Two more were found: `watch-weight-reps-always` line 8 and `f378-watch-rest-screen` line 69. |
| 7 | P3 | The lane must be Full. | Taken. Added: design.md 11, a fresh code review (task 3.5), build at high effort. |
| 8 | P4 | "Rest over" loses its only sign of another exercise. | Taken. "New exercise" stands there by the rule of the set page, from one shared part (`KindLine`). N7, L72. |
| 9 | P4 | The limit of the spacing is wrong. | Corrected: 111.2 and 135.4 in a box of 107, so 4.2 and 28.4 down, only with a kind line, the tip and "Set reps first" together. "Saved" changes no height: it stands in the line of 25. The last line is now always kept, also when empty, so the name does not move either. |
| 10 | P4 | L43-hold, L44 to L46 and L67 are drawn by `seen`, without the check. | Taken: the same check at the end of `seen` (task 1.2). |
| 11 | P4 | The phone's alert is also copied when alerts are refused on the watch. | Both cases stand under "Out of scope". |
| 12 | P4 | The FAIL text of K-new-exercise is missing. | Taken (task 3.1). |
