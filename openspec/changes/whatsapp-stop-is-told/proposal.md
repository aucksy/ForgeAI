# When WhatsApp stops, Aakash gets an email (F551, R-1223)

## Owner summary

**What is wrong today.** Each new member and each owner who forgot the PIN verifies with WhatsApp. When WhatsApp messages stop to reach our
server, nobody is told. New members stand at the desk and cannot join, and you hear it from a gym.

| | Today | After |
|---|---|---|
| WhatsApp stops | Only a line in a log that nobody reads | An email to you 20 to 30 minutes after 5 people tried with no answer, and a red line on HQ |
| It works again | Nothing | One email: "WhatsApp works again" |
| It stays broken | Nothing | One reminder email a day |

**Cost:** nothing. The email goes out from our own server, only to your own address, never by WhatsApp.
**Questions for you:** none. It needs your yes for one panel deploy, one HQ deploy and one free setting in Cloudflare (mettleup.fit may send email).

## Mentor view

Right problem: verifying with WhatsApp is the one door that every new member must pass, and it depends on another company. The better way
is to watch real people (some started, no message came), because our key can be good while messages still do not come. What not to
build: SMS as a second door, a paid alarm service, or a test message each hour (it costs money and Meta can block us for it).
My recommendation: build it now; it is small.

## Out of scope

- A second way to verify when WhatsApp is down: a bigger question, on the list for the main manager.
- Alarms for other parts (batch C in websites/check-server-A3.md). This change makes the email part so that they can use it.

## Removed or hidden

Nothing.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find (audit list, D-31 and A-03)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: HQ gets one more red line in the place and form of the read log's line; no new screen
Preview: no: no change in the Android app
Critic review: 23 Dec 2026, goldfish-critic, 14 finds, all answered in review.md and in this plan
