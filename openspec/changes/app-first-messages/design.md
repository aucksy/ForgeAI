# Design: app-first-messages

Base: origin/main 09f034fc5. Next free migration number on 1 Jan 2027: 0241 (0238 to 0240 are taken by branches). The builder takes the next free number on the day and uses it everywhere this plan says 0241.

## How it works today (read in the code, 1 Jan 2027)

- `owner_send_message` is for the owner only. It writes one row in `gym_messages` and the group in `gym_message_to`. Limits: 10 a day; quiet from the 3rd; one personal announcement stands apart (`apart = 'person'`, 2 a day for a member, 50 for a gym).
- A pop-up shows the gym's name and the TITLE only (deploy/hq/push.js `line(page.title)`; the phone's own 15-minute check uses the title too, apps/mobile/src/shop/noticeAlertWords.ts). The body shows only in the inbox.
- iPhone: apps/mobile/src/shop/iphoneGymAlerts.ts has `OPEN = false`. No iPhone saves an address in `member_push_tokens`, so no iPhone rings.
- The personal messages (logic/whatsapp.ts) go on WhatsApp only: WhatsAppSheet and WhatsAppQueue (ui/WhatsAppSheet.tsx), SendQueueSheet (Messages & offers).
- The automatic reminders are made by the phone at 9:30 am. The server does not know if the phone showed one.
- `gym_messages` and `gym_message_to` have no clean-up (keep rule 'linked').

## Decisions

**D1. One send = one message row, with own words for each member.**
- `gym_messages` gets `notice text` (null, or one of 'fees','ending','ended','birthday','welcome','away','anniversary') and `by_name text` (40 letters at most).
- `gym_message_to` gets `body text` (400 letters at most).
- The title is the same for everybody in the send, so nothing personal stands on a lock screen. `member_messages` gives `coalesce(t.body, m.body)` as the body. Every member app of today reads it with no update.
- `gym_messages.kind` is 'reminder' for fees, ending and ended, and 'announcement' for the other four, because the app knows only its old kinds.
- `gym_messages.body` of such a row is "Ask at the front desk for the details." (Hindi: "ज़्यादा जानकारी के लिए फ्रंट डेस्क पर पूछें।"). A member reads it only after D9.

**D2. Who gets it: one rule on the server, `_notice_who(p_gym, p_kind, p_people text[])`.** It gives one state for each list person, the first that fits:

| State | When |
|---|---|
| gone | not on the gym's list, deleted or archived |
| paid | kind 'fees' and nothing is open any more (price + joining fee − payments that count, over all plans not cancelled) |
| told | a message of the same `notice` went to this person on this India day and was not taken back |
| no_app | no app member with `left_at` null is matched to this person |
| no_popup | matched, but no address in `member_push_tokens` for this gym |
| not_seen | matched, with an address, but `last_seen` is older than 7 days |
| app | all others |

- Matched = `_member_roster_pick(member_id, gym, _norm_phone(checkin_phone))` gives this person, and the number is proven or the desk said yes (`phone_checked_at` or `roster_id`). This is the rule of the member's own plan card, so nobody reads the fees of another person. A shared number with no sure person is no_app.
- Two app entries of one person: both get it. The person counts once.
- 7 days is the number of R-1392 (`APP_SEEN_MS`).
- iPhone members are no_popup until F444 opens. Nothing changes here on that day.

**D3. Calls.**
- `desk_notice_look(p_key, p_kind, p_people text[])` gives `{ok, left, people: [{id, state}]}`. `left` = how many of the 10 messages the gym still has on this day.
- `desk_notice_send(p_key, p_kind, p_lang, p_people jsonb, p_once text)`, `p_people` = `[{id, body}]`, 1 to 1,000 people. It works out the states again under the gym's row lock, sends to 'app' only, and gives `{ok, messageId, sent, notSent: [{id, state}], again}`. Nobody left: `{ok: true, sent: 0}` and no row.
- `desk_notice_marks(p_key)` gives the newest such message of each list person in the past 3 days: `{memberId, kind, at, byName}`. It reads the messages; no second table.
- Who may: owner and front desk (`_owner_gym`). A staff row with a line in `gym_trainers` gets NOT_ALLOWED. A gym on hold gets SUSPENDED for the send; the look and the marks work.
- The title comes from the server's own fixed list (D6), so a fee title can never hold an amount.
- Double tap and lost answer: `_once_begin('desk_notice_send', …)` and `_once_done`, as in 0140. The panel keeps one key for one opening of the page until an answer comes.
- deploy/panel/proxy.js `PUSH_RPCS` gets 'desk_notice_send', so the pop-up leaves at once.

