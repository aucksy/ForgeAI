# Design

## A. Failed jobs on the gym server (F567)

- `supabase/migrations/0191_failed_alerts.sql`: table `server_faults` (time, name of the function, 5-letter error code; no gym, no person, no words of the
  error). 30 days (`keep_rules`). RLS on, no rights for anyone.
- `_fault(name, code)`: writes one row, never raises, at most 200 rows an hour for each function. A new row each time and no counter: two people who save at the same time never
  wait for each other.
- The file itself puts the call in front of each `raise warning` (43 functions in the files on 24 Dec), from what each function is on that day. So no old body comes back. One
  is left out: `hq_door_punch_purge` says "busy, next time". The same for "busy" in `_alert_joined_words`.
- The test goes red when a later file replaces one of these functions without the call, and says which line to write.
- `hq_system` (HQ asks it once an hour, `deploy/hq/room.js`) also answers `faults`: { day, last, week }. HQ keeps it in the same KV record. Before 0191 the
  part is missing, and HQ shows nothing.

## B. Pop-ups that do not leave (F568)

- New file `deploy/hq/pushHealth.js`. After each run (every minute, and the one that a message starts at once) it looks at the answer of `runPush`: the key is missing or broken (`key`), Google gives no
  pass (`google`), Google takes the key but sends nothing (`refused`; `push.js` now says so in its answer).
- One KV entry `alarm/push` { since, why, times, bad }, written only on a change and at most every 5 minutes. Told when bad runs are 10 minutes apart with no good
  one between; `refused` after the second time, because one refusal can be chance.
- Good is a pop-up that left, or a new pass from Google. A run with an old pass says nothing. `refused` ends only when a pop-up really left.
- When the every-minute job itself stops, the storage line gets old and GitHub's watch emails him (R-1187). Nothing new for that.

## C. How he is told

- HQ, "Needs you": two new lines (`faultLines`, `pushDownLines` in `apps/hq/public/logic.js`), each with the words to tell Claude. The failed-jobs line goes away 48 hours after the last one.
- HQ, "System": a card with the names and counts of 7 days, only when there are any.
- Email: `needsMail.js` (R-1233). Failed jobs: at most one email a day. Pop-ups: one each time it starts. None from 10 pm to 8 am.

Known limits:
- HQ asks once an hour, so he mostly hears of a failed job in about an hour by day; another email just before can add an hour.
- The red line about pop-ups can stand up to 55 minutes after the repair when no pop-up is due.
- A failure inside a job that is itself undone (the whole save failed) leaves no row; then the person saw the error.
- The nightly clean-up and the online-pay feeds keep their own error lists; they are not part of this.

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| A payment, an order, a message or a join is saved | none: also when the alert fails | still works: the save goes through (`supabase/tests/0191_failed_alerts.sql`, check 3) |
| Bell alerts and pop-ups | none: the same words, the same people | still works: alerts come as before (`supabase/tests/0075_gym_alerts.sql`, `supabase/tests/0054_member_alerts.sql`, `deploy/hq/push.test.mjs`) |
| Storage line | none: the same call holds one part more | still works: storage line (`deploy/hq/room.test.mjs`) |
| Email when somebody waits | none: two more reasons for an email | still works: help question email (`deploy/hq/needsMail.test.mjs`) |

## Who sees what

| Who | Sees |
|---|---|
| Aakash | A line in HQ, the names on "System", one email |
| Gym owner, desk, trainer, member | Nothing new |

## Other side

| One side | The other side |
|---|---|
| A member pays or joins, and the alert to the gym fails | The gym has the payment or the member in its lists as before; Aakash mostly hears of the failed alert in about an hour by day |
| Google refuses our key | Members get the news when the phone looks by itself (about 15 minutes); Aakash mostly gets the email in 10 to 25 minutes by day |
