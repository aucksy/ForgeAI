# Four small true words: terms, link preview, pamphlet, help (R-1248)

The websites, HQ and the help box still say or hide a few things that are not right.

What people see:
- The terms: section 3 no longer says "a free workout log for your phone and watch". It says that the app has a watch app, and that section 3a says who gets it free, and for how long.
- A link to gyms.mettleup.fit in a chat: the small preview says "Pro adds your shop". Before, it named the shop as a part of every plan.
- HQ: a demo request that came from a printed pamphlet says "from the English pamphlet" or "from the Hinglish pamphlet".
- Help: 7 articles come out of hiding. Their screens are live since the app 0.86.0 or the last panel deploy. Members and owners get an answer about: finding a gym by number, drop sets, the plans Basic and MettleUp Plus, asking the desk to add them, the new terms sheet, members who are not on the list, and what happens when a plan ends.

It costs nothing. The help prompt grows only by the 7 articles; its size limit stays.

## Mentor view
Good idea, and small. The pamphlets go out this week, so HQ must know which paper brings a gym. The hidden help is the most useful part: the help box said "I do not know" about screens that people have on their phone.

Root cause of the hidden help: a hidden article waits for its release, but nothing at a release looked at it. The fix for the whole type: a hidden article now names the app version or the database part that brings its screen, and a test goes red when that is out and the article is still hidden.

A limit: a gym that signs up by itself with "Start free" does not say which pamphlet brought it. HQ knows the pamphlet only for a demo request, and the daily totals (R-1246) for all visits.

Not in this change: a new version of the terms that asks every owner again. No rule changes here, so nobody is asked again. The members' change of 15 Dec 2026 was done the same way.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: tracker card R-1248; the main chat's order of 24 Dec 2026 15:08
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems" (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). The live deploy needs its own yes.
Critic review: openspec/changes/website-small-truths/review.md
No new design: the same pages and lines with other words
Preview: no: no change in the Android app
