# An open desk asks our own server much less (change id: fewer-calls-from-a-desk, card R-1264)

Built on b63455f46 (the panel of 27 Dec 2026). Read against commit 3b841ea36 (25 Dec 2026). No test and no build was run, and nothing live was read. The numbers are sums from the code, not a measurement. Cloudflare's documents were read on 25 Dec 2026.

## Mentor view

- **Right problem: yes, and it is nearer than we said.** The check said 27 to 90 open desks. That check counted a look once a minute. It did not count the look at the records every 15 seconds, nor the look for "a new PIN waits" every 30 seconds, which is new since 24 December. With them, **about 9 desks** that show the Today page for 14 hours fill the day. With members in the app it is about 4 gyms of 300 members. Cloudflare measured 3,154 requests between 05:30 and 06:42 on 25 December, with 2 real gyms: about 2,630 an hour. If every hour were like that, a day has 63,000 of the 100,000. Which part comes from open panels is not known yet; we read it before the build (task 0.5), and stop when it is small.
- **The usual answer is wrong here.** The older plan (R-815) made each look slower. That costs the desk seconds and still leaves about 2,300 requests a day for each desk.
- **Better: the repeated looks do not need our Cloudflare server at all.** It only passes them on to the gym server. The panel already knows the direct way and uses it for 10 minutes when our own address fails. This plan turns the order round for the looks that repeat: direct first, our address when direct does not answer. The desk loses no second.
- **We keep what the owner wanted from our own address (R-40).** When a network in India blocks the gym server's address, the panel goes back to our address by itself, in the same look: after 4 seconds when nothing comes, after 8 seconds when only half an answer comes. It tries the direct way again after 10 minutes, then once an hour. A payment does not wait for these tests.
- **The limit day also becomes softer.** Today the panel already sends a payment or a check-in again by itself, and it goes through. But an answer to a member, an order or an offer fails the first time, and a panel that is opened new shows an error. After this change these go through too, and a desk that opened the panel before still opens it.
- **What not to build now:** one joined "look" function on the gym server (needs a database file; saves nothing more on Cloudflare after this change), a slower pace, a second Cloudflare account.
- **What this does not solve:** the member app. After this change it is the largest part (about 6,000 a day for a gym of 300 members). The same turn is planned for it as a linked change in the next app release (design, D5). The website, the join pages, the AI Assistant and online payments also still stop on a limit day. Only the paid plan ends that. The gym server (Supabase) has its own free limits; it gets as many looks as today, so this change does not help there.
- **My recommendation:** build it now. It does not replace the paid plan; it gives time.

## Owner summary

**What goes wrong today.** All our gyms, members and pages share 100,000 free requests a day. It starts again at 05:30 in the morning. One open panel uses about 727 an hour, because it asks "anything new?" again and again through our server.

| No | Today | After |
| --- | --- | --- |
| 1 | An open panel sends every "anything new?" through our own server: about 680 an hour | The panel asks the gym server directly. Our server is the second way, used by itself when the direct way does not answer |
| 2 | The panel asks for online renewal payments every 2 minutes, also when the gym takes no online payments. It asks which features are on every 5 minutes, also when nobody looks at the page | It asks for payments only in a gym that has them on. It asks for features once an hour, and only while somebody looks |
| 3 | On the day the free requests run out, payments and check-ins still go through, but an answer to a member or an order fails the first time, and a panel that is opened new shows an error page | All of these go through on the direct way at once. A phone or computer that opened the panel before opens it. The AI Assistant and online payments still wait for the next day |
| 4 | Icons and small files of the panel count as requests | They do not count |

**The sum for one gym with 300 members, a day.**

