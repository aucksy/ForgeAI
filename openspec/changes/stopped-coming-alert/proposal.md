# One alert when members stop coming (change id: stopped-coming-alert)

Source: tracker row F658, his own words of 29 Dec 2026. Read in the code of 29 Dec 2026 (branch calm-today, 016f81928). PLAN ONLY: nothing is built.

## Mentor view

- **Right problem: yes.** The reel says "we tell you before it is too late". The Today page shows who stopped coming, but only when somebody opens the admin app. An alert on the phone makes the promise true.
- **Simpler way:** put these names into the summary that comes once a day at 11:00. Not good: when 5 things wait, that summary says "5 new updates", and the owner does not see why.
- **What not to build:** one alert for each member. A gym with 200 members would get 2 or 3 of them on many days, and the owner would switch all alerts off.
- **Where I push back:** also one alert a day can be too much for a big gym. So the owner can pick "Once a week" or "Never" with one tap.
- **The biggest risk is a wrong alert.** If the desk did not write down the visits of some days, everybody looks away. So the alert waits when the last days have too few check-ins for this gym.
- **My recommendation:** build it after the calm Today page is live, because the tap on the alert opens that list.

## Owner summary

1. In the morning, from 10:00, your phone says: "2 more members are on your “Stopped coming” list. Open it to see who, and send them a message."
2. **How often it can ring: at most one time a day, and only when somebody NEW is on the list.** No new name, no alert. The same member does not count again before they came in and stopped again.
3. **How you set it:** Settings, Alerts, "Members who stopped coming": "Every day" (as it starts), "Once a week, on Monday" or "Never". One tap, and it is saved.
4. The first alert counts everybody who is on the list on that day. A new one takes the place of the older one, so the bell has one line. After that only new names.
5. The rule is the same as on the list: 7 days away for a member who comes 3 times a week or more, 10 days or more for others. Freezes and days when the gym was closed do not count.
6. The alert says a number, never a name, because other people can see a locked phone. On the list the names of the last 7 days stand first with the words "Just added", and "Message" opens a ready message.
7. The front desk gets it too, because it may see the list. Only you can change how often it comes.
8. A gym that does not check its members in gets no alert. When only a few members check in, only members who come often count.

| Who | Sees |
| --- | --- |
| Owner | the alert, the line in the bell, "Just added" on the list, the setting with 3 choices |
| Front desk and trainer | the same alert, line and "Just added"; the setting as text only |
| Member | nothing new |
| HQ | nothing new |

| Action | Who must know | How | How fast |
| --- | --- | --- | --- |
| A member stops coming | owner and desk | one alert on each device with alerts on, and a line in the bell | the next morning, from 10:00, at the latest 12:00 |
| The owner picks "Never" | nobody else | the setting shows it on each device | at the next look at Settings |

**Cost.** Rs 0. One database step (0230) and one panel deploy, each on your yes. No app release, no HQ deploy.

**How many alerts to expect (my estimate, not measured):** a gym with 50 members, 1 or 2 a week. A gym with 200 members, most days. The first two weeks will show the real number (tasks.md 5.4).

**Questions for you:** none now. The page with the setting comes in real pictures before it is live.

## Root cause

- **What he saw:** a reel promises a notice when a member stops coming, and he did not find it in the panel.
- **First stage that could have caught it:** the check of the reel's words against the live product.
- **Type:** PROMISE-WITHOUT-FEATURE. The reel of January waits until the board says "STOPPED COMING IS LIVE".

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| "notifying the admin user before it's too late ... 7 days or 3 days, 7 days or something like that" (29 Dec 2026) | F658 | 7 days for a frequent member; 3 days is not used, a long weekend is longer |
| One alert a day, only new names, one message, a switch (MAIN, 29 Dec 2026) | board | Kept |
| None for a gym that records no visits (MAIN, 29 Dec 2026) | board | Kept |
| The owner picks when alerts come: instantly, once a day, once a week (R-506, 14 Nov 2026) | Settings, Alerts | Kept and not changed; this alert has its own line below it |
| No name on a locked phone (R-893 A3) | alerts | Kept: a number only |
| Never about money or renewal to a member who stopped coming | attendance.ts | Kept: the ready message of Today, now also on Visits |
| "Buttons first, details folded" (28 Dec 2026) | Settings | One line with 3 choices, no new page |

## Out of scope

- NOT in this plan: a message that goes to the member by itself. "We miss you" in the member's app exists (0029) and does not change.
- NOT in this plan: the demo gym. It shows no setting, because its server does not answer it.
- NOT in this plan: an own time for this alert. It is always in the morning from 10:00.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8, taken over on 30 Dec 2026 (chat swap) by e2744821-a99c-4af6-b39c-9b21261fe330
- Source: his own request
- Away: 29 Dec 2026 (MAIN gave the word to build at about 21:12; the pictures and each live step wait for his own yes)
- Critic review: openspec/changes/stopped-coming-alert/review.md
- Preview: no: it changes the gym panel and the server, not the Android app
- No new design: one line with 3 choices in the present "Alerts" card, one more line in the present bell, two small words "Just added" on the present list
- Needs his own yes later: the database step 0230 and the panel deploy

## Capabilities

### New Capabilities
- `stopped-coming-alert`: when the gym is told that members stopped coming, how often, and how the owner sets it.

## Impact

supabase/migrations/0230_stopped_coming_alert.sql (new); supabase/tests/0230_stopped_coming_alert.sql (new); supabase/tests/stopped-coming-cases.json (new); apps/dashboard/test/crm/stoppedCases.test.ts (new); apps/dashboard/src/crm/logic/gymAlerts.ts; apps/dashboard/src/crm/logic/alertHandled.ts; apps/dashboard/src/crm/logic/bellGroups.ts; apps/dashboard/src/crm/logic/webPush.ts; apps/dashboard/src/crm/shop/webPushApi.ts; apps/dashboard/src/crm/ui/AlertsCards.tsx; apps/dashboard/src/crm/ui/screens/Attendance.tsx; apps/dashboard/test/crm/alertNeedsSameList.test.ts; .github/workflows/ci.yml; apps/dashboard/src/crm/lang/hinglish.ts; apps/dashboard/src/crm/logic/whatsNew.ts; deploy/panel/helpArticles.js; deploy/panel/assistCatalogue.js; apps/dashboard/e2e/support.mjs; apps/dashboard/e2e/stopped-alert.spec.mjs (new).
