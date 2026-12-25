# R-1287: pages that load in one move

## Owner summary

**What you asked** (25 Dec 2026): "In the current state, the pages do not load, appropriately. It's all kind of stuttery, something would load and then after some time something else would load."

**What is wrong.** A page asks the phone about 13 separate questions and draws each answer alone. Each card also slides in alone. So one page opens in many small moves, and a late card can push the Start button down.

**After this change.** A page opens in one move: it is ready, or it shows grey shapes for a moment, and then everything is there. New facts that arrive later change a number in its place, or wait for your next visit to that tab.

**First part:** the measuring, "Resume workout" first, the Workout tab, one entrance per page, the logo at the start, the Gym tab. **Second part, after the first is proven:** exercise page, library, routine pages, Profile, Charts, finish page, empty workout, Settings, calendar, Find my gym, keyboard.

**What we found while looking.** After the phone closes the app in the middle of a workout, the Workout tab can show "Start" for up to 3 seconds before "Resume workout" comes. No workout is lost. We repair this first.

**What it costs.** No money. The first part is one landing with a full phone round.

**My view:** right problem, seen by everybody on each open. Build it. You get a test app and before and after videos before it goes in.

**No question is open.** Your yes covers the polish. The list below is what you asked to be told.

### Texts and functions that change

| # | Where | Now | After |
|---|---|---|---|
| 1 | All pages | Each card slides in alone | The page comes in as one. Cards do not slide |
| 2 | App start | The logo goes away, then an empty page can show for a moment | The logo stays until the page can be drawn (0.8 seconds more at most in a normal start) |
| 3 | Workout tab, after the app was closed in a workout | "Start" first, "Resume workout" up to 3 seconds later | "Resume workout" at once |
| 4 | Workout tab: What's new, plan ends, watch, backup and the update line | A late one comes in at once and pushes Start down. A more important one replaces the one on screen | A late one shows at your next visit to the tab. The one on screen stays until you close it or leave |
| 5 | Workout tab: the easy-week offer and the muscle tip | Come in late, inside the Up next card | Show at your next visit to the tab |
| 6 | Workout tab: the gym's workout of the day | Asked again at each app start, comes in late | Kept on the phone for the day, so it is there at once. A new one that arrives late shows at your next visit |
| 7 | Gym tab: the text "Loading your gym…" | Up to 4 seconds, and again after Leaderboard or Shop | At most 1.5 seconds, only when the page is not ready after 0.3 seconds, and not again when you come back |
| 8 | Gym tab: a second line "Loading…" above the parts | Shows at the first visit together with "Loading your gym…" | This second line goes away; "Loading your gym…" stays |
| 9 | Gym tab: a card that arrives late (busy hours, machine tip, offer, bring a friend, diet plan, messages) | Comes in at once and pushes the rest | Shows at your next visit, or when you pull the page down |
| 10 | Second part: finish page | "Update routine?" opens while the page still moves | It opens when the page is still |
| 11 | Second part: empty workout | "Add your first exercise" shows for a moment, then your exercises | Your exercises are there when the page opens |
| 12 | Second part: exercise page and library | Lines and rows come in after the page | The page shows complete, a moment later than now |

No new words. One text goes away: number 8. No card, button or function is taken out.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member with a routine or a plan | The Workout tab in one move | Start at once |
| Member in the middle of a workout | "Resume workout" first | Resume at once |
| New member, no data | The empty tab in one move | Start an empty workout, make a routine |
| Gym member | The kept plan first, then fresh facts in the same place | Check in at any time |
| Member without a gym | No change in what the Gym tab offers | Join a gym |
| Owner, staff, trainer, HQ | No change | As today |

### Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The gym sets the workout of the day | The member | The card on the Workout tab | No message, as today | At his next visit to the tab |
| The gym answers a message | The member | The number on the Gym tab and the push, as today | As today | As today |
| The member checks in | The front desk | The check-in list, as today | As today | As today |

## Mentor view

**Right problem?** Yes. It is on each open, for each member, and it makes a correct app feel unfinished. Good apps show a complete first picture and then keep still.

