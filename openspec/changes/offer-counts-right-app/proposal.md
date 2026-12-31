# The workout offer counts every workout, on every phone (change id: offer-counts-right-app, row F673, app half)

Read in the code of branch lab/gym-feed-2 and in the database files up to 0235, 31 Dec 2026. No phone, no live server and no database was opened. The numbers "0 offers, 0 visits by location" are from MAIN's live read of 31 Dec, 11:46.
Built on top of challenge-seen-in-app (F675), on the same branch, for the same app version. Partner: Admin's work on the workout offer (F673 part 2, points 9 and up).

## Owner summary
**Your words.** 31 Dec 2026: "any number of free days with any number of workouts, any number of months". And: "they all should be working accurately with no issues at all."
The workout offer is the other way to earn free days: the member taps "Join the offer", checks in at the gym, trains, and the gym adds the days.

**My view.** (1) Right work, and the right moment: no gym has started an offer yet, so nobody is hurt today. (2) The new phone is the worst fault: the count stands still and nobody is told. (3) Not now: a line about the offer after each workout.

**What a member sees**
1. **Any number.** An offer with 200 workouts, 12 months and 100 free days shows in the app. Today the app hides an offer above 60 workouts, 90 days or 30 free days, and says nothing.
2. **What is still to do, and for what.** "6 of 10 workouts" and "Do 4 more workouts by 21 Nov and get 3 extra days on your membership." A member whose membership ends before that day reads: "Do 4 more workouts by 21 Nov. The prize is 3 extra days on a gym membership." Today the card names no free days after joining. A long offer has a bar in place of dots.
3. **A new phone.** The card says "Your workouts on this phone do not count for the offer yet", with one button: "Keep counting on this phone". Today the count stops without a word.
4. **A check-in after the workout counts at once,** by QR, by location or at the desk. Today it counts on the next day.
5. **The phone did not find you at the gym.** After the save, one card says so, with the button "Scan QR". Today a regular member gets no visit and no word.
6. **No internet at the gym.** The visit waits on the phone for 7 days (today 2 days). When it could not be saved, "My membership" says so: "Ask the front desk to add it."

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A member trains and checks in | That member | "7 of 10 workouts" on the card | When My gym opens, or a few seconds after the check-in |
| The same | The gym | The list of the offer | At once with internet, else at the next opening with internet |
| The goal is reached | The desk | "Ready for reward" on Today, as today | At once with internet |
| The gym adds the days | The member | The card and the reminder of today | At the next look |
| A visit comes late | The gym | The visit stands on its real day | When the phone has internet, at most 7 days later |
| A visit is lost | The member | A line on "My membership" | At the next look |
| The owner starts an offer above the old limits | The owner | A warning in the form (Admin) | Before the start |

**Goes away for users:** nothing. "Until 21 Nov" becomes a full sentence with the same date.
**NOT in this plan:** a line about the offer on the page after a workout; a "Check in" row in the Gym tab (you removed it on 27 Dec); anything on the watch.
**Known limits.** Members with 0.89.0 or older do not see an offer above the old limits. A visit from more than 7 days ago is not saved. A late visit does not count for an offer when its window has ended and the gym already runs a newer offer; the visit itself is saved. A person who trains at home sees the QR card at most 3 times in a row.
**Cost:** Rs 0. Nothing new is paid. Admin's part is one database file, with your Yes by name. The app is right without it too.
**No question.** The table "Who sees what" is in design.md.

## Mentor view
- **Right problem:** yes. An offer that stops in silence is worse than no offer: the member trains 10 times, reads "6 of 10", and the desk cannot explain it.
- **Do most need it?** Everybody who changes the phone during an offer, and each gym with a QR poster. An offer of 6 months meets many new phones.
- **Simpler way:** tell gyms "leave the offer and join again". It works only while joining is open, and it deletes the count.
- **What not to build:** a count on the phone beside the count of the gym. Only the gym knows the visits, so the app shows one number, the one of the gym.
- **Risk:** a day must never count two times. It cannot: the gym keeps each date one time, also when a phone sends it again.
- **My recommendation:** build it with F675. No gym should start an offer above 60 workouts, 90 days or 30 free days before this version is in the stores.

