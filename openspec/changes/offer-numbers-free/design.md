# Design: offer-numbers-free

**D1. The range.** 2 to 60 workouts, 2 to 90 days, 1 to 30 extra days, and never more workouts than days (one workout a day counts). The top comes from the member app: `offerFrom` and `meFrom` in apps/mobile/src/shop/offer.ts read 1 to 60, 1 to 90 and 1 to 30 in 0.80.0, 0.86.0, 0.87.0 and 0.89.0, and give no offer at all for a bigger number. The app also sends at most 60 dates in one message, and the server takes at most 60. The lowest is 2, because the app writes "Train 1 times in 1 days".

**D2. One place each.** The panel: `OFFER_LIMITS`. The server: 3 column checks of `gym_offers` and one line of `owner_save_offer`. A test reads the app's own file and stops a panel range above it.

**D3. The slip.** The boxes keep 3 digits. Before, 180 turned into 18 without a word. The line under the boxes stands only when the 3 numbers are right; else the words with the range stand above the button, and the button is off, as today. The line does not look at the date "Members can join until": that has its own words.

**D3b. The question.** When a member would get more extra days than workouts, the start asks once, for example "Give 10 extra days to each member who does 2 workouts?" That is how a lost zero (2 in place of 20) or an extra one (30 in place of 3) looks. "What members see" shows an offer only when the numbers are right. Above the button stands that the numbers do not change after the start.

**D4. A running offer keeps its numbers.** `owner_save_offer` with an id changes only how the days are given and the last day to join. Not changed.

**D5. Longer offers and what they touch.** (a) The dates of the workouts stay until 90 days after the end of the offer (`_offer_tidy` counts with the offer's own days): the rule of the privacy page is the same, it names no number. (b) A plan that ends inside the 90 days: "No gym plan running. Give it when they renew.", as today. (c) Visits by location only: the desk taps, also when the days are given by themselves, as today. (d) The reminder "your offer ends in 3 days" counts from the end, so a 2-day offer gets none. (e) The phone sends its newest 60 dates. In an offer of 61 to 90 days a member with more than 60 workout days can lose a day whose check-in the desk added late. Rare; D8 repairs it.

**D6. Order live.** First file 0234, then the panel. An old panel with the new file: the old, smaller range. A new panel without the file: "The server did not accept these numbers. Check them and try again.", nothing is saved.

**D7. Undo.** Only the function goes back to the old line. The 3 checks stay wide, because a running offer with bigger numbers would else refuse each later change, also its stop. `owner_save_offer` is the only way to make an offer.

**D8. The part of the member app (for the version after 0.89.0; Mobile builds it).** `offerFrom` reads 1 to 180 workouts, 1 to 180 days and 1 to 90 extra days, `meFrom` reads 1 to 90 given days. An offer with an id, a title and a last day to join, but with a number that the app does not understand, is not hidden: the card shows the title and "Ask at your front desk." There is no "Join the offer" and there are no dots; a member who joined keeps "Leave the offer". Before the cut at 60 dates, the app leaves out the dates that already count (`me.days`), so an early date can go again. Such an offer sends no dates when the minutes or sets are not understood. The words for one: "Train 1 time in 1 day". When most phones have that version, the panel and the server can go up in a new change.

**D9. Not touched.** Challenges and the leaderboard. A challenge is 7 to 31 days long; the app counts at most 31 days there.

## Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| Owner | The 3 boxes with the wider range, and the plain line under them | Start the offer with the gym's own numbers |
| Front desk | "Ready for reward", with the days of the offer | Give the days with one tap, as before |
| Trainer | No change | No change |
| Member who can join | "Train 20 times in 60 days, get 10 extra days" | Join, as before |
| Member who joined already | The same numbers as on the day they joined | Go on, or leave |
| Member with no plan running | The offer, and "You can join while your plan is running. Ask at the desk." | As before |
| HQ | No change | No change |

## Other side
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
