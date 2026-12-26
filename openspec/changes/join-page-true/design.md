# Design

## Server: `deploy/panel/phoneInbound.js`, `status()`

Before: the first question after "verified" got the proof, and the row was emptied in the same step. A lost answer was lost for good.

Now: the first question makes the proof and puts `{proof, expiresAt}` in the box of the row, encrypted with the same key way as the number. A question within `AGAIN_MS` (2 minutes) after that gets the same proof. A later question empties the box and gets "verified" with no proof, as before. Two questions at the same moment: the `proof_at IS NULL` rule of the UPDATE lets one win; the other reads the row again and gets the same proof.

`emptyGivenProofs()` runs in the 10-minute job of `worker.js`, so a proof that nobody asks for again does not wait for the daily clean-up.

Who could misuse it: a person needs the id (a random UUID that only the page or app that started it knows). With that id they could get the proof before too. No database change: the column is there.

## Page: `apps/dashboard/public/join-online.html`

- `check()`: an answer about an older id is thrown away. Questions still go every 2.5 seconds, also when one gets no answer: a lost answer must not hold the page up. (First built with one question at a time; taken out: it made the wait longer after a lost answer, and the server part makes it needless.)
- `V_TOO_MANY`: new words, English and Hindi. The panel says the same for the same limit.
- `goStep(1)` and Next on step 1 draw the verify part again, so the tick follows the truth.
- `render()`: no plan and no free trial shows the card "closed", and forgets the person, as for a paused gym (R-1226). A person who has already sent the form still sees "sent" (that test is before it).

## Risks

| Risk | Answer |
|---|---|
| New page with the old server, or the old page with the new server | both work: the server only gives more, and the page asks as before |
| The gym takes its last plan away while a person is on step 2 | as before: "NO_PLANS" beside the plans |
| Way back | the panel version before; no data to repair |
