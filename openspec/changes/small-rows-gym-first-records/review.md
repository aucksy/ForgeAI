# Review of the plan (critic-report.md, answered 25 Dec 2026)

Each find was checked in the code of wt-mobile-train2 by reading. Nothing was run. Paths start in apps/mobile/src.

| # | Find | True? | What changed |
|---|---|---|---|
| 1 | The plan card and old What's new buttons can open Shop | True: PlanEndsCard.tsx:82 and WhatsNewList.tsx:39 ask for no part | Both ask for 'gym'. D1 point 5, tasks 1.1 and 1.2, 2 scenarios. One edit in WhatsNewList covers all 5 old buttons |
| 2 | A new gym can open on Shop after an old order | True: only a drawn GymShop reads the request; GymOnly.tsx:14-17 draws before the saved gym is read | The request holds the member id, another gym's is dropped, join and leave clear it (gymStore setLink, unlink). D1 point 2, tasks 1.1 to 1.3. My orders now waits for the saved gym: the first plan would have asked too early from a closed app |
| 3 | Two "records" numbers on Profile | True: badgesService.ts:71 counts lifts, badges.ts:292 prints "records" | "2 of 25 lifts". The word was in 2 more lines for this badge: its name ("25 records", now "25 lifts up") and how to earn it. Counts stay. D2, task 2.4, 2 scenarios |
| 4 | The month report shows one set as many rows | True: report/[period].tsx:243 | The same groupRecordsBySet and one shared row, RecordRow. "See all 14" stays the number of records. D3, task 3.3, 1 scenario |
| 5 | "Shop behind My orders" and "1 second" promise too much | True: WorkoutPresenceHost.tsx:81-86, (tabs)/_layout.tsx:14 | Proposal, design and spec say "the next time you open the Gym tab, it shows Shop". 1 second only with the app open |
| 6 | The Gym tab can jump to Shop | True: ShopScreen.tsx:214-215 keeps a hidden pick | 'shop' is asked for only when the shop is on. D1 points 3 and 4, task 1.3, 1 scenario. Left as today: her own tap on Shop, when the shop closes and opens again in one run |
| 7 | WatchOfferCard has the same "busy" fault | True: WatchOfferCard.tsx:83, no label. The other three have labels (UpdateLine:117, WatchUpdatePrompt:436, MediaPicker:56) | Added to D4 and tasks 4.1 and 4.2; the three are named as not in the family |
| 8 | A long value squeezes the row | True by the layout: records.tsx:122 has no shrink rule. The widths are estimates | The value gets at most half and wraps; badges use the full width under the name; no line limit. The Charts rows had the same fault (LinkRow, parts.tsx:110): a `longValue` option for these 3 rows only. Pictures 48b and 43c are read |
| 9 | The alert is never tested from a closed app | True | Two new flows and journey steps J1 11 and 12. They open the alert's page by link. A tap on a real alert is still not tested on a phone; the limit is in task 5.2 |
| 10 | The new iPhone step can stop the flow | True: ios-first-screens.yaml:5 | Exact YAML, every step optional or inside "when visible". The button is "Go back" (Screen.tsx:158) |
| 11 | Two 765 kg steps, and 47g is used | True: phase3-d.yaml:364 and :450; 47g at :433, 47h at :469 | The first one, after line 383. New picture 47i |
| 12 | The "shop moved" note sits where nobody needs it | True: ShopScreen.tsx:406-428 | Moved to "My gym", under the tabs. Same words. D1 point 6, task 1.1, 1 scenario |

No find was wrong.

## Still to prove in the build
- The widths of find 8 (pictures at 360 wide, text 1.3).
- What "Go back" gives after a cold link (Workout or the Gym tab); the flow accepts both.
- The impact scan (task 0.1) was not run.
