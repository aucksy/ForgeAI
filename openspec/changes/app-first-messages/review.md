# Review of the plan "app first" (F687)

Reader: goldfish-critic, a fresh agent, 1 January 2027. The plan was paused, so the critic stopped early.
This review is PARTIAL (version 1 of the plan). On 1 January 2027, evening, I read the code behind each find: all are right except 14. Version 2 answers them (table at the end).
"Proven" = the critic read it in the code or in the text of the plan. The critic found no serious fault in the sending that is live today, but it did not read every path.

## Serious

1. **A member can read the fees of another person. Proven.** D2 says its match is the rule of the member's own plan
   card. It is not. On a shared number with no sure person, `_member_roster_pick` gives the oldest person
   (0105:47-49, 0015:53-61). The plan card refuses that case (0104:65); D2 leaves the refusal out.
   Repair: also require that the number belongs to one list person, or that the picked person equals `roster_id`
   (as in 0205:255-262).
2. **The second button tells people twice. Proven in the plan.** "told", "paid", "gone" and "Payment not saved yet"
   have no group of their own (D6), and D7 sends the group "do not get it in the app" to WhatsApp first. A second desk
   one hour later gets WhatsApp as the main button for everybody.
   Repair: a fourth group "No message needed", never part of "WhatsApp the other {n}".
3. **The fee reminder can come twice in one day. Proven, but the caller of `refreshGymNow` was not traced.** D5 needs
   "app seen in the past 18 hours". The phone counts its 18 hours from its own background read
   (autoReminders.ts:495, noticeAlertsRun.ts:358, gymReminders.ts:284-310). That read does not write `last_seen`.
   Repair: drop the test of 18 hours and use the 7 days.
4. **The amount can be old. Proven.** The browser writes the amount; the server only checks that something is open.
   "Paid" also differs from the panel's "due now": it counts booked plans, which `dueNowP` leaves out
   (membership.ts:224-234), and it ignores money paid online without a receipt (0210:145, 162).
   Repair: the panel's rule minus `_paid_waiting_p`; send the expected amount for each person; skip as "changed" when
   it differs.
5. **Single messages can use up the owner's 10. Proven.** After 50 single messages, or 2 to one member, each more takes
   one of the 10 (D4). `_message_apart` gives a place only to the kind "announcement" (0198:59), and D1 makes fees,
   ending and ended "reminder".
   Repair: a separate place check for notices; refuse a single message when no place is free (WhatsApp instead).

## Medium

6. Archived members with dues: "Has dues" has them (Members.tsx:213-216, 224), D2 calls them "gone", D6 has no words.
   Repair: a reason "Archived". Proven.
7. "Told" is not stored for the list person: `gym_message_to` holds the app entry. After a new join or a new number the
   mark is lost or moves. Repair: store `roster_id` on the row. Proven.
8. "60 seconds" is false: marks are read every 5 minutes (messageMarks.ts:25), and never in the demo (line 176).
   Repair: change that file, or the promise. Proven.
9. Pop-ups that are off can count as reached: the phone checks only the permission of the whole app (pushToken.ts:150),
   and a change clears the address only when the app next comes to the front (228-230).
   Repair: write this limit in the spec. Proven.
10. A fee pop-up can come after the payment: the look every 15 minutes shows unread messages up to 7 days old
    (noticeAlerts.ts:24, 74-77). Repair: `member_messages` answers "seen" when the fee is paid or one day old. Proven.
11. Two reminders on one day: the phone shows only one, and a birthday wins (autoReminders.ts:9-10, 501-504).
    Repair: use the order of the phone. Proven.
12. The desk can send free text to a list (D3): the server takes any `body` for up to 1,000 people. Today only the
    owner can send. Repair: the server builds the words of a list. Proven in the plan.
13. The calm line counts notices: `calmNudge` counts every row without `apart` (messages.ts:202), so the owner reads a
    false warning "no pop-up". Repair: leave notices out; add it to the impact map. Proven.
14. The list of the AI Assistant is in the brief, but no task changes it (AssistantHome.tsx:435). Suspected.

## Checked and right

- The Android pop-up and the look every 15 minutes use the title only.
- iPhone pop-ups are closed in normal builds.
- The push queue leaves out members who joined after the send, and messages that were taken back.
- The inbox reader has no length limit and keeps empty lines.

## Not read yet

Question 7: not at all. Partly read: 1 (watch), 2 (inbox screen), 3 (queue of 6 hours), 5 (pages, tests, old and new
panel), 6 (snooze, refund, discount), 8, 9 and 10. These parts need a second, short reading after the repair.

## Answers in version 2 of the plan

