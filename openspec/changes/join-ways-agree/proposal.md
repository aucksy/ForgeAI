# join-ways-agree (R-1328)

## Owner summary

Six small repairs on the web pages for a new member. (1) The gym link shows "Become a member" also for a gym that has only a free trial. (2) A gym's web page no longer shows "Become a member" when the gym has nothing to pick (these pages wait behind a switch; nobody sees them yet). (3) A phone with no internet reads "Your phone has no internet right now", not "We have not got your message yet", and nothing asks to send again until the internet is back. (4) After a verification that is too old, the page says why it asks again. (5) An iPhone no longer reads "Get it on Google Play" on mettleup.fit. (6) Green or other dark link words can be read on a dark page, and the headline of a wrong link stands there one time. No new screen. It costs nothing. No question for you.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| New member, gym with only a free trial, gym link | "Not a member yet? Become a member" (before: nothing) | open the join form |
| Visitor of a gym web page, gym with no plan and no free trial | "Ask a question" only (before: a join button to a page that says no) | ask the gym |
| Person who joins, no internet 20 seconds after WhatsApp | "Your phone has no internet right now" and that nothing must be sent again | wait, or turn the internet on |
| Person who joins, verification older than 15 minutes | "Your verification has expired. Please verify your number with WhatsApp again." | verify again |
| iPhone user on mettleup.fit | only the TestFlight way | get the app with TestFlight |
| Android user on mettleup.fit | no change | as before |
| Owner, staff of a gym with a free trial and no plan | the join link, the poster and the free trial switch (before: hidden) | share the link, switch the trial off |
| Other owners and staff | no change | as before |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| The owner switches the free trial on | a visitor | the join form | the join page itself | within 30 seconds (before: up to 5 minutes) |
| A visitor cannot join online at a gym with nothing to pick | the owner | nothing new: the panel says already that a plan is needed | - | - |

## Mentor view

Good and small. (1) and (2) count most: today one gym hides a way that works, and another shows a way that ends at a wall. (3) stops a person from sending the same message again and again. Not to build now: "Verify with WhatsApp" as the green button and a quiet "Next". It is a change of the look of the step, so it goes to the design list.

## Agreed-behaviour lock

- "Become a member" never shows for a paused gym or before the server part is live (R-513).
- No red error while a phone is offline in the first 20 seconds (R-658 L2).
- "Verify", never "check", beside WhatsApp.
- An iPhone goes to TestFlight until the App Store version is out (his decision of 17 Dec 2026).

## Root cause

- Stage that missed it: the plan. Each page was planned alone; nobody asked "does each way to the join page show the same thing as the join page?".
- Type: two pages with two rules for one thing.

## Out of scope

- The member app: it asks its own question; the chat of the phone apps has it on its list.

Nothing that users see is removed, except a button that led to a page that says no, and the Google Play lines on an iPhone.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: the fresh reader of the pictures of R-1325, 26 Dec 2026; tracker card R-1328
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
Critic review: openspec/changes/join-ways-agree/review.md
No new design: words and one hidden or shown button in pages that are there
Preview: no: no change in the Android app
