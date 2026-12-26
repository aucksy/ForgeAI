# Design

## Server: `deploy/panel/phoneInbound.js`, `status()`

Before: the first question after "verified" got the proof, and the row was emptied in the same step. A lost answer was lost for good.

Now: the first question makes the proof and puts `{proof, expiresAt}` in the box of the row, encrypted with the same key way as the number. A question within `AGAIN_MS` (2 minutes) after that gets the same proof. A later question empties the box and gets "verified" with no proof, as before. Two questions at the same moment: the `proof_at IS NULL` rule of the UPDATE lets one win; the other reads the row again and gets the same proof.

`emptyGivenProofs()` runs in the 10-minute job of `worker.js`, so a proof that nobody asks for again does not wait for the daily clean-up. The same job empties a verified number that nobody comes back for, 5 minutes after the end of its code (`LATE_MS`). Before, such a number stayed locked in our store for 2 days.

Who could misuse it: a person needs the id (a random UUID that only the page or app that started it knows). With that id they could get the proof before too. No database change: the column is there.

The proof is bound to the id of that one check, never to the number. A stranger who types the same number gets an own id, and that check waits for its own message (negative test in `deploy/panel/phoneInbound.test.mjs`).

Who asks the same server part (so a lost answer is repaired there too): the gym's join page; the gym panel's "Forgot PIN" and "Set up a new gym"; the member app's "Find your gym" (number), phone sign-in on the first screens, and phone backup in Settings.

## Page: `apps/dashboard/public/join-online.html`

- `check()`: an answer about an older id is thrown away. Questions still go every 2.5 seconds, also when one gets no answer: a lost answer must not hold the page up. (First built with one question at a time; taken out: it made the wait longer after a lost answer, and the server part makes it needless.)
- `check()` does not ask while the page is hidden (WhatsApp in front): a phone can stop the page in the middle and lose the answer. It asks when the page is back, as the gym panel does.
- `check()` asks one more time when the 10 minutes are over, and says "Time ran out" only when that answer is not good or does not come in 5 seconds. After "Time ran out" a late answer changes nothing, only a good one does.
- `V_TOO_MANY`: new words, English and Hindi, true for the hour limit and for the day limit.
- `goStep(1)` and Next on step 1 draw the verify part again, so the tick follows the truth. Next then says "Please verify your number with WhatsApp again." when it had worked before.
- A page that the phone loads new after the 10 minutes also asks one more time, up to 5 minutes after the end of the code.
- `render()`: no plan and no free trial shows the card "closed", and forgets the person, as for a paused gym (R-1226). Also when a send got no answer before (R-946): the gym has nothing to pick any more, so the form could not go again; the desk is the way. A person who has already sent the form still sees "sent" (that test is before it).

## Words elsewhere

- `apps/dashboard/public/member-site/index.html`, the two notes for iPhone: new words, English and Hindi, and a link to `app.mettleup.fit/app`, which sends an iPhone to TestFlight now and to the App Store later. The line "iPhone and Apple Watch, coming soon" stays: it is true. (The words before were an order of the main chat of 24 Dec 2026, changed by it on 26 Dec 2026, 09:39.)
- `join-online.html`: 6 pixels less room at the sides of the three gender boxes, so "Female" fits at 360 wide.
- `selfJoinDesc` (link preview): the same sentence as the card for a gym with nothing to pick.
- Privacy notice, English and Hindi, section 4D: the locked number stays at most 30 minutes after the verification.

## Risks

| Risk | Answer |
|---|---|
| New page with the old server, or the old page with the new server | both work: the server only gives more, and the page asks as before |
| The gym takes its last plan away while a person is on step 2 | as before: "NO_PLANS" beside the plans |
| Way back | the panel version before; no data to repair |
