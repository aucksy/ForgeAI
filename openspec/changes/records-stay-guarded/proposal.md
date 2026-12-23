# The owner is told when MettleUp opens the gym's records, and the backup holds no PIN (F552, R-1224)

## Owner summary

| Who | Today | After |
|---|---|---|
| A gym owner, when MettleUp opens the gym's records in an emergency | No message. The owner finds it only in the list "MettleUp access" | An alert at once, on the phone and in the bell: who, how long, where to see it |
| A gym owner who reads "MettleUp access" | "only when you let them". That is not true: HQ can open the records for up to 60 minutes | The true words |
| Somebody who gets hold of one nightly backup file | They can work out each staff PIN, and they have the key that proves a phone number | No PIN, no sign-in code and no such key is in the file |
| Us, after a disaster and a restore | PINs come back | Each owner and desk person signs in with WhatsApp and makes a new PIN. Written in the restore steps |

**Cost:** nothing. **Proven:** read in the code of the live server functions. No sign that a backup file was ever opened by a stranger.
**Questions for you:** none. It needs your yes for one database change (0179), one gym panel deploy and one HQ deploy.

## Mentor view

Right problem: this is trust. One gym owner who finds a silent look tells ten others. The better way for the backup is to leave the
secrets out, not to lock the file: a lock needs a key that you must keep for years, and with a lost key no backup opens. What not
to build: a second approval for each look, or an email for each look (the alert and the list are enough). My recommendation:
build it now, small.

## Out of scope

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
Critic review: pending
