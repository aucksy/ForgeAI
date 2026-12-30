# The owner sets the Workout offer freely (change id: offer-numbers-free, card R-1422, tracker row F662)

## Mentor view
- **Right problem: yes.** A gym knows what it can give. A limit of 7 extra days stops an offer that the gym already shows in its reel.
- **A guard stays, but only against a slip.** Without any guard, "100" in place of "10" gives a member three free months.
- **Not as far as first thought.** The first numbers were 180 workouts, 180 days and 90 extra days. The member apps on the phones today read an offer only up to 60 workouts, 90 days and 30 extra days. Above that the member sees no offer at all. So we stop there now.
- **Not built:** a question "Give 45 extra days?" at the start. The top is 30 now, so it is never needed.
- **My recommendation:** build it now. Make the app ready for bigger numbers in its next version, and lift the top later.

## Owner summary
**What you asked.** "I don't think we have a hard limit, and I think in the admin panel, the admin user should be able to change how many extra days they can give. ... the admin user should be able to just change it themselves. You know, how many days free on how many workout logs. This all should be configurable. Have it changed." (30 Dec 2026, 06:56, your chat "Needs you")
**And again.** "the admin user should be able to decide how many free days will be given to the member AUTOMATICALLY after logging how many workouts. It should be configurable." (30 Dec 2026, 07:51)
**Before.** 4 to 30 workouts, within 7 to 60 days, 1 to 7 extra days.
**After.** 2 to 60 workouts, within 2 to 90 days, 1 to 30 extra days. Your offer of the reel, 20 workouts in 2 months for 10 extra days, fits.
**What the owner sees.** The same 3 boxes. Under them one new line with the owner's own numbers: "20 workouts within 60 days = 10 extra days". So a slip is seen before the start. When a member would get more extra days than workouts, one question comes first, for example "Give 10 extra days to each member who does 2 workouts?"
**Given by themselves.** The owner picks "MettleUp gives them when a member qualifies", as today. Then the days go on the plan at once. When a check-in came by location only, the desk taps once first (your rule for location check-ins).
**What a member sees.** The offer, with the same card as today, also on older app versions.
**An offer that runs now** keeps its numbers.
**Cost.** Rs 0. One small database file and a panel deploy, both on your yes. No app release.
**NOT in this plan:** more than 60 workouts, 90 days or 30 extra days. The phones cannot show it yet.
**Questions for you.** None.

### Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| Owner | The 3 boxes with the wider range, and the plain line under them | Start the offer with the gym's own numbers |
| Front desk | "Ready for reward", with the days of the offer | Give the days with one tap, as before |
| Trainer | No change | No change |
| Member who can join | "Train 20 times in 60 days, get 10 extra days" | Join, as before |
| Member who joined already | The same numbers as on the day they joined | Go on, or leave |
| Member with no plan running | The offer, and "You can join while your plan is running. Ask at the desk." | As before |
| HQ | No change | No change |

### Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner starts the offer | Members of the gym | One notice on the phone, and the card on the Gym tab | The notice within minutes; the card when the app comes to the front |
| A member reaches the number of workouts | The desk, or nobody when the days are given by themselves | "Ready for reward" | At the next look of the page |
| The days are given | The member | "Added: your plan now ends on ..." on the card, and the new last day of the plan | When the app comes to the front |

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| owner_save_offer and the 3 checks of gym_offers | The start of an offer, a change of a running offer | still works: a running offer keeps its numbers when the owner changes how the days are given | supabase/tests/0234_offer_numbers_free.sql |
| member_join_offer, member_offer_days, the giving of days | Every offer | still works: a member joins, reaches the number, and gets the days one time | supabase/tests/0025_workout_offer.sql |
| logic/workoutOffer.ts | The form, the list of members, the desk page | still works: a member reaches 10, and the desk gives 3 days with one tap; still works: the form opens on 10, 30 and 3; still works: the list of members shows who is ready | apps/dashboard/e2e/offers.spec.mjs |
| The plan's history and the receipt line "+10 days (Reward - Workout offer)" | The member page, a printed receipt | still works: the history says "Extended free by 3 days (reward)"; still works: the member page shows the new last day; still works: a printed receipt shows the last day that was paid for | apps/dashboard/test/crm/workoutOffer.test.ts |
| The member app (reads only) | The offer card, its dots, the join page | still works: the app reads each number that the panel can send; still works: its dots show the count of the target; still works: the join page says the numbers of the offer | apps/dashboard/test/crm/workoutOffer.test.ts, apps/mobile/test/shop/offer.test.ts |

## Gate
- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8, taken over on 30 Dec 2026 (chat swap) by e2744821-a99c-4af6-b39c-9b21261fe330
- Source: his own request
- Owner yes: "the admin user should be able to just change it themselves. You know, how many days free on how many workout logs. This all should be configurable. Have it changed." (30 Dec 2026, 06:56 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel and the server, not the Android app
- Critic review: see review.md
- No new design: the same boxes, and one plain line under them
- Needs his own yes later: running file 0234 on the live database, and the panel deploy

## Capabilities
### New Capabilities
- `offer-numbers-free`: which numbers an owner can give a workout offer, and what stops a slip.

## Impact
supabase/migrations/0234_offer_numbers_free.sql (new); supabase/tests/0234_offer_numbers_free.sql (new); supabase/tests/0025_workout_offer.sql; apps/dashboard/src/crm/logic/workoutOffer.ts; apps/dashboard/src/crm/shop/OffersSection.tsx; apps/dashboard/src/crm/lang/hinglish.ts; apps/dashboard/src/crm/logic/whatsNew.ts; apps/dashboard/test/crm/workoutOffer.test.ts; apps/dashboard/test/crm/whatsNew.test.ts; apps/dashboard/e2e/offers.spec.mjs; apps/dashboard/e2e/support.mjs; docs/system-map/features.json.
