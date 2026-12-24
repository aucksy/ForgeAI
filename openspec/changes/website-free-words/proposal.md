# The websites say what is free, and for whom (R-1246)

mettleup.fit says "Free" for the watch app and "Everything else still works" for a person whose gym is not on MettleUp. That is not true in the app 0.86.0: such a person gets every feature free for 30 days. After that the watch app, suggested weights, older charts and the calculators stop. The workout log stays free.

What people see:
- mettleup.fit: the watch app is free for members of a MettleUp gym. Everyone else gets it free for the first 30 days. A short note under the Google Play button says it in full.
- mettleup.fit: the lines "For Android phones and Wear OS watches" beside the word FREE name the phone only.
- gyms.mettleup.fit: in the list "Everything in the member app", the trainer's plans and the shop wear the mark "Pro", as in the price card.
- Nobody sees the third part: the server counts how many visits each printed pamphlet brings (?from=paper-en, ?from=paper-hi). One total a day for each language. No address, no phone, nothing about the person.

English and Hindi both change. It costs nothing.

## Mentor view
Good idea, and it must be today: pamphlets go out this week. A person who installs the app for the free watch app and loses it after 30 days feels cheated, and an owner on Starter who misses the shop feels the same.

Root cause: the rule changed on 30 Nov 2026 (the paid extras were switched on), and no test tied the website's word "free" to that rule. Now a test does.

Not changed: the terms ("a free workout log for your phone and watch"), because a new version of the terms is its own step. The store text already says it right.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: tracker card R-1246; Marketing's line of 24 Dec 2026 13:53, points 1, 2 and 5
Owner yes: "Yes, put it live" (24 Dec 2026, 14:18 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/website-free-words/review.md (fresh reader, 24 Dec 2026)
No new design: the same tiles, notes and marks with other words
Preview: no: no change in the Android app