| # | Answer | Where |
|---|---|---|
| 1 | No new match. The two live functions of today's personal pop-ups decide (0205 `_report_reach`, 0073 `_roster_app_members`) | D2 |
| 2 | A group "need no message now", never in "WhatsApp the other {n}" | D2, D6, D7 |
| 3 | The test of 18 hours is out; 7 days count | D5 |
| 4 | The server works out the amount and writes the words at the moment of the send, by the panel's rule, minus money paid online | D2, D3, D6 |
| 5 | Own place check; no place = WhatsApp, never one of the 10 | D4 |
| 6 | State "archived" | D2 |
| 7 | `roster_id` on each line of a send | D1 |
| 8 | The promise is now 5 minutes; the demo reads the new marks | D7, D11, refresh table |
| 9 | Written as a limit; the page never promises a ring | D2, spec |
| 10 | The server answers "quiet" after 24 hours, or when the fee is paid | D1 |
| 11 | One case a day in the order of the phone | D5 |
| 12 | The server writes the words of a list; own words only for one person | D3 |
| 13 | The calm line leaves these messages out; row in the impact map | D4, impact map |
| 14 | Not a fault: the AI Assistant has no personal list, and its group messages go in the app first today. Written in D7 | D7 |

# Second look, version 2 (fresh goldfish-critic, 1 January 2027)

No serious fault in what is live today (not every path was read). Of the first 13 answers, 10 are solved and 3 were solved in part. 12 finds, all answered in version 3:

| # | Find | Answer |
|---|---|---|
| 1 | A member with an agreed later day reads "is due" | State "later" and own words (D2, D6) |
| 2 | A member with only personal training gets no date; a passed day has no rule | The rule `gymTerms`; a passed day = no message (D2, D6) |
| 3 | After paying, the inbox still shows the old amount | "Your fees are paid. Thank you." (D1) |
| 4 | New panel, old server: the WhatsApp marks can vanish | Own reading, own switch (D7) |
| 5 | The 90-day clean-up fails, and never works for a gym on hold | One function for each gym, with the right of HQ (D9) |
| 6 | The words stay after the person is deleted or leaves | Emptied at once (D9) |
| 7 | "Seen by 0 of 18" after the clean-up | Another count (D1) |
| 8 | A wrong hint in the Sent list | Left out for these sends (D7) |
| 9 | The UPI ID can not be copied in the app | Accepted now, one line for the next app release |
| 10 | A long list may be slow under the gym's lock | One reading for the whole list; limit 3 seconds (D3) |
| 11 | "60 seconds at most" is false for a long list | New words in the table |
| 12 | 10 more test files name the buttons | Task 4.2 |
| Words | Ending, ended, fees, away, 1 year in Hindi | Repaired in D6 |

Still not read by a fresh reader: the iPhone code, refunds and discounts at the moment of saving, demoServer.ts, the help articles, the readers of `gym_messages` in HQ, the delete of a member under 18, 0189. The builder reads these first (task 1.0).

## Find of MAIN in the pictures, 2 January 2027

The member with today's automatic reminder was counted in "WhatsApp the other 4", so this member could get the fee message two times on one day. Right: it broke the rule "nobody is told twice". Repair in D5, D6, D7, the proposal and the spec: the button counts only the members who do not get it in the app (in the picture: 3, not 4). The pictures of 2 January still show 4. The hidden Hindi half in the WhatsApp box stays in the plan (D7, `autoGrow`).

# Third look, version 4 (goldfish-promises and goldfish-critic, both fresh, 2 January 2027)

No fault in what is live today. 25 finds, all answered in version 5.

| # | Find (promises) | Answer |
|---|---|---|
| 1 | The privacy notice says "never the amount" | Task 3.3 rewrites the line; the notice is live before the first send (5.3) |
| 2 | The app says the same | One line for the next app release (3.4) |
| 3 | An old amount comes back with the next plan | `due_key` (D1) |
| 4 | "Your fees are paid" can be untrue | "No fee is due now. Thank you." (D1, D6) |
| 5 | After 90 days a strange message stays in the inbox | The inbox leaves it out (D1) |
| 6 | "Remind later" became an agreed day | State "snoozed" (D2) |
| 7 | "Always rings" breaks the lock of R-195 | A question for the owner (Gate), and the help line (3.2) |
| 8 | The reminder switch of the member is not known | "…, if it is on" (D5) |
| 9 | Two unpaid plans had no rule | D2 |
| 10 | The privacy task was not complete | 3.3 |
| 11 | Help: "Only the owner can send" | 3.2 |

| # | Find (panel) | Answer |
|---|---|---|
| 1 | Gym pop-ups off, reminders on: two messages | The server can not tell this phone from an iPhone; the desk reads it before the tap (D5) |
| 2 | Reminder settings not read | No app send, a line, "Try again" (D5, D8) |
| 3 | The phone also sends welcome, "miss you" and the year | The year is in; the other two are a written limit (D5) |
| 4 | Messages & offers forgets who is done | One list for both buttons (D7) |
| 5, 6, 7 | Three more tests, and Members had no marks | 2.2, 2.3, 4.2 and D7 |
| 8, 10 | "these" or "the other"; 15 or 18 after a send | D7 |
| 9 | One member: nothing sent, refused, told and no place | D7 |
| 11 | More than 1,000 people | Parts of 1,000 (D7) |
| 12 | Task 2.0 against itself | The 12th file |
| 13 | The desk can use up the owner's 10 | Lists have their own 10; part of the question for the owner (D4) |
| 14 | WhatsApp waits for the server | 2 seconds at most (D7) |