**A better way than "make it faster"?** Yes. Speed alone does not remove the steps: 13 fast answers are still 13 moves. The repair is one rule for each page: collect, then draw once.

**Where I push back.** (1) A wait can hide a slow phone, so every wait has a limit, and Start, Resume, the rest timer and Check in never wait. (2) A card that waits for the next visit is seen a little later. That is right for a tip, not for a problem: a stopped backup, a failed save and the answer to a tap still show at once. (3) All pages in one landing is too much risk before the launch. So there are two parts.

**Not to build:** new grey shapes on each page, moving placeholders, a new animation. They hide the fault and add work for a weak phone.

**Recommendation:** build it, with the measuring first. Without numbers we would only believe that it is better.

## Root cause

**What he saw:** pages that load in pieces, on all screens.

**Stage that missed it:** the screen review and the tests. Both look at still pictures. The phone robot also runs with animations off, so the app of the robot does not slide at all. Nobody looked at the first second of a page.

**Why.** Each feature added its own card with its own read and its own entrance. Each card was right alone, and each review asked about that card. No rule said that a page has one first view, and no number counted the moves. The Gym tab had the same fault (F433) and was repaired for that one page only, not for the family.

**Gap type:** ONLY-STILL-PICTURES-REVIEWED. The register has no row of this type.

**The repair of the stage:** part `uload` films the main pages with animations on and counts the moves. Its numbers have a limit, so a new late card turns the number red. A code test refuses a new entrance outside a short list.

**Proof on the old state:** the same part runs first on the app of today, and must report more than one move on the Workout tab.

## What changes

1. Measuring on Android and iPhone, with numbers before and after (F0).
2. The open workout shows as soon as its saved copy is read (F1).
3. The Workout tab reads its first view together and draws it once (F1).
4. Cards, headers and sections have no entrance of their own (F2).
5. The logo leaves when there is a page to show (F3).
6. The Gym tab opens from the copy on the phone, with a shorter limit (F4).
7. Second part: the other pages, F5 to F9.

## Agreed-behaviour lock

- 25 Dec 2026: "do let me know if you replace any text or any functionality changes": the list above, and again with the test app.
- F438, his words of 19 Dec 2026, "its the plan we finalized": the order of the Workout tab (routines first, "Train by body part" as one closed row) does not change.
- R-1103 #13, "yes to the short card": no flash of the tall card. It stays.
- F433: on the Gym tab "Check in" never stands alone first. It stays.
- R-444: an empty workout starts at once, also when its exercises are slow.
- R-1132: a saved workout that cannot be read is never treated as "no workout". It stays, with its card.
- 30 Oct 2026: What's new waits for no other notice. It keeps its rank.
- R-336: the update line stands above everything and has no close button. It stays.
- R-763: a kept gym fact shows only while it is fresh. It stays.
- The words "Previous", "Next", "This workout"; never "Last" or "Today" for workouts.

## Not in this change

| Left out | Why |
|---|---|
| Making the reads themselves faster | Only if the numbers after F1 show a need |
| The start of a routine workout | It already opens complete |
| The busy card that goes away when its number is old | An old number must not stay. It is counted in the numbers |
| A new look of any card, new grey shapes | Not needed for this |
| Panel, HQ, website, watch | They have no such first view |

## Roles and surfaces

Member app on Android and iPhone, shared code, one batch. No server, database or package change. `src/engine/*` and `src/db/schema.ts` are not touched.

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: his test
- Card: R-1287
- Removals: one doubled loading line on the Gym tab (number 8 of the list); no card, button or function
- Preview: yes: he sees a real build and the before and after videos before it lands
- No new design: every screen keeps its cards, order, colours and words; only the moment when things show changes
- Owner yes: "Yes, you can start with the polish build, But do let me know if you replace any text or any functionality changes. For all polish decisions, go ahead and do it." (25 Dec 2026, 19:54 IST, chat ad838a12-23d2-4f33-8d21-6577c3d257a3)
