# Review (goldfish-critic, fresh, 24 Dec 2026)

| Find | Answer |
|---|---|
| A1 The end-of-page check counted the two floating buttons, so it always failed | Repaired: only what stands in the page counts |
| A2 The new spec had bare "visible" checks (e2e lint) | Repaired: `see()`, or the "in-view" mark for the floating buttons |
| B1 The invite page could open part-way down after a tap from far down a list | Repaired: the page goes to its top; the test taps after a scroll of 900 px |
| B2 The quick button on Today had no proof in an online gym | The new spec taps it |
| B3 The plan said that the invite page works without internet | Corrected: it says that it needs the internet |
| C1 No test for the Hinglish words on a computer, nor for a toast | The words have a check now. The toast uses the same rule as the sheet (one selector), which is tested |
| C2 On a computer the pair does not shrink and can cover a row button until the person scrolls | Look at the pictures of Members at 1280 px; each page has free room at its end |
| C3 The check-in poster page also showed "Invite poster" | Hidden there |
| C4 Trainers and All branches were not named | Named in "Who sees what" |

"No new design" is right: one button at the place that he named, not a new screen. He sees the real pictures before the live deploy.
