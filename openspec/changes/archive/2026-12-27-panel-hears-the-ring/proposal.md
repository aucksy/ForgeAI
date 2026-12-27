# When an alert rings, the open gym panel shows the new thing at once (R-1256, his row F270)

## Owner summary

Your row F270 asks: "Admin panel refreshes every three seconds". Today the open panel looks for new members and payments every 15 seconds, for new alerts and orders every 60 seconds, and for some cards every 2 minutes. So a phone or computer can ring for "Ravi asked to join your gym online", and the page in front of the desk still does not show Ravi.

After this change the alert itself wakes the open page: when it rings, the page looks at once and shows the new thing in a few seconds. This is for each alert that rings at once: a request to join, "add me", an order, a complaint. The kinds that wait for the 11:00 summary (questions, feedback) stay as they are: the page finds them within a minute, as today.

| Who | Sees |
|---|---|
| Owner, front desk, trainer with the panel open and alerts on for that device | the new thing on the page a few seconds after the ring. The short sound of the page comes in that moment too, not up to a minute later |
| The same people with alerts off for that device | no change: 15 seconds, 60 seconds and 2 minutes |
| Owner on the demo gym | no change |
| Member | no change |
| HQ | no change |

| One side | The other side |
|---|---|
| A member asks to join, orders, or sends a complaint | the gym's device rings within about a minute, as today; the open page shows it a few seconds after the ring |

It costs nothing. You asked for "every three seconds"; this is another way to the same result, decided while you slept (the reason stands in the mentor view). It is on your morning list, and you can say no.

## Mentor view

Is it the right problem? Yes: a ring with nothing new on the page looks like a fault, and the desk taps Refresh.

Is "every 3 seconds" the right way? No, for two reasons:
- Our free Cloudflare plan runs 100,000 requests a day for all gyms together. Today that is enough for about 11 gyms (docs/designs/R-815.md). One desk that looks at its records every 3 seconds asks 14,400 times in 12 hours, not 2,880. Then the plan is full with about 5 gyms.
- On 14 Nov 2026 you asked why we had 13,806 requests in one day, and we slowed the looks down (R-522).

What this way costs: about 10 requests for each ring on each open page that somebody looks at. A gym with 40 rings a day and one desk adds 400 requests, not 11,520; with two desks 800.

What it does not do: a change by another desk that rings nowhere (a typed name, a new plan) still comes within 15 seconds.

The other way: the paid plan (5 dollars a month) and 3 seconds for everything. Not needed for a launch; open again when a gym says that 15 seconds is slow.

Recommendation: build this one.

## Agreed-behaviour lock

- 14 Nov 2026, R-522: a hidden tab asks nothing. This stays: a ring on a hidden tab makes the page look when it comes back into view.
- 23 Dec 2026, R-1189: a tap on an alert opens its page, and a half-typed form is never lost. The ring only reads lists; it opens and closes nothing.
- 14 Nov 2026, R-506: one alert shows one notice. The tag stays the same.
- R-578: a test alert says "It showed on this device" and does not start a look.

## Root cause

- What happens: the ring and the page are two separate ways to the same news, and nobody joined them.
- Stage that missed it: the other side's view. R-506 planned the alert for a closed panel and never asked what an open panel shows at that moment.
- Type: a message arrives before the thing it speaks of.
- Fix for the type: the browser test sends a real push to an open page, moves no clock, and wants the new row.

## Out of scope

The time between the member's tap and the ring (the server sends alerts once a minute), HQ's own page, the member app. Nothing that users see is removed.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: tracker row F270 (his list, 27 Nov 2026, O-25); card R-1256
Owner yes: "If most of the data issues and privacy issues and security issues, the serious ones are done, let's pick up the issues that I have shared from the backlog. Let's prioritize some of them too." (24 Dec 2026, about 20:10 IST)
Critic review: openspec/changes/panel-hears-the-ring/review.md
No new design: no screen changes; a row that is there already comes sooner
Preview: no: no change in the Android app
