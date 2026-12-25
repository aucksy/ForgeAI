# The data agreement, the terms and the privacy notice name who can reach the records (R-1252)

## Owner summary
Words only. One new version of the gym agreement, 24 Dec 2026, holds all open legal corrections, so each owner is asked once and not many times.

My view: do it now, while few gyms use MettleUp. All corrections go together. Nothing about the app itself changes.

What changes in the words:
- **Support access.** Our support pages open the records only in a window: the owner opens it for 1 hour, or we open it in an emergency, with the reason and an alert.
- **Work on our servers.** The person who runs our servers can reach the database itself, to read or change records, only for repairs, for safety, because the law asks for it, or because the gym asks us. This work is not in the list in the admin app.
- **The download.** It holds members, plans, memberships, payments, check-ins, enquiries and expenses. For the rest, the owner asks us; we call the gym's number to confirm, and send the records within 30 days. The same words now stand on the refund page, the about page, the website and the download button.
- **Smaller lines.** Totals that we see, alerts in a staff browser, Gemini for our help replies, what goes with an AI Assistant request, where backup copies are kept, the consent of a parent or lawful guardian for a person under 18, what we keep after a gym is deleted, and each way a member can sign in.
- **Privacy notice.** The same words about work on our servers, what happens when a member is under 18, how long we keep our own log of work on the database, and the request "Ask MettleUp to call me" (kept 30 days).

The card that an owner reads:
- Before: "We updated the MettleUp data agreement on 12 Dec 2026: it now names every AI company that sees your records. Please read it and accept the new version. ..."
- After: "We updated the MettleUp terms and the data agreement on 24 Dec 2026. They correct two things: who can reach your gym's records for work on our servers, and which records you can download. Please read them and accept the new version. Each page has a short "What changed" line near the bottom. Your staff are not asked."

| Who | Sees |
|---|---|
| Owner who accepted an earlier version | the card "Before you go on" once, with what the new version is about; then the admin app as before |
| Owner of a new gym | the same tick box at "Create my gym"; the new version is kept |
| Second owner, or another branch of the same business | nothing more, after one owner accepted |
| Owner without internet | the admin app opens; the card comes the next time it opens with internet |
| Desk staff, trainer | no card; their work goes on, also before the owner accepted |
| Demo gym, gym in one browser only | no card |
| Member | no question in the app; the notice has the new words for gyms |
| HQ | no new screen |

| One side | The other side | How told, how fast |
|---|---|---|
| MettleUp puts the new version live | every owner is asked once | the card, the next time the owner opens the admin app; and one line in "What's new" |
| An owner accepts | the gym's record holds the version, the name and the time | at once; Settings, "Sign-in & data" shows the date and version |
| An owner asks for records that the download does not hold | MettleUp calls the gym's number, then sends them | within 30 days, to the address that the owner confirms on the call |
| A member confirms in the app that they are under 18 | the gym is not told by the app; the notice says so | none |
| An owner asks for a call | HQ shows it first in "Needs you" | as today |

Questions: none.

## Mentor view
This is the right problem: a gym trusts us with its members' names and numbers, so the agreement must be exact. It fixes the family: the three pages were read in full. The agreement was compared with the code and with the list of data flows; the notice and the terms mostly with that list, and with the code where a sentence was in doubt. The cost is one tick for each owner. We do not promise a list of the work on our servers: that list waits for R-1262 and comes in its own change. We do not ask members again, because nothing in what the member app collects or shares changed.

A second need, not in this change: a download that holds every kind of record. Until then we send the rest by hand.

## Agreed behaviour
- One new version for all open words; no second question soon after (`docs/designs/R-631.md`, section 3c).
- Staff are never asked (R-445, D3). A desk without internet is never stopped (tracker #38).
- The words agree with the card "MettleUp access" of R-1250.
- The tick box line keeps its words, in English and Hinglish (11 Nov 2026).

## Out of scope
Deploys, database steps on the live server, the card "MettleUp access" (R-1250), features that are switched off (the receipt link, online payments, gym web pages), and the other parts of R-865.

Nothing that people see goes away.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: tracker card R-1252; the legal words named in R-1250 and R-865
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list" (23 Dec 2026, 17:23 IST)
Goes live with or after: R-1254 (payments to MettleUp are kept after a gym is deleted)
Live: the database step 0200 and the panel deploy each wait for the owner's own yes (tasks.md, part 2)
Critic review: openspec/changes/agreement-says-who-can-reach-records/review.md (a fresh critic, 24 Dec 2026: 14 finds, all answered)
No new design: words only
Preview: no: no change in the Android app
