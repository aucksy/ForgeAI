# A push company that does not answer holds no other pop-up up (R-1232, F562)

HQ sends the pop-ups of members and gyms every minute. Five of its calls to Google and to the browser companies have no time limit. If one of them
never answers, the other pop-ups of that minute wait behind it. Now each of these calls stops after 5 seconds and counts as "failed", like a broken
connection today. A failed pop-up is not sent again; this also prevents doubles. The member's phone looks for messages itself every 15 minutes.

What people see: nothing changes on a normal day. On a bad day pop-ups come in time.

## Mentor view
Rare, but small and in the way of every alert, so it goes along with the next HQ deploy. It needs no deploy of its own.

Root cause: the newer jobs (outage, WhatsApp, storage) have a time limit, the older ones were never looked at again. A test now looks at every call.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: found in the review of outage-check-on-time (23 Dec 2026); audit rows FN-B-run-panel-logic-2-a-02 and FN-B-run-phone-shop-2-a-01 (the same family)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/pop-ups-do-not-wait-forever/review.md (fresh helper, 24 Dec 2026 01:28: 2 must-fix and 4 more, all repaired)
No new design: a server job, no screen changes
Preview: no: no change in the Android app
