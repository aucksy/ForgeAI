# Design

New file `deploy/hq/needsMail.js`, called by `minuteJobs` in `deploy/hq/worker.js` in the minutes that end in 7, after the pop-ups.

- Counts, as HQ's "Needs you": help questions (without the one of our own phone test, "QA check: ..."), leads (`webNeeds`, Cloudflare database) and
  payments that wait (`hq_mettleup_payments_waiting`). A count that cannot be read is left out. Each call to the gym server has a limit of 10 seconds.
- New gyms: `hq_gyms` with HQ's own rule `newGymsToCheck` (14 days, not looked at, no test and no demo gym). Asked in the minutes 7 and 37, and only when an
  email may go, because it is the big list. New = younger than the newest one he was told of. Their number says nothing: test robots make about 160 gyms a
  day, and a job deletes them 4 times a day. The Log page of HQ hides this actor.
- New feedback starts no email of its own: it is "to read", and the AI answers most of it. It stands as a line in the next email.
- One KV entry `alarm/needs`: `{ told: { help, leads, payments }, gymAt, mailedAt }`. More of a kind than `told` = new. A kind that went down takes `told`
  down with it. It is written only when it changes, and before the email. When Cloudflare refuses the email, the old entry goes back 1.1 seconds later (KV
  takes one write a second), with one more try, so the next look sends it.
- No email from 22:00 to 08:00 India time, and none within 55 minutes after the last one (the looks are 10 minutes apart, so in fact an hour). Then `told` does not go up, so the next email holds it all.
- Words: the lines of HQ itself (`needsLines` in `apps/hq/public/logic.js`), new things first. Counts only: no name, no
  number, no question. Sent with `sendAlarmMail`, which can write to one address only.
- `apps/hq/public/app.js`, Needs you, card Alerts: "When HQ is closed, no alert comes to your phone yet." becomes "When HQ is closed, you get an email when
  something new comes in: at most one an hour, and none from 10 pm to 8 am."

Known limits:
- One thing answered and a new one of the same kind within the same 10 minutes gives no email; then he is in HQ at that moment.
- When he marks a feedback message as "question" in HQ, the next email counts it as a help question.
- `paymentsToCheck` (paid online, but no plan given) is not counted: online buying is off. The switch-on of it adds this count.
- It needs the free email setting in Cloudflare (the same one as the WhatsApp and outage emails). Without it nothing goes out, so that setting comes BEFORE
  the HQ deploy that shows the new words.

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| Pop-ups go first | none: they have two calls less in 6 minutes of an hour | still works: pop-ups go first (`deploy/hq/needsMail.test.mjs`, `deploy/hq/push.test.mjs`) |
| Storage line | none: not touched | still works: storage line (`deploy/hq/room.test.mjs`) |
| Needs you | none: one line of words | still works: Needs you (`apps/hq/test/logic.test.mjs`) |

## Who sees what

| Who | Sees |
|---|---|
| Aakash, HQ closed | One email with counts and a link |
| Aakash, HQ open | The sound and the pop-up as before, and the email |
| Gym owner, member, visitor | Nothing new |

## Other side

| One side | The other side |
|---|---|
| A gym or a member asks for help, a visitor asks for a demo | Aakash gets the email in 10 to 70 minutes by day, at 8 am after a night |
| Aakash answers in HQ | The person gets the answer as today; no second email for the same question |
