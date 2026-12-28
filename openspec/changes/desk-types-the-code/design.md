# Design (second version, after the critic of 28 Dec 2026)

## The idea in one line

The desk's code writes the same thing that the desk's yes to a typed number writes today (0048, 0105): the person on the list and the name of the staff person. It never writes "verified with WhatsApp" (`phone_checked_at`).

## How it works

1. The app starts a try as today: `POST /api/phone-code/inbound/start` (purpose `member`). The row in D1 keeps only one-way marks of the number and of the code.
2. The member reads the code to the desk. The desk types number and code on the card.
3. `POST /api/desk-code {key, phone, code, person?}` on the panel server (new file `deploy/panel/deskCode.js`), in this order:
   1. The door is open (below), else `OFF`.
   2. The gym server says who asks: `desk_code_who(p_key, p_at, p_sig)` gives `{gymId}`, or `SIGN_IN`, `PAUSED`. Nobody without a session gets further.
   3. More than 10 wrong tries of this gym in the last hour (`desk_tries`): `TOO_MANY`.
   4. The newest row with the mark of the code, purpose `member`, not ended, and **the number mark of the typed number**. None: one wrong try is written, `NO_MATCH`. A row that this gym confirmed less than 2 minutes ago counts as found, so a second tap and a second desk get the same yes.
   5. `desk_confirm_number(p_key, p_phone, p_person, p_nonce, p_at, p_sig)`. The nonce is made from the row (`hmac(secret, 'desk:' + id_key)`, 32 signs), so the same try always gives the same nonce, and the same question gets the same answer.
   6. Only after its yes: `UPDATE phone_inbound SET state='verified', verified_at=now, sender_box=<number>, desk_gym=<gym> WHERE id_key=? AND state IN (waiting states)`. No row changed: read it again; verified in any way = the same yes.
4. The app asks for the status as today, every 3 seconds. For a row with `desk_gym` the server makes the proof with purpose `desk` and the nonce of step 5: `makeProof(secret, 'desk', phone, now, nonce)`.
5. The app goes on by itself, versions 0.87.0 and 0.88.0 too: number question (only when signed in), join, sign-in (gets no, below), claim, her gym.

Step 5 stops half-way: the gym server holds a note that no phone uses; it goes after 2 days.

## The door

Setting `DESK_CODE` in `deploy/panel/wrangler.jsonc`: `off` (as built), `auto`, `on`.

`auto` is open when one of these is true (`whatsappStatus.js`, its fetch part made into one function that both use):
- `number`: Meta says that our number is not connected;
- `silent`: 5 people on at least 3 networks started and waited 10 minutes, and no message came (silence on one Wi-Fi is a fault of that Wi-Fi; the owner's alarm still counts 5 people only);
- `replies: 'token'` (Meta refuses our key) **and** at least 1 person waited 10 minutes with no message since.

Not in `auto`: `setup` (then no phone gets a code at all) and `database` (then the door stays as it was).

It stays open 30 minutes after the last time that one of them was true: `desk_door.down_at`, one row in D1, written at most once a minute.
`GET /api/switches`, which every open panel asks already (when it opens, and about once an hour in front), gets one word more: `deskCode: true` while the door is open. It is also asked when somebody comes to Today and the answer is older than 5 minutes, and on a tap on "Refresh". No new timer: `requestBudget.test.ts` keeps its list.

**The desk's yes is not a message from WhatsApp.** The three places that read the newest `verified_at` (the watch, HQ's alarm through it, the outage look) leave out rows with `desk_gym`. Else the first confirmed member would end the alarm.

## D1 step 0022 (additive, `deploy/panel/migrations/0022_desk_code.sql`)

- `ALTER TABLE phone_inbound ADD COLUMN desk_gym TEXT` (null = WhatsApp).
- `desk_door(id INTEGER PRIMARY KEY, down_at INTEGER)`, one row.
- `desk_tries(gym_id TEXT, at INTEGER)` with an index; rows older than 1 day go at each write.

## Database step 0227 (additive)

- Table `desk_numbers(nonce pk, gym_id, phone, roster_id, staff_id, staff_name, at, used_at)`. No grants. Rows go after 2 days with the nightly clean-up, and with the gym.
- `desk_code_who`, `desk_confirm_number`: owner or front desk with a live session, gym not paused, signature of our server at most 5 minutes old. At most 40 yes a day for a gym, 3 an hour for a number. The list person is found with `_r950_claimable`'s rule (`_claim_recent_ok`: a plan now or in the last 12 months, a pass, or added in the last 90 days with no plan). Answers:
  - `{ok, name}`;
  - `NOT_ON_LIST`: nobody on this list has the number;
  - `OLD`: only people whose plan ended more than 12 months ago have it;
  - `WHO` with `[{id, name}]`: two or more people have it; the card asks which one, and sends `person`;
  - `LATER`: the count of the day for this gym, or of the hour for this number, is full;
  - `IN_USE`: this number is in use in the app already (the exact rule is on the private page).
