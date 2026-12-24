# Crashes that we miss (R-1139, audit row D-67)

## Owner summary

**What you asked (23 Dec 2026):** your yes to plan and build every fix for the audit list. This is row D-67.

**The fault, in short:** when the app breaks in its phone part, or with no internet, we never hear about it. Members use the app since 23 December, so this is a blind spot now.

**My view:** build it, with our own small part. No new company, no monthly cost, no new package.

| | Before | After |
|---|---|---|
| The app's screen code crashes, internet works | We get a report | The same |
| Any crash with no internet | Lost for good | It waits on the phone. It goes out at a later start with internet |
| The phone part crashes, or the app freezes until it is closed | We never know | We get a report at the next start |
| Android closes the app on screen because memory is full | We never know | We get a report (Android 11 and newer) |
| The member swipes the app away | No report | No report. It is not a crash |
| A crash that we repaired comes back, or hits many phones | No new alert | The daily check opens the old alert again, or adds a note. On iPhone, and for some deep Android crashes, a crash that comes back opens a NEW alert in each app version, because the code places move in every build |

**Who sees what**

| Who | What they see |
|---|---|
| Member | One time after the update: the page that asks to tick the terms, because the privacy notice has a new date. The gym sees no new workouts until the member ticks. Nothing else is new, and the start is not slower |
| You, in HQ, Feedback | "Member app 0.87.0 · android/native" and similar labels, so each kind of crash is clear |
| You, by email from GitHub | A new kind, a kind that came back, a kind that grows, or a check that cannot run |
| Gym owner, staff, trainer | Nothing. Crash reports never go to a gym |

**Other side**

| Action | Who must know | How and how fast |
|---|---|---|
| The app crashes | MettleUp (HQ) | In HQ within 60 seconds of the next start with internet |
| A new, returning or growing kind | You | One daily alert, within 36 hours |

**What a report holds:** the kind of crash, the place in our code, the screen label and the app version. Never the crash's own message from the phone part, because it can hold something that a member typed. The phone model is not sent today, and stays not sent.

**What stays unseen:** a phone-part freeze or deep crash on Android 10 and older; a frozen app that the member swipes away; an iPhone, and some Android phones, that close the app because memory is full; an error in the screen code before our reporter has loaded; the watch apps. A crash so early that our code never runs waits until a start works. Google's and Apple's own crash pages show part of these.

**What the cloud cannot prove:** Apple gives crash reports only on a real iPhone. The cloud iPhone proves our reading of Apple's format, not the delivery by Apple.

**Question for you (one):** The privacy notice must say that a crash report can wait on the phone, and that a freeze counts too. This needs one update of the live website.
- **A:** the new notice goes live with the next admin panel update, before the app version that has this repair. Cost: nothing. Members read the truth from the first day.
- **B:** we wait with this repair until a later app version. Cost: we stay blind to these crashes.
- **My pick: A.** The build does not wait for your answer. Only the app release does.

## Mentor view

- Right problem: yes. The worst crash is the one nobody reports. A member with a broken app removes it.
- Whole family: three audit findings with one cause. Reports from the phone part, reports with no internet, and alerts that stay silent for a known kind.
- Simpler way: Android and iPhone already write down why an app died. We read that at the next start. We do not catch deep crashes ourselves.
- Not to build: a crash page in HQ, charts, phone model, a report for a caught error (card R-634 waits for your yes).
- Cost: one small native part for each phone, some shared code, and tests. No money.

**Why not Sentry or Crashlytics now**

| | Ours | Sentry | Crashlytics |
|---|---|---|---|
| Money | 0 | A free plan with a monthly limit (5,000 errors in our launch plan), then paid | 0 |
| Privacy notice | A few changed words | A new company that gets data | Google gets more data, with an install number |
| App size | Very small | A larger native library (not measured) | A larger native library (not measured) |
| Package | None | New package, needs your yes | New package, needs your yes |
| Better at | Little data, all under our control | Full detail, groups, memory on iPhone | Full detail, groups |

Not now: a new package at the start of the app, days after the first members came, is more risk than this repair. Look again when the number of crash kinds is too large to read by hand.

- Recommendation: build it as planned.

## Root cause

- **What goes wrong:** crashes happen and nobody at MettleUp hears of them.
- **Stage that missed it:** the user states of the first crash plan (28 Oct 2026). It listed "an error in the screen code" and "a screen that crashed". It had no row for the phone part, for no internet, or for a kind that comes back.
- **Why:** the plan started from the tool (the error hook of React Native), not from the question "how can the app die".
- **Type:** the watcher has a blind spot that it does not name.
- **Stage fix here:** design.md holds one table with every way the app can end, and what we do for each. A later plan for a watcher copies this form.
- **Run again on the old plan:** the old plan has no row for "deep crash" or "no internet", so the table shows both holes.

## Agreed-behaviour lock

- "A. Done the same day: the line is in the privacy notice (English and Hindi)" and live reports are deleted after 90 days (30 Oct 2026, inbox item 72).
- A crash report does not send the phone model (30 Oct 2026, inbox item 72). The brief for this plan said "device model as today"; the code and this answer say it is not sent. This plan keeps it out.
- Crash alerts go only to the private bug list (R-445, D2, 10 Nov 2026).
- Reports of caught errors stay switched off until his yes (R-634).
- No new package without his yes (global rule 17).

## Scope

Roles: member (nothing visible), HQ. Surfaces: Android app, iPhone app, the daily crash check, the privacy notice.

Proven still there on 24 Dec 2026, in this branch and in main (6b7b5806a): `apps/mobile/src/lib/crashReport.ts` lines 91 to 106 send once and keep nothing; it is the only reporter; `scripts/watch/crashes.mjs` `newKinds` skips every known kind, open or closed. Nothing of D-67 is repaired yet.

Out of scope: watches; the admin panel's own reporter; the server file `deploy/panel/crash.js` (Admin lane).

Hand-overs to the Admin lane (this plan works without them):
- **H1, `deploy/panel/crash.js`:** its new limits must answer 429 or 5xx for "not now" and 4xx (not 429) only for a report that can never pass. The phone keeps a report after 429 and 5xx, and deletes it after other 4xx. It must keep the `screen` labels with "/" in them.
- **H2, HQ Feedback:** add "Crash" to the filter list, and do not offer the status box on a crash row. Today "Save" on such a row can replace the status and the `sig:` note, and then the daily check does not see it.

Removals: none.

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (audit row D-67)
- Critic review: done 24 Dec 2026, goldfish-critic (review.md): 6 must-fix and 8 should points, all answered there and in this plan
- Preview: no: a member sees and does nothing different
- No new design: no screen, card, pop-up or word in the app changes; the test page exists only in test builds
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
