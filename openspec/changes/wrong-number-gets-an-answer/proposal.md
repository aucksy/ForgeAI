## Owner summary
**What changes:** a person types one number in the app, but the WhatsApp on that phone has another number. Today WhatsApp stays silent, and he thinks that MettleUp is broken. Now WhatsApp answers one time: this WhatsApp has a different number, start again with this number if the gym has it, or send the message from the other one.
**Who gets it:** everybody at once, also phones with app 0.86.0 and 0.87.0. No app update is needed.
**Cost:** nothing. The answer is free today: the person wrote to us first (server log of 24 Dec 2026: Meta delivered such an answer, billable = false). It goes live with a gym panel, after the owner's yes.

## Mentor view
Good. The owner himself was caught by this on 27 Dec 2026. Many phones have two WhatsApps. The screen of the app gets better words in 0.88.0 (F590); this answer helps before that.

## Why
27 Dec 2026, 10:31: three messages came from another number than the typed one. The server saw it, but sent nothing back.

## Root cause
The silence was a choice of 8 Nov 2026 ("that phone is not the person who is waiting"). In real life it mostly IS the person who is waiting, with a second number. No test asked what the person sees.

## What Changes
- One answer for each try, for all four uses (new PIN, new gym, app, join page). The second to fifth wrong message get no answer.
- The answer never shows the typed number or any digit of it.
- The newest message decides what the page says: after a wrong number, the old hint "no code in your message" goes away; after a changed message from the typed number, "another number" goes away.
- The app answer asks for the number that the gym has: another number would open no gym.
- Each answer says: if you did not start this yourself, do not send the message again.

| Who sees what | |
|---|---|
| Person with two WhatsApp numbers | one answer in WhatsApp that says what to do |
| Person who got a code from a stranger and sent it | the same answer, which says not to send it again; nothing opens |
| Person who sends from the right number | no change |

| Other side | |
|---|---|
| Gym, HQ | nothing new; the number of wrong messages is counted as before |

## Impact
`deploy/panel/phoneInbound.js` and its test. Still works: the right number after a wrong one, five wrong messages end the try, a changed message gets its help line, Meta refuses the answer.

## Later: WhatsApp user names (own change, not in this one)
**Fact (Meta's page on business-scoped user ids, read 27 Dec 2026):** when a person has a user name and had no contact with us for 30 days, Meta leaves the phone number out. That is every new member with a user name. The message then has `from_user_id` and no `from`.
**Today:** our server drops such a message, and the app waits 10 minutes in silence. In the last 7 days it came 0 times.
**Plan, no app update needed:**
1. Read the code from such a message. Count it as its own kind, never as "a different number".
2. Answer to the user id (field `recipient`) with Meta's button "share my number" (`request_contact_info`). The share puts the person in our contact book at Meta, so the next message has the number.
3. Verify only on a message that has `from`. A shared contact alone never verifies: Meta does not promise that it is the person's own number. So the answer after the share says: "Thank you. Now send your message with the code one more time."
4. The app reads a new hint `no_number` and says its own true words: "WhatsApp did not send us your number."
**Before the build:** try steps 2 and 3 with one real WhatsApp that has a user name (needs a person with such a phone), because Meta's page does not promise when the number comes back.
