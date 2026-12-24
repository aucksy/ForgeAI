# When MettleUp is down, Aakash hears it in 20 minutes, not in hours (F559, R-1228)

## Owner summary

**What is wrong today.** A free GitHub timer must look every 10 minutes if the website, the gym panel and the gym server answer. GitHub
starts it only 33 times in 7 days, in place of 1,008. The gaps are 2.7 to 9.5 hours, the middle one 5.4 hours. So an outage in the evening can go
unseen until night.

| | Today | After |
|---|---|---|
| The gym panel, the website or the gym server stops | An email from GitHub, up to 9 hours later | An email from our own server 10 to 25 minutes after it stops |
| It works again | GitHub closes its issue, hours later | One email: "MettleUp works again" |
| It stays broken | Nothing new | One reminder a day |
| It stops again on the same day | Hours later | A new email, at most one each 2 hours for each part |

**Cost:** nothing. The email uses the same free way as the WhatsApp alarm, only to your own address.
**Questions for you:** none. It needs your yes for one HQ deploy, and the free email set-up that the WhatsApp alarm needs too.

## Mentor view

Right problem: the watch exists, but its clock does not work. The better way is a clock that works: HQ runs a job every minute already.
What not to build: a paid watch service, a new server, or a status page for members. What stays: GitHub's watch, because HQ cannot tell
that HQ itself is down. My recommendation: build it now; it is small.

## Out of scope

- An alarm when HQ itself or the whole Cloudflare account is down: only GitHub's slow watch sees it (see design, Known limits).
- A red line on HQ: when the panel is down, the email is enough.

## Removed or hidden

Nothing.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: main manager, ANSWERS 23 Dec 2026, 22:34 ("outage check every 10 minutes from a Cloudflare timer, not the panel Worker"); audit list A-51
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: an email and a server job, no screen changes
Preview: no: no change in the Android app
Critic review: openspec/changes/outage-check-on-time/review.md (goldfish-critic, 23 Dec 2026 23:09: 14 finds, all answered in the plan)
