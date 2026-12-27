# Code read: phone-small-faults-1
A fresh reader with no context, 28 Dec 2026, 04:31 to 04:35, on 0278b7edd (yes of the main manager, 01:47). Its question: "Can something still leave this phone that the member cannot see and cannot stop?" I checked each find in the code before I answered it.

| # | Find | Weight | Answer |
|---|---|---|---|
| 1 | "Share which machines I use" stays hidden while it is on, when the leaderboard answered earlier and the question about Busy machines gets no answer. The next answer of the gym sends the machine starts | Serious, privacy | Repaired: with no answer the switch shows while it is on, whatever the leaderboard said (gymSeesParts.ts). Tests in gymSeesParts.test.ts and gymSeesPage.test.ts. The second half of the find (a read that already runs gives no answer) needs no change of its own: it also ends in "no answer", so the switch shows |
| 2 | With no internet the line under the trainers switch says "a weekly summary"; the phone can send up to 12 months of workouts | Serious, privacy | Repaired: the short line stands only when the server said that it takes no recent workouts. Both lines are the approved ones. Test in gymSeesPage.test.ts |
| 3 | The paragraph about what the gym always sees is not on the page when only the trainers switch shows, or no switch | Middle | Repaired: it is always there |
| 4 | A plan renamed by the trainer around the app update keeps its old name for good; the words of F6c read as a promise | Small | The words of F6c say it plainly now. Accepted: the phone cannot know who gave the old name, and the member's own name must never be lost |
| 5 | Two watches, one older and one without MettleUp: the row about the older version is hidden | Small | Repaired. The page is drawn in watchPage.test.ts |
| 6 | The name switch turned off while the demo is loaded: the mark "the gym has not heard" is cleared, and nothing is sent | Rare, older than this change | Not in this change. With the demo loaded the phone sends no numbers to the leaderboard, so a name that is on there stays there until the demo is gone. The first push after the demo carries the switch as it stands then (leaderboardPush.ts). The mark only decides whether that push waits up to 10 minutes. It is on the list for the next small change (R-1278) |

No find: the photo copy, the demo in files, the gym widget, the rep range, the hidden exercises. The reader did not open Android's settings page behind "Battery".

## The same reader on the repairs (80b0ed9a9 to 33768d781)
Finds 1, 2, 3 and 5 are closed; no serious find. Four small points: the words of F6c were too wide (corrected); F7c now names the Settings line too; two caption tests could end before the answer came (they wait for it now); my answer to find 6 was too wide (corrected). Accepted: at a gym with no Busy machines the switch can show for one visit, when the page opens during another read; its words ("If your gym turns on Busy machines") stay true.

## Weak tests
The reader named tests that only read the source text (tapsAndWords.test.ts, parts of watchInstall.test.ts and phase4Plans.test.ts). The page "Your watch" is drawn now. The taps of the others are in the phone run of task 3.3.

