# Design: visits-count-in-challenges

**D1. What counts.** The number of different days, inside the dates of the challenge, on which the gym's visit register shows the member. How the visit came does not matter. A visit that the desk took back does not count. The day is the day in India, as the register writes it.

**D2. Who.** App members only, as for workouts. The person comes from 0105 (`_member_roster_pick`). A family on one number: each person counts when the app knows for sure who they are. Else nobody of them counts, so that one visit never wins two prizes.

One person with an old and a new phone (one number, the same first name) counts on the newest phone only.

**D3. The server** (0223). `_challenge_hitters` is written new. `member_board`, `owner_challenges`, `_challenge_results` and `owner_save_challenge` get nine exact swaps on the live text, read without Windows line ends. If one old text is not found exactly one time, nothing changes. Run two times: the second run changes nothing. An app look reads only the visits of that member (an index), and it no longer counts the winners of a visits challenge: the app does not show that number.

**D3a. While a challenge runs, and after its end.** While it runs, the numbers follow the register: a visit that the desk takes back goes off. At the end the winners are kept as they are then (0048), also when a visit is taken back later. The owner uses Skip for such a winner. A visit that reaches the register after the winners were kept does not count. The owner can give that member free days by hand (member page, Freeze / extra days).

**D3b. A number that looks wrong.** A phone can lie about its place, as it can about a workout. So the line under the winners says: "Check a surprising number with the member before giving free days." The owner decides about each prize.

**D4. The rules.** A whole number of 1 to 31, not more than the days of the challenge. All else as for workouts.

**D5. The panel.** `owner_challenges` answers `checkins: true`. Then the two cards and the choice "Visits" show. Three lines no longer say "at the desk or with the QR code", because location and door count too. The line under the list and the empty line say who takes part: a member with the app, whose number is the same as in the Members list.

**D6. Old and new together.** Panel without 0223: as today. 0223 without the new panel: the cards show with the old words, which are still true but not complete. An app that does not know visits (0.78.0 and older) shows no challenge card; 0.79.0 and newer show it. The What's new line of this change stays in the waiting list (`pending-visit-challenges`) until 0223 is live. So nobody is told about a card that is not there.

**Order of the live steps:** 0223, then the panel; the other way round is safe too.

**Undo.** Cancel a visits challenge first. Then the older texts, as the head of 0223 says.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | Two more cards, and "Visits" in the form | Turn on, change, cancel, give or skip prizes |
| Front desk | The cards and the winners | Read only |
| Trainer | Nothing new | Nothing new |
| Member with the app | The challenge with "5 of 12 visits" | Come to the gym |
| Member with no app | Nothing | Nothing: only app members take part |
| Member with the app and another number than in the Members list | The challenge with "0 of 12 visits" | Ask the desk to correct the number. A reason line on the card is asked from the app team for the next app release |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner turns a visit challenge on | Members | The pop-up for a new challenge that exists today, and the card on the Gym tab | At once; the card up to 10 minutes |
| A member checks in | The member | Their number on the card | When the app reads the gym again, at most 10 minutes |
| The desk takes a visit back while the challenge runs | The member | The number goes down | At the next read |
| The desk takes a visit back after the end | The owner | The winner stays on the list; the owner uses Skip | The owner decides |
| The challenge ends | The owner | The winners list with Give and Skip | At the next open of the page |

## Impact map

| Touched part | Also used by | Still works: scenario and proof |
| --- | --- | --- |
| member_board (0223) | workouts and kg challenges, the leaderboard in the app | workouts and kg challenges and the leaderboard give the same numbers: supabase/tests/0037, 0047 |
| owner_challenges, _challenge_results (0223) | the winners list, Give and Skip | the winners list with Give and Skip works as before: supabase/tests/0047, 0048, 0222 |
| owner_save_challenge (0223) | a new workout challenge, one challenge at a time | a new workout challenge is saved and a second challenge at one time is refused: supabase/tests/0037, 0091 |
| Challenges.tsx, readyChallenges.ts | the workout cards, Hinglish | the workout cards turn on and off, also in Hinglish: challenges-ready-uat.spec.mjs |
| The visit register | check-in by location, door machine | none: 0223 only reads the register |
