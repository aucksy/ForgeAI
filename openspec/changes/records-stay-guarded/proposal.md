# The owner is told when MettleUp opens the gym's records, and the backup holds no PIN (F552, R-1224)

## Owner summary

| Who | Today | After |
|---|---|---|
| A gym owner, when MettleUp opens the gym's records in an emergency | No message. The owner finds it only in the list "MettleUp access" | An alert at once in the bell, and a pop-up where alerts are on. It names the gym and the minutes. Owners of a group see it in each branch |
| A gym owner who reads "MettleUp access", our home page or the agreement | "only when you let them". That is not true: HQ can open the records for up to 60 minutes | The true words, the same in all three places |
| Somebody who gets hold of one nightly backup file | They can work out each staff PIN, and they have the key that proves any phone number | No PIN, no sign-in code, no open sign-in. The key in the file can no longer prove a number (after step 2) |
| Us, after a disaster and a restore | PINs and sign-ins come back | Each owner and desk person signs in with WhatsApp and makes a new PIN. Members keep their accounts and workouts |

**Cost:** nothing. **Proven:** read in the code of the live server functions. No sign that a stranger ever opened a backup file.
**It needs your yes for:** one database change (0179), one gym panel deploy, one HQ deploy. **Step 2, only you, 2 minutes:** one new
key, put in two places. Until then the old key works as today, so nothing waits for it.

## Mentor view

Right problem: this is trust. One gym owner who finds a silent look tells ten others. For the backup: leave the secrets out, do not
lock the file. A lock needs a key that you must keep for years; with a lost key no backup opens. The first plan was wrong in one
point: it also left out the key that finds each member's account, and a restore would then give every phone member an empty account.
Now that key stays in the file, and it can only find an account; a second, new key proves the numbers. What not to build: a second
approval for each look, or an email for each look. My recommendation: build it now, small.

## Out of scope

- A look straight in the database (0097 `direct`) is not on the owner's card. Our rule forbids it for real gyms. The words say only what the
  card shows. Own row, after the launch.
- HQ does not show how many devices of the owner have alerts on: the bell always has the line.
- A lock on the whole backup file: needs a key that Aakash keeps. Own line on the yes list, after the launch.
- A record of who opened a backup file: the store gives none on this plan.
- Support access that the owner opens: the owner did it, so no alert.

## Removed or hidden

Nothing that users see.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: audit list FN-L3-server-database-2-01, FN-B-alerts-server-database-1-a-01, FN-A5-server-database-1-3-01 (group P0 of ORDER.md)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: one more line in the bell that exists, and corrected words on one card
Preview: no: no change in the Android app
Critic review: 13 finds of 23 Dec answered in review.md; second look pending
