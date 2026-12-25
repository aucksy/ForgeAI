# small-rows-gym-first-records: My gym first, clear Records, and a button that says its name (R-1159: F435, F363, F364, and one find of 25 Dec)

## Owner summary

**Your words:** "when the gym's Shop is on, the membership part comes first and the Shop second" (17 Dec 2026, R-1080 #16). The two Records rows come from the picture review of 10 Dec. The button find comes from a cloud phone run on 25 Dec.

**My view:**
- Right thing to do. A member opens the Gym tab for the plan or to check in far more often than to buy. This is my judgement, not a measured number.
- The number of records stays the same. Only its words and the rows get clear.
- We do not build: a new Records design, filters, or a setting for which part opens first.

| # | Today | After |
|---|---|---|
| 1 | In a gym with a shop, the Gym tab opens on "Shop". The tabs are "Shop", "My gym", "Ranking" | It opens on "My gym". The tabs are "My gym", "Shop", "Ranking". An order alert opens "My orders". The next time you open the Gym tab, it shows "Shop" |
| 2 | Records page: "32 lifts beat their best · 711 records, newest first". Charts: "711 in all" | Records page: "711 records from 32 lifts, newest first". Charts: "711 records from 32 lifts" |
| 3 | The number under "Records" at the top of Profile does nothing when you tap it | It opens the Records page. (The "Records" row lower on Profile does this already) |
| 4 | The grey line of a record is cut: "490 kg in one ..." | It goes on to the next line |
| 5 | One set that beats two bests shows as two rows, on the Records page and in the month report | One row on both, with a badge for each record |
| 6 | The 3 rows on Charts can be the same exercise 3 times | Up to 3 different exercises |
| 7 | Android: you tap "Save", then answer "Cancel". A screen reader now calls the button "busy" until the page closes | It says "Save" |
| 8 | The badge for 25 lifts that beat their best is called "25 records" and says "2 of 25 records", while Profile says "Records 8" | It is called "25 lifts up" and says "2 of 25 lifts". It counts as before: nobody gains or loses a badge |
| 9 | The card "Your plan ends on Friday" opens the Gym tab on the part you used before, which can be "Shop" | It always opens "My gym", where the plan is. The older What's new buttons do the same |
| 10 | The note "Your gym's shop is now inside the Gym tab." shows only inside "Shop" | It shows on "My gym", right under the "Shop" tab |

| Who | Sees | Can do |
|---|---|---|
| Member with no gym | "Join your gym", as now | join, as now |
| Member of a gym without a shop | "My gym", "Ranking", as now | as now |
| Member of a gym with a shop | "My gym" first, then "Shop" | tap "Shop" to buy |
| Member with records | one row for one set, all badges, the same total | tap the number on Profile |
| Member who uses a screen reader | the button's real name | try the save again |
| Owner, staff, trainer, HQ | no change | as now |

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| The desk marks an order ready | the member | "My orders"; the Gym tab then shows "Shop" | the order alert, as now | as now. App open: the page opens within 1 second of the tap. App closed: after the app has started |
| A member places an order | the desk | the order in the admin app, as now | as now | as now |

**Questions for you:** none.

## Mentor view

- F435: right problem. One risk: the shop is one tap further away. The bag stays at the top right, and "Shop" is the next tab. If shop orders drop, we look again.
- F363: words are enough. No help text or "i" button.
- F364: a member can count the badges on the page and get the number. So the count stays "records", not "rows".
- The "busy" button: a real fault for blind members on Android, on each shared orange button. Small and safe: one shared helper, used in 7 places.
- The badge that counts lifts must not say "records", or Profile shows two different numbers. We change its words, not its count.
- Cost: no money, no server or database change. Recommendation: build all of it as one change.

## What changes

Member app, Android and iPhone (row 7 can only be heard on Android). Watches, admin app, HQ, servers: no change. Goes away for users: nothing. Every record, badge, value, button and note stays.

Out of scope: the sentence "6 lifts beat their best" in the month report (a sentence about lifts, his decision D10; the rows under it do change); the exercise page's records; the finish screen; the order of older What's new notes.

## Root cause

- Rows 4 and 5 (found by our picture review, 10 Dec). Stage that missed it: the screen review of Phase 3 used short values. Type: TEXT-CUT-AT-HIS-PHONE-SIZE, and ONE-THING-SHOWN-TWICE.
- Row 2. The number was made right in R-792 and nobody asked "711 of what?". Type: NUMBER-WITHOUT-ITS-NOUN.
- Row 8 (found by the plan review). R-792 moved "Records" to counting records, and the badge kept counting lifts under the old word. Type: NUMBER-WITHOUT-ITS-NOUN.
- Row 7 (found in cloud run 51687092379). React Native on Android ignores a state that becomes empty, and it does not clear a spoken name when the new name is empty. No test read the button's name after a save that stopped. Type: STATE-SET-BUT-NEVER-CLEARED. Read in the source of React Native 0.85.3 (BaseViewManager.java, setViewState and updateViewContentDescription).
- The main chat adds these to the gap register after its check that the type is not there yet.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | Membership part first, Shop second | F435, 17 Dec 2026. It replaces R-225 (30 Oct 2026: Shop first) | My gym is the first part |
| L2 | The Gym tab is always there and always "Gym" | Release A, 24 Oct 2026 | still works: the Gym tab without a gym |
| L3 | Every "Records" number counts records and is the same on each screen | D-05, R-792, 9 Dec 2026 | One total on every screen |
| L4 | A sentence about lifts counts lifts | D10 | still works: the month report |
| L5 | A new verified member lands on Workout | R-1099, R-1103 | still works: landings after a join |

## Gate

- Lane: Standard
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: his test (F435), my find (F363, F364, the "busy" button)
- Critic review: done, 12 finds, all answered in review.md
- Preview: yes: it changes what a member sees first in the Gym tab and on the Records page
- No new design: the same screens and parts; one order changes, words change, a row holds more badges. On a record row the badges now use the full width under the name. Before and after words are in the table above. Real pictures are read before it ships.
- Owner yes: "If most of the data issues and privacy issues and security issues, the serious ones are done, let's pick up the issues that I have shared from the backlog. Let's prioritize some of them too." (24 Dec 2026, 20:10 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
