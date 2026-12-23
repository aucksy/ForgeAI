# Help saves every real message; only a script is stopped (F553, R-1225)

## Owner summary

| Who | Today | After |
|---|---|---|
| Members, desk and owner on one gym Wi-Fi | After 20 messages in a day from that Wi-Fi, the next person reads "Too many messages today. Try again tomorrow." The message is lost | 200 a day from one Wi-Fi, and 500 when the person has a gym key. Nobody in a real gym comes near that |
| An owner who asks "Delete our gym from MettleUp" | The same limit can refuse the request | The request carries the owner's key, so the stop for strangers does not touch it. It is saved, and no AI reads it |
| All gyms, when a script sends 1,000 messages | Help is closed for every gym for a day | The script is stopped at 2,000 a day for people without a gym key. People with a gym key go on, up to 5,000 a day |
| A stranger or a script that wants free AI answers | 20 AI answers a day for each address, up to 1,000 a day in all | 5 for one phone, 60 for one address, 300 for all in a day. After that the message is saved and the help pages answer |
| A person who does reach a limit | "Too many messages today. Try again tomorrow." | "This message was not sent, because too many came from here today. Try again tomorrow, or email contact@mettleup.fit." |

**Cost:** nothing. The worst day of AI answers for strangers falls from about $1 to about $0.30 (an estimate). **Proven:** read in the code. No real person was seen at the limit (nobody looked for it).
**It needs your yes for:** one gym panel deploy. No database change, no app release.

## Mentor view

Right problem, and small. In the launch week one gym shares one Wi-Fi, and a new member with a question is the person that we must not lose.
I push back on two parts of the first idea. First, a database change for two counters is not needed: the store that counts spoken
messages can count this too. Second, "no limit at all" is not possible: our small web database is on the free plan. It also holds the
sign-in codes and the payments, so a script that fills it would stop joins. So a hard stop stays, far away from real people, and it gives an email address.
What not to build: a puzzle to prove that you are a person, or a login before a question. My recommendation: build it now.

## Out of scope

- The limits of spoken messages (20 a phone, 60 an address): its words already say "Type your message".
- The limit of the crash reports, the demo form and the join form.
- A screen in HQ that shows these counters. The Worker's log names each stop.

## Removed or hidden

Nothing that users see.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: S1 and S2 of websites/check-web-and-data.md; the open part of R-861; ORDER.md point 5 for Websites
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: one changed sentence; no screen changes
Preview: no: no change in the Android app
Critic review: pending
