# Review: two pools of 200 places (F652, R-1409)

A fresh critic read the plan, the file 0231, its test, the system map and the code on 29 Dec 2026. The critic ran nothing. Verdict: **BUILD AFTER REPAIRS**. 15 finds.

| # | Find | Answer |
| --- | --- | --- |
| 1 | The sleeping count used an old gym rule (it compared the first name; it did not know a person that the desk named) | Repaired in 0231: `_member_roster_pick` and `_checkin_plan_ok`, the live rule of 0103, 0104, 0105, 0121. D3 and the scenarios changed. |
| 2 | A Google member who joins a gym never freed the place; the bridge `gym_member_signins` (0151) exists | Repaired in 0231: two bridges. D12, D13, scenarios, test state 16. |
| 3 | The test of 0231 could not pass (a cast, an empty answer, state 10) | Repaired; the first cloud run was stopped before the push, so no red run. |
| 4 | "First 200 members" is not true when a place goes to a second person | The page, terms and reel say "200 places"; the app line goes on the list for the next version; named in the question. |
| 5 | With no limit, the alarm would ring "all gifts are given" at once | The rows of the limit need a number (D10, scenario, test). |
| 6 | Near 400 the alerts say wrong things or nothing | New row "20 of 400 gifts are left"; "few" looks at places in use (D10). |
| 7 | What an iPhone sends as its name was read only after the live step | Task 4.5a: read before; no iPhone seen = no live step. |
| 8 | New file with the old HQ: old alarm and page read one pool | The offer stays off until all three parts are live (D14, task 4.5). |
| 9 | The speed was not measured with gifts that sleep | Test block 9: 200 of 10,000 sleep; the PASS line prints the milliseconds. |
| 10 | Two alarms in one look were not in the call budget | Task 2.1 names `worker.js` and the sum. |
| 11 | The question to Aakash did not stand alone | Written new, with the price in rupees. |
| 12 | States where the app and the count differ were not named | D3 names four; two new scenarios (account deleted, wake-up while the offer is off). |
| 13 | Some tasks needed a decision | Exact words, script and test names are in tasks 2.1, 2.3, 3.1 to 3.3. |
| 14 | Running 0228 again puts one pool back | A line in the header of 0231. |
| 15 | A borrowed iPhone or a false name gets the other pool | Known limit, written in D2. |

## After the review (29 Dec 2026, 22:41 to 22:45)

Aakash: "A", at most 400 gifts for each phone type. MAIN: the limit can be changed in HQ, and the offer does not wait for this change. So three answers above are changed:
- Find 7: a cloud iPhone against our own server proves the name that an iPhone sends (task 4.5a).
- Find 8: the offer may be on. HQ and gym panel read the old and the new answer and go live first; the file is last (D14). A cloud test runs the live step while gifts exist (task 4.2a).
- Find 5 stays: an empty limit is still possible in the table.

## Second reader (29 Dec 2026, 23:10): REPAIR, 11 finds

| # | Find | Answer |
| --- | --- | --- |
| 1 | After the undo, a limit under 200 stops new gifts with an error | The undo sets the limit to 200 or more; the cloud proof has this case. |
| 2 | "All gifts are given" stays silent when the limit goes up by 20 or less | Repaired: any free gift ends "closed". Test 400 to 420. |
| 3 | HQ could make the page and the terms untrue (limit 100, 200 places) | The smallest limit is 200, in the database and in the form. |
| 4 | No alert when no place is free after "few gifts are left" | One alert ("last-full"). |
| 5 | "All 200 places are taken" is not true when the 400 gifts are given | D7 says it; on the word list of the next app version (4.5b). |
| 6 | The undo forgot the papers | Header of the undo, D14. |
| 7 | Terms before the database for a short time | At most 30 minutes; the file fails = the panel goes back (D14). |
| 8 | A small chance of a deadlock | D14: nothing changed, run it again. |
| 9 | Task 2.1 said "deleted" for an empty note | Corrected. |
| 10 | The date 31 Dec 2026 | It is the day of the live step; task 4.5 changes it in all places. |
| 11 | Privacy did not say how we count | One more sentence in English and Hindi. |

## Fresh eyes on the HQ card (29 Dec 2026, 23:33; pictures of run 52577629242)

Repaired: the state stands first, in bold; one line says one fact ("49 gifts given, at most 400" stood beside "37 of 200"); "paused" in place of "sleep"; the start question names the free places of now; a save of the limit that fails says which number is still there; "Change the gift limit"; "100,000".
Not done, with the reason: "Start the offer" in solid orange (a start must not happen by a quick tap; it asks first); a narrow number box on a computer (all number boxes of HQ are like this).