**D4. Limits (no new number).**
- A send to 2 or more people takes one of the 10. At 10 the send is refused with TOO_MANY.
- A send to exactly 1 person takes a personal place (`apart = 'person'`) while one is free (2 a day for the member, 50 for the gym). After that it takes one of the 10.
- A notice always rings. In `_message_quiet`: `new.notice is not null` gives `quiet = false`, and rows with a notice do not count for the quiet rule of other messages.
- One person gets one message of a kind a day (state told).

**D5. Left out by itself: today's automatic reminder.** The panel works it out (logic/appSends.ts, new `autoToday`), because the rule is the phone's own:
- ending: the days left are in `plan_ends_soon.days`, or 0 with `plan_ends_today` on; ended: the days since the end are in `plan_ended.days`; birthday: the switch is on; fees: today minus the pay-by day is in `fee_due.days` (a day before is a minus number) and the app was seen in the past 18 hours (FEE_FRESH_MS); away, welcome, anniversary: never.
- Only for a person with state 'app'. The words say "should get", because the phone may have its reminders off.
- These people come after the "not in the app" people in the WhatsApp list.

**D6. Words.** All in logic/appNotice.ts (panel) and the server's title list. Final words after the member-words pass stand here; the builder copies them.

| Kind | Title (English) | Title (Hindi) |
|---|---|---|
| fees | Your gym fee is due | आपकी जिम फ़ीस बाक़ी है |
| ending | Your plan is ending soon | आपका प्लान ख़त्म होने वाला है |
| ended | Your plan has ended | आपका प्लान ख़त्म हो गया है |
| birthday | Happy birthday! | जन्मदिन की शुभकामनाएँ! |
| welcome | Welcome to the gym! | जिम में आपका स्वागत है! |
| away | How is your training going? | आपकी ट्रेनिंग कैसी चल रही है? |
| anniversary | Thank you for training with us | हमारे साथ ट्रेनिंग के लिए शुक्रिया |

Body = the first paragraph of the WhatsApp message of that kind (`englishLines` / `hindiLines` without the longer plan, the UPI link and the sign line). Fees with a UPI ID: a second line "UPI ID: <id>". Language "Both": English title, then the English and the Hindi body with an empty line between.

Panel words (English; each one also in lang/hinglish.ts):
- Button on a list: "Message all {n}". Page title: "{kind} · {n} members".
- "{n} get it in the app" / "{n} should get today’s automatic reminder" / "{n} do not get it in the app". For 1: "1 gets it in the app" / "1 should get today’s automatic reminder" / "1 does not get it in the app".
- Fold row: "See who". Reasons: "No MettleUp app", "Pop-ups are off, or an iPhone", "App not opened for 7 days", "Told in the app today", "Paid already", "Payment not saved yet".
- Main: "Send to {n} in the app" ("Send to 1 member in the app"). Sending: "Sending…". Second: "WhatsApp the other {n}, one by one". Quiet: "WhatsApp all {n}, one by one".
- Under the fee message: "The locked phone shows only “Your gym fee is due”. The amount shows inside the app."
- After: "Sent to {n} members in the app." plus, when somebody fell out, "{n} did not get it: see who."
- Nobody in the app: "None of these members gets it in the app. Send it on WhatsApp." and WhatsApp is the main button.
- Limit: "Your gym sent 10 messages today. That is the most for one day. Send it on WhatsApp now, or in the app tomorrow."
- No answer: "We could not confirm that it was sent. Tap “Try again”. Nobody gets it twice." Button "Try again" (same key).
- One member: main "Send in the app", second "Send on WhatsApp instead". Reason line when the app does not reach them: "{name} does not get messages in the app: {reason}."
- Mark: "{name} told them in the app: “{kind}” ({when})", without a name "Told in the app: “{kind}” ({when})".
- Sent list: "{kind} · each member got their own words" and "Sent by {name}".

