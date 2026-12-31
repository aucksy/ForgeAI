# Design: second-tap-stays

## Decisions

| # | Decision | Why | Not chosen |
|---|---|---|---|
| D1 | One shield around the pages in the root layout, fed by the clock that a pop-up sets when it closes (`useCountsAsSheet`). | Lists, questions and notices are covered at one time, also new ones: a test already holds that a new pop-up uses that clock. Five full-screen ones do not count (gym opening, merge picker, photo viewer, photo compare, watch update) and stay as they are. | A guard on the workout rows of Profile only (the next page has the same fault). |
| D2 | The shield is `onStartShouldSetResponderCapture` on a plain view: it answers true while a pop-up is leaving, so no button behind gets the tap. | No new package, no picture change. A swipe that starts in that moment stops too (critic 2); the pop-up still slides away then. | `pointerEvents="none"` for 400 ms (draws the whole app two more times for each pop-up). |
| D3 | 300 ms after the closing, the time that `sheetWaitNow()` already uses. | The list needs about 260 ms to slide away. The second of two quick taps comes after about 100 ms. | 400 ms (a quick swipe right after a pop-up feels dead). |
| D4 | The shield stays when the next pop-up opens in that time. | The next one opens 260 ms after the first and still slides up; the tap would reach the page behind (critic 3). | Off while another one is open. |
| D5 | `ToggleRow` asks the same clock. | A switch is a part of the phone and flips by itself (critic 1). | Each page on its own. |

## Who sees what

| Person and state | What they see |
|---|---|
| Member, one tap on a row of a pop-up | As today |
| Member, two quick taps on a row | The row does its work one time; the page behind stays as it was |
| Member, taps or swipes more than 0.3 seconds after the pop-up closed | It works, also the rest timer, the set ticks and Finish |
| Member, taps or swipes sooner | Nothing happens; the next one works |
| Member, a second pop-up opens after the first | Each tap in it works |
| Gym staff, HQ | Nothing changes; no server part |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| Root layout around the pages | Each page of the app, rest timer, set ticks | still works: a page with no pop-up (each page, the rest timer and the set ticks take taps as before) | tapShield.test.ts; the whole phone round |
| Pop-ups drawn inside a page | Lists, pick sheets | still works: a second pop-up after the first (lists and pick sheets) | tapShield.test.ts; phone round |
| Hosts beside the pages | Questions, location sheet, feedback button, saving banner | still works: the question after a pop-up; the location sheet, the feedback button and the saving banner stand outside the shield | phone part UH: "Delete workout", then "Delete this workout?" takes the tap |
| `ToggleRow` | Settings switches | still works: a page with no pop-up (settings switches flip as before) | tapShield.test.ts; phone round |
