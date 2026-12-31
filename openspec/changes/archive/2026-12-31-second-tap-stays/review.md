# Review: second-tap-stays

goldfish-critic, 30 Dec 2026 (fresh, read-only): 1 A, 3 B, 3 C. "The repair does stop the TF-612 tap."

| # | Grade | Find | Answer |
|---|---|---|---|
| 1 | A | An on/off switch flips by itself and gets past the shield. | Fixed: ToggleRow asks the clock (D5). The two switches that are no settings row (join page, gym talks) have no list above them that closes over them; left. |
| 2 | B | The shield also stops a swipe. | Fixed: 300 ms in place of 400 (the pop-up still slides away), and the plan says so (D2, D3). |
| 3 | B | The shield ended too early when the next pop-up opened. | Fixed: it no longer looks at other open pop-ups (D4). |
| 4 | B | Five full-screen pop-ups do not use the clock. | The spec names what is covered. No list closes over a button there. |
| 5 | C | Welcome and restore pages have no shield. | The spec leaves them out. |
| 6 | C | A very fast real tap is lost. | In "Who sees what". |
| 7 | C | Only one phone test makes a real double tap, on Android. | Accepted: the same shared code; the iPhone round runs the same pages. This file is the saved review. |
