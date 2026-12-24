# The check-in poster shows an iPhone how to get the app (R-1239, F595)

## Owner summary

**What is wrong:** a member with an iPhone scans the check-in poster. The page says "The iPhone app is coming soon. The front desk can check you in today." That is not true since 23 Dec 2026 (F480): the gym's own link sends an iPhone to TestFlight, Apple's free app, and MettleUp can be installed there.

**What we do:** the page shows the same three steps that an Android phone gets, with Apple's words.

| On the check-in page | Before | After |
|---|---|---|
| iPhone without the app | "The iPhone app is coming soon", then the desk | "Get the MettleUp app first": 3 steps with the gym code, the button "Get MettleUp with TestFlight", then the desk |
| iPhone, when the app is in the App Store | the desk only | the same steps with "App Store" |
| iPhone with the app | the app opens, not this page | the same |
| Computer | "The iPhone app is coming soon", then the desk | "The front desk can check you in today." |
| Android | Google Play | the same |

Nothing opens by itself: the desk line must stay in sight for somebody who wants to train now.

**Questions for you:** none. Order of the main manager, 24 Dec 2026, 04:13 IST, on your decision of 16 Dec 2026 for the gym's QR code.

## Mentor view

Right: the poster is at the door, and "coming soon" stops people there. We do not jump to TestFlight by ourselves as the join link does: this person came to check in, and the desk can do that at once.

## Agreed-behaviour lock

- R-1080 (F398) kept "coming soon" on this page. This change takes that back for the check-in page only. The public website keeps it until the App Store version is out (order of 04:13).
- R-911: one language at a time, the desk once, no Google Play for an iPhone. Kept.

## Out of scope

The public website; the app page on a computer.

## Removed or hidden

Nothing. Only the words "coming soon" go where there is a way to get the app.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: order of the main manager, 24 Dec 2026, 04:13 IST; row F595
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/checkin-poster-iphone/review.md
No new design: the card "Get the MettleUp app first" of the Android page, with other words
Preview: no: no change in the Android app
