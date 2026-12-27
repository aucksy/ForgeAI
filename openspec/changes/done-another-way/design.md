# Design: done-another-way

**D1. The join request** (`onListAlready` in selfJoin.ts, JoinedOnlineCard.tsx). One person on the list has the number: that person. More people have it (a family): only the one with the same first name; else nothing is said. When the first name is another one, the line says "This number is on your list". The line names the person and the gym plan that ends latest (no trainer plan, no cancelled one). "Close the request" shows only with such a plan and with no money for the request. It asks one question, closes the open payment link first (as "Decline" does), and sets the request to "joined" with the member's id. It makes no member, plan or receipt. An "Undo" bar opens the request again.

**D2. The workout reward** (`handDaysFor`, `markedByHand` in workoutOffer.ts, OffersSection.tsx). The records are read again first. Asked when the newest hand-given days of a plan came after the member joined the offer; lines of the server do not count. Not asked for a freeze, a friend, a challenge or a pause from the app. "Yes, it is done" calls `staff_reward_by_hand`; "No, give 3 more days" gives as before. The mark has no old last day: this tells it from a reward of the server. Only the owner takes a mark back: no plan changes, and after it only the owner gives the reward. An offer that gives by itself waits for a tap after days by hand (`_offer_give`, BY_HAND).

**D3. The challenge prize** (Challenges.tsx). "Mark as given" and "Undo" call `owner_challenge_prize_by_hand`. The state goes from by_hand to added; the reason stays and tells a mark from days of the server.

**D4. The pause** (`pauseIsOver`). A line only. "Approve" stays. The desk, which cannot approve, reads "These dates are over."

**D5. The bell** (0222, swaps on the live text). `owner_questions` closes the alert of each open question older than 14 days when the page opens. `_alert_done_enquiry` opens a called alert again only when a person at the gym moves the day.

**Order of the live steps:** 0222 first, then the panel. The new panel on a server without 0222: "Yes" and "Mark as given" say that it could not be saved; nothing else changes. The old panel on a server with 0222 works as before; it shows a mark as "given".

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | All five parts | All, and take a mark back |
| Front desk | The join line, the reward question, the pause line | Close a request; answer the reward question; not after the owner took the reward back |
| Trainer | Nothing new | Nothing new |
| Member | The offer in the app says that the reward is given | Nothing new |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The desk marks a workout reward as given | The member | The offer in the app says "given", with the last day of the plan. No pop-up: they have the days already | When the app comes to the front |
| The desk closes a join request | The other desk | The line leaves Today, Enquiries and the bell | At the next refresh |
| The owner marks a prize | The desk | The list says "given by hand" | At the next refresh |
| The desk marks a reward | The owner | The list says who marked it; the server's log keeps it | At the next refresh |

## Impact map

| Touched part | Also used by | Still works: scenario and proof |
| --- | --- | --- |
| Joined online (JoinedOnlineCard.tsx) | "Approve", "Call later", "Decline", the paid request, the free trial | "Approve", "Call later" and "Decline" stay, the paid request keeps its own buttons, and a free trial that runs shows no "Decline": selfjoin-uat.spec.mjs, jointrial-uat.spec.mjs, done-another-way.spec.mjs |
| Workout offer (OffersSection.tsx, _offer_give) | one-tap give, take-back by the owner, the give by itself | one tap gives with no question when there are no days by hand, the take-back puts the last day back, and the give by itself works, also after a freeze: offers.spec.mjs J37, supabase/tests/0222, 0025 |
| Pause and renewal requests (PlanRequestsCard.tsx) | "Approve" of a pause, renewal sold by hand | "Approve" still adds the days, and a renewal still asks: request-done-by-hand.spec.mjs, desk-request-parts.spec.mjs |
| Challenges (challenges.ts, Challenges.tsx) | the winners list to copy, "Give 7 free days" | the copied winners list and the give and skip buttons: challenges.test.ts, challengeConfirm.test.ts, challenges-ready-uat.spec.mjs |
| Member questions (owner_questions) | the answer box, the count on Today | the answer closes the alert as before, and the count on Today reads the same open questions of 14 days: supabase/tests/0222, 0053 |
| The bell (_alert_done_enquiry) | "Call later" of an enquiry | a day that the desk moves opens the enquiry alert again: supabase/tests/0222, 0167 |
