# Help saves every real message; only a script is stopped (F553, R-1225)

## Owner summary

| Who | Today | After |
|---|---|---|
| Members, desk and owner on one gym Wi-Fi | After 20 messages in a day from that Wi-Fi, the next person reads "Too many messages today. Try again tomorrow." The message is lost | 100 a day from one Wi-Fi, as for the join form |
| A new person, on a day when a script sends hundreds of messages | At 1,000 messages Help is closed for everybody until the next day | From 800 on, each address can still send its first 3 messages. At 1,000 it closes, as today |
| An owner who asks "Delete our gym from MettleUp" | The same limits can refuse the request | It has its own small limit (3 a day from one address), and a busy day does not stop it. No AI reads it |
| A stranger or a script that wants free AI answers | 20 AI answers a day for each address, 1,000 a day in all | 5 for one phone, 60 for one address, 300 in all. After that the message is saved, and the help pages answer |
| A person who does reach a limit | "Too many messages today. Try again tomorrow." | "This message was not sent, because too many came from here today. Try again tomorrow, or email contact@mettleup.fit." |

**Cost:** nothing. **Proven:** read in the code. Nobody looked if a real person was ever stopped.
**It needs your yes for:** one gym panel deploy. No database change, no app release, no HQ deploy.

## Mentor view

Right problem, and small. In the launch week one gym shares one Wi-Fi, and a new member with a question is the person that we must not lose.
My first plan also raised the limit for all messages together. The critic showed why that is wrong: the same free database holds the sign-in
codes and the payments, and more rows there could stop joins. So the limit for all stays at 1,000. What not to build: a puzzle to prove that
you are a person, or a sign-in before a question. My recommendation: build this small part now.

## Out of scope

- The limits of spoken messages (20 a phone, 60 an address): its words already say "Type your message".
- The limit of the crash reports, the demo form and the join form.
- A screen in HQ that shows these counters. The Worker's log names each stop.
- A demo gym's key gets AI answers as a real gym does (as today). The 1,000 messages a day hold the cost to about $1 a day.
- HQ reads the whole message table each minute while its page is open. Own row (F554): a bigger table could use up the free reads of a day.
- A limit in front of the Worker (Cloudflare rate limit) against thousands of tries: after the launch, with F554.

## Removed or hidden

Nothing that users see.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: S1 and S2 of websites/check-web-and-data.md; the open part of R-861; ORDER.md point 5 for Websites
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: one changed sentence; no screen changes
Preview: no: no change in the Android app
Critic review: 12 finds of 23 Dec answered in review.md; the plan was made smaller (no gym key, no new counters, the limit for all stays)