- `_member_claim_desk(m, p_proof)`: the row of the nonce, not used, same gym as the member's own key, person still allowed. Then in ONE update `checkin_phone`, `phone`, `roster_id`; the pending request closed or an approved row in `gym_phone_links` with the staff person's name; the proof used up. Answer in the form of today: `{ok, gymName}`, else `NOT_ON_ROSTER` or `BAD_PROOF`.
- `member_claim_phone`: ONE new line at the top: a proof with purpose `desk` goes to `_member_claim_desk`. Everything under it stays as it is.
- `member_number_taken`: also takes the number of a live desk proof.
- `owner_app_members` gives `confirmed_by`: the staff name of the newest approved link, only when `phone_checked_at` is empty and the name is not "Number checked".

**How the builder changes a live function:** its text is in several files (claim: 0068 with swaps in 0103, 0104, 0105, 0133). So take `pg_get_functiondef` and swap exact text, with a count that must fit, as 0133 does. Never copy an old file.

## What a desk yes does not do

| Call of the app | With a desk yes | What she sees |
|---|---|---|
| Sign-in with the number after the join | gets no | she is in her gym; the page says "Your backup is not on yet", with the way of today to switch it on (Google now, or her number when WhatsApp is back) |
| Phone sign-in on the welcome, "Back up with your number" in Settings | gets no | the error of today, and "Try again" |
| "Not on the list" and "Become a member" | not reached: the desk's yes needs a person on the list | |
| Find my gym | gets no | the gym's own QR or code is the way; the card says so |

The next app version tells the server on which page a try starts (`page: 'join' | 'signin' | 'backup' | 'find'`). Then the card answers `WRONG_PAGE` at once. An old app sends no page.