**D7. Screens.**
- New `ui/AppNoticeSheet.tsx`, because a list with three numbers has no page today. It uses `Sheet`, `Button`, `LanguagePicker` and the fold row of kit.tsx. Order: numbers, "See who" (closed), the words of the first member, buttons. It opens WhatsAppQueue for the second button with the people in the order not in the app, automatic, then (only for "WhatsApp all") the rest.
- New `ui/MessageSheet.tsx` for one member: it asks `desk_notice_look`, shows the app view when the state is 'app', and the present WhatsAppSheet when it is not (with the reason line) or when the person taps "Send on WhatsApp instead". The words can be changed for one member (400 letters at most); for a list they can not.
- MemberDetail's button "WhatsApp" and the link "WhatsApp" in Your numbers become "Message". Today and Stopped coming say "Message" already.
- `MessagedMark` shows the newer of the two marks (WhatsApp opened, told in the app).
- Design call: a new page, so pictures of the real build are needed (Gate).

**D8. When the app part does not show.** Old server (no such function), offline, the member app not switched on for the gym, a trainer: the pages are as today. A failed look: "We could not see who has the app." with "Try again" and the WhatsApp button.

**D9. How long the own words stay.** The fee amount is personal. `_notice_words_forget()` empties `gym_message_to.body` 90 days after the send, run by the nightly keep rules ('gym_message_to' goes from 'linked' to 'gym_fn'). Taking a message back empties them at once.

**D10. Money that waits on this device.** A member with a payment or plan that is not saved yet (R-1183, `heldMoney`) is left out of fees, ending and ended, with "Payment not saved yet". On another device the server's state 'paid' covers it after the save.

**D11. Demo gym.** demoServer.ts answers the three calls with made-up states by the demo's own app members (about 7 of 10 in the app), a real count after the send, and the marks. Nothing leaves the browser.

## Who sees what / Other side

The two tables in the owner summary are the same tables.

## Source of truth and refresh

| Data | Truth | How a page refreshes |
|---|---|---|
| Who the app reaches | `_notice_who` on the server | at each opening of the page, again inside the send |
| Told in the app | `gym_message_to` + `gym_messages` | with the WhatsApp marks (useMessageMarks: open, return, each minute) |
| Automatic reminder of today | the phone's rule, worked out in the panel | useAppSends, each 5 minutes |
| The member's words | `member_messages` | pop-up tap, app to the front |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| `_message_quiet` | every gym message, challenge prizes, "Well done" | still works: the calm rule of other messages | supabase/tests/0042, 0196, 0198 |
| `gym_messages` columns | owner_messages, _message_json, HQ, join-up of a new phone (0151) | still works: messages to everyone | supabase/tests/0008, 0025, 0151 |
| `member_messages` | inbox of all app versions | still works: the member's inbox | supabase/tests/0106 and 0241 (shape of the answer) |
| `hq_push_next` (not changed) | pop-ups of messages, offers, replies | still works: pop-ups | deploy/hq tests of push.js, 0241 (title only) |
| WhatsAppQueue, WhatsAppSheet | Members, Today, Your numbers, Visits, member page | still works: WhatsApp one by one | e2e/sent-whatsapp-uat.spec.mjs |
| SendQueueSheet | Messages & offers, AI Assistant | still works: group messages on WhatsApp | e2e/messages.spec.mjs, e2e/assistant-uat.spec.mjs |
| MessagedMark | Members, Today, Visits | still works: who opened WhatsApp | e2e/member-told-right.spec.mjs |
| appSends | WhatsApp pages, Today "Messages to send" | still works: the app sends this too | test/crm/appSends.test.ts |
| PUSH_RPCS | deploy/panel/proxy.js | still works: pop-ups | deploy/panel/proxy.test.mjs |
| heldMoney | fee messages | still works: no fee message while a payment waits | e2e/offline-money-said.spec.mjs |
| keep rules | nightly job | still works: the nightly clean-up | supabase/tests/0136 |
| "WhatsApp" words | help articles, tutorials, Hinglish, phone-free e2e tests | still works: help names the real buttons | deploy/panel/helpArticles.test.mjs |

## Android and iPhone

The member app does not change. Android rings. iPhone: see D2.

## Live order

1. Panel (it hides the app part until the server has the calls). 2. File 0241. 3. Look: one test send in Crispy Curves to one member who agreed. Undo: 0241 has its own undo text; the panel can stay.
