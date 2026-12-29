# HQ tells you the same day that the free limit is near (change id: day-limit-told, card R-1396)

Source: audit row D-15 (docs/system-map/AUDIT-REPORT.md, "Cloudflare free-limit warning comes weekly, after the busy day is over"). Read in the code of 28 Dec 2026.

## Mentor view

- **Right problem: yes.** Our website, the gym panel and the joining of a gym stop for the rest of the day at 100,000 requests. Today you hear it on the next Monday.
- **Simpler way:** the paid plan of $5 a month. It lifts the limit, but that is your money and your choice. This alarm tells you when you need it.
- **What not to build:** a page with numbers for each hour. You asked to keep the check at a minimum (R-519), so it is silent on each normal day.
- **My recommendation:** ask Cloudflare every 10 minutes about today, and send one email and one alert at 80%, and one more at 95%.

## Owner summary

1. When one day uses 80% of the free limit, you get one email, one alert on your phone and one line in HQ, on that day. At 95% you get one more, and one when the limit is passed. If the limit was passed so fast that HQ stopped too, you get the email the next morning.
2. The email says what stops, until when, and how to lift it.
3. Between 10 pm and 8 am the first one makes no sound. The one at 95% does.
4. If HQ cannot read the count for 3 hours, or its key is missing, HQ says so. A broken alarm must not look like a quiet day.
5. On a normal day you hear nothing. The System page shows today's count. The look at each Monday stays.
6. The audit asked for a warning at 60%. This uses 80%: at 60% there is nothing to do yet, and you asked for the minimum.

**Cost.** Rs 0: 144 small questions to Cloudflare each day; they do not count for the limit. No database step. It goes with the next HQ deploy, on your yes.

**Questions for you:** none.

## Root cause

- **What was missed:** R-519 asked "how often must he hear of it", not "can he still do something when he hears it".
- **First stage that could have caught it:** the plan, question "how fast is the person told".
- **Type:** TOLD-TOO-LATE.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-519 (Aakash, 14 Nov 2026): "just keep it to minimum" | HQ, free limit | Kept: silent below 80%, three emails in a day at the most, and only on a day near the limit |
| "A daily check is too much; we have no members yet" (Aakash, Nov 2026) | HQ, free limit | Changed by the audit list: real members come from 23 Dec 2026. He still hears nothing on a normal day |
| The Monday look at the week before, with its line at 60% | HQ, Needs you | Kept |

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes HQ, not the Android app
- Critic review: done 28 Dec 2026, 10 points, all answered in review.md (all repaired)
- No new design: one email, one alert, the line that HQ has already and one sentence on the System page
- Needs his own yes later: the HQ deploy

## Capabilities

### New Capabilities
- `day-limit`: the owner hears on the same day that the free limit is near.

## Impact

deploy/hq/usage.js; deploy/hq/worker.js; deploy/hq/api.js; deploy/hq/wrangler.jsonc (a comment); apps/hq/public/app.js; apps/hq/public/logic.js