## Serious finds of this plan (proven in the code, not seen on a phone)
1. **Changing the phone can delete the count at the gym.** When a member uses a new phone without the same sign-in and then verifies the number, the server joins the two entries and deletes all counted days of the offer (0189, `_member_join_into`, lines 416 to 422). It does the same with a goal that is reached and not given yet. The member can only start again while joining is open. The app cannot repair this. Admin: design D10, rows 5 to 7. Nobody is hit today: 0 offers.
2. **The repair that the audit names (B3, "mark the offer as left") would make it worse alone.** After the last day to join, that person could never come back. Rows 5, 6 and 7 of D10 go live together or not at all.
3. **Suspected:** I found no stop for a member under 18 in the code that sends the dates of the offer. The app of this plan has that stop (D6).

## Root cause
What: the audit of 31 Dec found six ways in which a trained day does not count for the offer, or the member is not told (B3, B10, C4, C5, C6, and offers above the old limits).
Stage that should have caught it: user states, in the plans of 0025, checkin-by-location and offer-numbers-free. Why it missed: each plan listed the states of its own screen. Nobody walked one trained day from the phone to the free days, for each order of "save" and "check in", and for each phone.
Type: PROMISE-NOT-WALKED-TO-ITS-END (in the gap register since 31 Dec), so this is a repeat: the stage gets the walk as a fixed table, as in challenge-seen-in-app.
Repair of the stage: the table "One trained day, walked" in design.md. Proof: the same table for the app of today has a wrong, late or silent end in 8 of its 11 rows, also in the row "saves, then the desk checks the member in", for which no repair was planned.

## Agreed-behaviour lock
| Decision | Where | Kept as |
| --- | --- | --- |
| Any number of free days, workouts, months | Aakash, 31 Dec 2026 12:13 | The app has no upper limit of its own |
| Only the dates of workouts leave the phone, only after "Join the offer" | OWNER-INBOX #49, 0025 | Kept. A new phone sends nothing before the member taps the button |
| A day counts only with a workout of the offer's size and a check-in of that day | 0025 | Kept: the gym decides, never the phone |
| No check-in option in the Gym tab at a gym with check-in by location | 27 Dec 2026 08:52, answer 34 | Kept |
| "QR can be a backup in that case if you're not able to, detect the location" | 17 Dec 2026, #105 | Made true for regular members too |
| The offer to scan comes at most once a day | checkin-by-location D8 | Kept |
| A person who trains at home is not asked for ever | checkin-by-location D8 | Changed: 3 times in a row, not 3 times ever, and never "none" after the first visit |
| The place of the phone never leaves the phone | R-1208 | Kept. No new value goes out |
| Free days by location only need one tap of the gym | 25 Dec 2026 | Not touched here. Point 9 of the repair order is Admin's |
| One gift line on the page after a workout: gym challenge, then workout offer, then Plus for life | F675 D7 | Kept. The offer has no line, so its place stays empty |
| Under 18: nothing goes to the gym | 29 Nov 2026 | Kept, and now also held by the offer |
| Words: never "Last" or "Today" for workouts; "verify" with WhatsApp; "check in" for gym visits | MettleUp rules | Kept |

## Capabilities
### New Capabilities
- `workout-offer-for-members`: what a member sees of the gym's workout offer, how a new phone goes on, and when the dates go out.
- `visits-that-count`: the QR scan when the phone did not find the member, and visits that wait or are lost.

## Impact
apps/mobile/src/shop (offer, offerActions, offerWords, OfferCard, gymActions, nearCheckIn, nearCheckInRun, nearHooks, NearScanOffer, NearSavedLine, MembershipCard, gymApi; new: handReasonRead, offerQaSample); src/app/qa-offer.tsx; src/lib/whatsNew.ts; apps/mobile/qa and .maestro/ios (1 flow, 1 picture flow).
Admin: one file in supabase/migrations (D10), the form of the offer in the panel, docs/legal (privacy, both languages, data-flows.json), deploy/panel/helpArticles.js. docs/system-map.

## Gate
- Lane: Full
- Chat: f53e6344-7efc-43bd-8093-a9f1de8f4dfd
- Source: my find (the audit of 31 Dec 2026, REPAIR-ORDER.md)
- Critic review: done, 31 Dec 2026: 1 fresh critic, 15 finds over challenge-seen-in-app and this plan, all answered in review.md
- Preview: yes: it changes what a member sees and does in the Android app
- Design board: open: the real cloud pictures listed in design.md, from lab/f673-design
- Owner yes: open: asked with the pictures
- Needs his own Yes by name later: Admin's database file (D10), a changed line of the privacy notice, the app release