Its own rules for safety, with their tests, stand in the private plan (main chat's folder). The builder gets that page with this folder.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner and every staff person (also one with the "Trainer" tick), door open | the card on Today | confirm a number |
| Anybody in the panel, door closed | nothing new | |
| New member, app 0.87.0 or 0.88.0 | the words of today and the code | read the code to the desk |
| New member, next version, `number` | "WhatsApp is not working right now", the code in big figures; WhatsApp does not open | show it, "Try WhatsApp", "Verify later" |
| New member, next version, `silent` or key refused | WhatsApp opens as today; one more line under the code | send the message, or show the code |
| New member, next version, WhatsApp down, door closed | "WhatsApp is not working right now", "Please try again later" | "Verify later" and train |
| Member who joined before | nothing new | |

Why WhatsApp still opens at `silent`: only a real message can end `silent`. If all phones stopped sending, it would never end.

## Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| Desk confirms | the member | her app goes on to her gym | the app asks by itself | 5 seconds |
| Desk confirms | the owner | the person in Joined in the app, "Number verified at the desk by Meera" | the alert "joined in the app" of today | 1 minute |
| WhatsApp stops | HQ | the alarm of today | email and phone, as today | 10 to 25 minutes |
| WhatsApp stops | the desk | the card on Today | it shows by itself | when the panel or Today is opened, or on "Refresh"; on a panel that nobody touches within 75 minutes |
| Member taps "Verify later" | nobody | | | |

**Source of truth:** the try = D1 row; who confirmed = `gym_phone_links`. **Refresh:** app: its own question every 3 seconds while the screen is open and when it comes to the front; card: when the panel or Today opens, and on "Refresh".

## Words

Panel card (Hinglish copies in `hinglish.ts`), its own card above "Needs you", because "Needs you" is hidden when nothing waits:
- At rest. Title: `MettleUp’s WhatsApp is not working now`. Text: `New members cannot verify their number with it. You can verify a member at your desk here.` Strong button: `Verify a member`. The form opens with a tap, so the day's buttons stay in view.
- Form. Text: `Ask the member for their own number, and for the MettleUp code on their phone.`
- Boxes: `Member’s own mobile number`; `MettleUp code` with the help `6 digits. The member sees them in the MettleUp app, after “MettleUp code”.` (never "6-digit code": the gym code on the same page has 6 signs too)
- Buttons: `Verify member`, busy `Verifying…`; `Close`
- WHO: only the question and one button for each name, and `Back`: `Two members have this number. Tap the name of the person at your desk to verify them.` Two people with the same name: the plan and its end stand under the name
- Done. Title: `{name} is verified`. Text: `Your gym opens in their app in a few seconds. If nothing happens, ask the member to close the app and to open it again.` Buttons: `Done`, `Verify another member`
- NO_MATCH: `This number and this code do not match. Look at both again. If it still fails, ask the member to tap “Start again” in the app and to read you the new code.`
- NOT_ON_LIST: `No member of your gym has this number. Look at the number again, or add the member first. The code works for 10 minutes.` Strong button: `Add member`, with the number filled in; after saving, the form is there again with number and code
- OLD: `This member’s plan ended more than 12 months ago. Add a new plan first, then verify the member.` Button: `Open member`
- IN_USE: `This number is in use in the app already, so only WhatsApp can verify it. The member can tap “Verify later” and train now.`
- WRONG_PAGE: `This code is from another page of the app. Ask the member to scan your gym’s QR code and to read you the new code.`
- TOO_MANY: `Too many wrong codes. Please try again in one hour. The member can tap “Verify later” and train now.`
- LATER: `We cannot verify more members at the desk right now. Please try again later. The member can tap “Verify later” and train now.`
- OFF: `WhatsApp works again. The member can tap “Open WhatsApp again” and send the message.`
- FAILED: `We could not reach the server. Please tap “Verify member” again.`
- No internet: the panel's usual line, and nothing is kept for later.

App waiting screen (next version):
- `number`, door open. Title: `WhatsApp is not working right now`. Text: `Show this code to the front desk. They verify your number, and you go on here.` Then the code, `123 456`, and `Not at the gym? Tap “Verify later” and start training.`
- `silent` or key refused, door open: the screen of today, and under the code: `No answer from WhatsApp? Show this code to the front desk.`
- Door closed: the same title and `Please try again later. You can tap “Verify later” and start training now.`
- Button at `number`: `Try WhatsApp`; links `Start again`, `Verify later` as today.
- WhatsApp back while she waits: the screen of today comes back by itself.
- The code hides for about 20 seconds when she comes back from WhatsApp (today's "looking for your message"). With the door open it stays on the screen all the time.

## Impact map

| Touched part | Also used by | Still works | Proof |
|---|---|---|---|
| `phoneInbound.js` start, status | WhatsApp verify, wrong number, five wrong messages, same proof twice | still works: a member verifies with WhatsApp; still works: a message from another number (wrong number), a changed message, five wrong messages; the same proof comes twice within 17 minutes | `deploy/panel/phoneInbound.test.mjs`, unchanged and green, `phoneInboundTimer.test.mjs` |
| `whatsappStatus.js` | the outage watch, HQ alarm | still works: the outage watch and the HQ alarm answer as before when no desk row is there | `deploy/panel/whatsappStatus.test.mjs`, old tests unchanged |
| `member_claim_phone` | join with a WhatsApp proof, link again | still works: every use of a number verified with WhatsApp (join, link, proof) gives the answer of before, word for word | `supabase/tests/0068_member_find_gym.sql`, `0093_phone_sign_in.sql`, 0227 part "as before" |
| `member_number_taken` | number question before a join | still works: the number question before a join with a WhatsApp proof | 0227 part "as before" |
| `_phone_proof` | none: not touched | none: not touched | the function text is compared in 0227 |
| Reinstall joins up (0151), "A gym added you" (0100) | none: not touched, they read `phone_checked_at` | none: a desk yes never writes that field | `supabase/tests/0151_reinstall_joins_up.sql`, `0100_gym_added_you.sql` |
| `WaCheckWaiting.tsx` | join on the welcome, join in the app, Find my gym, phone sign-in, Settings backup | still works: while WhatsApp works, the join on the welcome, the join in the app, Find my gym, the phone sign-in and the Settings backup show their own words | `apps/mobile/test/onboarding/waCheckPhase.test.ts`, `apps/mobile/qa/uat-r658-wa-check.yaml` |
| `AppMembers.tsx`, `AppMemberNote.tsx` | link buttons, "Possible duplicate" | still works: the link buttons, the order and "Possible duplicate" | `apps/dashboard/e2e/app-only-members-uat.spec.mjs`, `r914-twin-uat.spec.mjs` |
| `Today.tsx` | "Needs you", other cards | still works: "Needs you" and the other cards keep their order; door closed: no new card | `apps/dashboard/e2e/desk-code-uat.spec.mjs` part "closed" |
| Nightly clean-up and deletes | delete a gym, delete my data, test member reset | still works: delete a gym, delete my data and the test member reset clear all they cleared before, and the new table | `supabase/tests/0136_keep_rules.sql`, `0175_account_state.sql`, `0201_deleted_gym_payments_stay.sql`, 0227 |
| GET `/api/switches` | old open panels | still works: old open panels ignore the extra word | `apps/dashboard/test/crm/gymPagesOpen.test.ts` |
| Status answer of the app | old apps | still works: old apps 0.86.0 to 0.88.0 ignore the extra fields and go on after the desk's yes | scenario "old app", task 5.3 |
| Desk with no internet | other desk work | still works: other desk work goes on with no internet | scenario "no internet at the desk", `desk-code-uat.spec.mjs` |

**Android and iPhone:** the same shared screen. **Watches:** nothing.
