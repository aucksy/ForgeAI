# The commit just before the live day (F673)

Goes on main only when Aakash said Yes by name to this live step and MAIN gave the ticket. Until then no other panel deploy may say these things. `<day>` = the day it goes live.

## 1. What's new for the gym (apps/dashboard/src/crm/logic/whatsNew.ts, a new entry at the top, id = <day>)
1. Challenges: the owner can now give 0 to 365 free days, for any goal that members can reach. A challenge can also start up to 21 days back, and the workouts since that day count. (button "Open Challenges", /challenges)
2. Is a number in the running challenge wrong? Tap “Replace this challenge”. The old one ends and the new one starts in one step.
3. The list of winners is now final at 12 noon on the day after the last day, so workouts that arrive late still count. The owner then gets an alert and a line on Today.
4. A member who changes phones keeps their count in a challenge. A member who comes only with a pass takes part, but gets no free days.
5. Before you give free days to a winner, the admin app asks you if that member got days by hand already.

## 2. Help (deploy/panel/helpArticles.js)
Delete the `unreleased` line of `challenge-winners-and-free-days` and `how-a-gym-challenge-counts`.

## 3. Privacy notice (docs/legal/privacy.body.html, privacy-hi.body.html; then python scripts/legal_pages.py)
- "Challenges": "(name, mobile number and total)" becomes "(name, mobile number, total and number of days)". Hindi: "(नाम, मोबाइल नंबर और कुल नंबर)" becomes "(नाम, मोबाइल नंबर, कुल नंबर और दिनों की संख्या)".
- "Leaderboard numbers", how long: "62 days. If you change phones, the numbers of the old phone stay for these 62 days. A workout that you delete after its day stays in these numbers too. All of them are deleted when you leave the gym." Hindi: "62 दिन। अगर आप फ़ोन बदलते हैं, तो पुराने फ़ोन के नंबर इन 62 दिनों तक रहते हैं। जो वर्कआउट आप उसके दिन के बाद मिटाते हैं, वह भी इन नंबरों में रहता है। जिम छोड़ने पर सारे मिटा दिए जाते हैं।"
- The date at the top and at the end, and "What changed on <day>": "Section 4B: the list of winners of a gym challenge also has the number of days. Section 6: the leaderboard numbers of an old phone, and of a workout that you delete later, stay for up to 62 days."
- docs/legal/data-flows.json: `challenges.what` = "A gym challenge and, when it ends, the winners: name, mobile number, total and number of days"; `leaderboard.keep_for` = "62 days, also the numbers of an old phone and of a workout deleted later; all of it when the member leaves".
- docs/legal/no-tick-needed.json: a new first entry: notice <day>, tick 2026-12-28, why: "F673: free days in a gym challenge are given right. No new tick: the same data that the gym has already (workouts for each day), for the same one thing, and nobody new gets it. The list of winners also has the number of days. The numbers of an old phone are not deleted before the 62 days any more, so a member who changes phones keeps the count." and the two new hashes.

## 4. Order
Panel, 0236, 0237 (D15). Then: a dated read at Crispy Curves, docs/release/live-db.json, docs/qa/live-db-changes.txt, the row F673.