| Part | Today | After this change | After the app change too |
| --- | --- | --- | --- |
| 3 open devices (one in view for 14 hours, one 4 hours, one 1 hour) | about 14,700 | about 600 | about 600 |
| 3 open devices, all in view for 14 hours (the worst case) | about 31,100 | about 730 | about 730 |
| 300 members, 120 of them open the app that day | about 6,000 | about 6,000 | about 1,200 (a guess) |
| Gyms like this that fit into the free plan of Cloudflare (sums, not a measurement; the gym server's own limits are not in it) | 4 | 14 | about 50 |

**You will notice.** Nothing on the screen. No word changes and nothing is taken away. When MettleUp switches a feature on for all gyms, an open panel shows it within 75 minutes, not 5. A reload shows it at once. A panel that stays open during the update works as before, and saves requests only after it is loaded new; so the number falls over some days.

**Cost.** Rs 0. No database file, no app release. One panel deploy, on your yes.

**Questions for you.** None in this plan. The paid plan (5 US dollars a month) is asked separately.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner, front desk, trainer | The same panel, at the same speed | Work on a limit day too, on a device that had the panel open before (not the AI Assistant, not online payments) |
| Person who opens the panel for the first time on a limit day | An error page, as today | Try again after 05:30 |
| Member | Nothing new; the gym's answer comes as fast as today | As today |
| HQ | Fewer requests in the weekly count | Nothing new |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A member asks, orders or joins | The desk | The alert, and the open page looks at once (R-1256) | In seconds, as today; else at the next look, within 60 seconds, as today |
| Another device of the gym saves | Every open panel | The look at the records | Within 15 seconds, as today |
| The desk answers | The member | Phone message, sent at once; this save still goes through our server | As today. On a limit day the message leaves with HQ's timer, not at once |

## Agreed behaviour (lock)

- R-40, 22 Oct 2026: a block of the gym server's address in India must not stop the desk. Kept: requirement "A block does not stop the desk".
- R-55: a save or a payment is never sent two times when its answer is not known. Kept: only the looks in the list of D1, and a request that Cloudflare refused before it reached us, are sent again. A payment has a push id beside that, so the gym server never saves it two times.
- R-522, 14 Nov 2026 ("why 13,806 Cloudflare requests in a day"): a hidden page asks nothing. Kept, and repaired for one look that still asked.
- R-1256, 27 Nov 2026: the open page looks at once when an alert comes in. Kept.
- R-1202: the line "MettleUp was updated". Kept as it is.

## Root cause

- **What was missed:** the limit was counted from one look (once a minute). The stage "impact map" had no place where all repeated looks are added up, so R-1188 added 120 looks an hour and nobody saw it. Gap type: a shared limit with no count.
- **Repair of the stage:** a test that holds the list of all repeated looks with their number (tasks 1.6). A new look that is not in the list, or a sum over the limit, makes the test red.

## Out of scope

The member app (linked change, D5), HQ's own page, our own checks (about 5,000 a day in total, no growth with gyms), the older phone timers of R-815, the paid plan, one-time reads when a page opens.

R-815 stays "waiting" for its phone part. Its parts "Needs you, orders and records slower" and "plain files" are replaced by this change; write that line on the R-815 card in task 6.4.

## Linked changes, in order

1. fewer-calls-from-a-desk (this one): panel and our Cloudflare server, one deploy.
2. fewer-calls-from-a-phone: the same turn in the member app, Android and iPhone in one release, after 7 clean days of number 1 (design, D5).

## Gate

Lane: Full (an automatic timer on every page, and the way of every read)
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find (R-1264, audit FN-L8-panel-logic-2-01 and FN-L8-server-panel-worker-01)
Critic review: done 25 Dec 2026 by a fresh critic, review.md; the plan is changed for each find
No new design: no screen and no word changes
Preview: no
Owner yes: "I think the calls are higher because we are doing too much work, but with only one gem in the beginning, or even bunch of gems later down the line, there should not be these many calls, right? 100,000 is too much." (25 Dec 2026, 19:59 IST); MAIN 20:02: it is built now, live after the panel of 27 December with its own yes
