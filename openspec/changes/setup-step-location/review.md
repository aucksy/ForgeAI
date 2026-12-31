# Review of the plan by a fresh critic (30 Dec 2026, before the code)

| # | Point | Answer |
| --- | --- | --- |
| 1 | Serious: the step works only with app 0.89.0, and Google has 0.87.0. An owner would see "0 visits" and think it is broken. The news about it waits for the app on both stores. | Right. Gate line and task 3.4: not live before the app is public; MAIN decides about the iPhone. "Members need the newest MettleUp app." stands open on the card. The news line stays in the waiting list. |
| 2 | "Not now" sounds like "tomorrow", but it ends the step. | Right. The button is "Skip this step". New line: "Not at your gym now? Leave this step open and do it there." |
| 3 | The button can be missing although the server keeps the tick. | Right. D5: the mark is kept outside the state, a late mark draws the page again, and the page reads again when it is not known. |
| 4 | The kept answer can be wrong: a branch added later, a refusal that only the card hears, a slow first read, another gym. | Right, all four. D3 and D4: asked in each opening; BRANCHES is told too; a read older than a save is dropped; each answer carries its key. |
| 5 | The other device does not learn of the save. | Right. D3: asked again when the tab comes back. |
| 6 | On the last step the bar on top is gone: no way on. | Right. D6: the page itself says that the step is done and has a way back. |
| 7 | Three sentences mislead. | Right. The reason says "saves the workout" and "They allow location once."; the line about the button also names the QR poster and the desk. |
| 8 | One old browser test would be red each time, one would prove nothing, and the Hinglish test does not see the new step. | Right. All three are in task 1.2 and 1.3. |
| 9 | For an owner who had finished, the menu moves under the finger. | Right. D3: the first time ever, the step shows when he opens "Set up your gym", or at the next opening. |

# Review of the addition by a fresh critic (31 Dec 2026, during the build)

| # | Point | Answer |
| --- | --- | --- |
| 1 | Serious: a new gift limit in HQ (0231) set `changed_at`, and HQ reads a later `changed_at` as "the new app is out". The step would open too early, and it never closes again. | Right, seen in the code. 0231 is not live: the limit leaves `changed_at` now, with a database test (S16c). |
| 2 | The step can come up to 85 minutes after the tap. | Right. The times stand in S16 and in the table. |
| 3 | "Opened" was never closed: the menu could move on another page. | Right. The list and the page close it (S16b). |
| 4 | A slow HQ sounds like "no". | A yes is kept for a day in HQ. |
| 5 | The typed address /setup/location is open before the signal. | Stays: the same card is in Settings. Named as a known exception. |
| 6 | The deploy after the tap must set LOCATION_APP_OUT to "live". | In task 4.4. |
| 7 | No test for a change of only `newApp`. | Added in gymPagesOpen.test.ts. |
