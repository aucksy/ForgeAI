# Design: app-first-messages

Base: origin/main 09f034fc5. Version 3, after two critic looks (review.md). Next free migration number: 0242 (0240 waits on a branch, 0241 is live). The builder takes the next free number on the day and uses it everywhere this plan says 0242.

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
- `gym_message_to` gets `body text` (400 letters at most) and `roster_id text` (the list person this line is about; "told" and the marks read this, so a new phone or a new join does not lose them).
- The title is the same for everybody in the send, so nothing personal stands on a lock screen. `member_messages` gives `coalesce(t.body, m.body)` as the body. Every member app of today reads it with no update.
- `gym_messages.kind` is 'reminder' for fees, ending and ended, and 'announcement' for the other four, because the app knows only its old kinds.
- `gym_messages.body` of such a row is "Ask at the front desk for the details." (Hindi: "ज़्यादा जानकारी के लिए फ्रंट डेस्क पर पूछें।"). A member reads it only after D9.
- `recipients` of such a row = the number of list PERSONS. "Seen by x of y" counts different `coalesce(roster_id, member_id::text)`, so two phones of one person count once, and the number stays right after the own words are emptied (D9).
- **An old pop-up does not ring.** The phone looks every 15 minutes and rings for each unread message of the past 7 days. So `member_messages` answers `quiet: true` for a message with a notice when it is older than 24 hours, and for 'fees' also when nothing is due any more. The phone then only remembers it (noticeAlerts.ts, `m.quiet`); it stays in the inbox as not read.
- **A paid fee message says so.** When nothing is due any more, `member_messages` answers for a fee message `seen: true` and the body "Your fees are paid. Thank you." (Hindi: "आपकी फ़ीस जमा हो गई है। धन्यवाद।"). So nobody reads an old amount.

**D2. Who gets it: one rule on the server, `_notice_who(p_gym, p_kind, p_people text[])`.** It gives one state for each list person, the first that fits, in three groups:

| Group | State | When |
|---|---|---|
| No message needed | gone | not on the gym's list, or deleted |
| | paid | kind 'fees' and nothing is due now (the rule below) |
| | later | kind 'fees', and for each unpaid plan the desk agreed a later day: the pay-by day, or the day of "remind later" (`dueSnoozeUntil`), is after today (the rule of logic/feeDue.ts). The answer carries `payBy` |
| | renewed | kind 'ending': the last day is more than 15 days away, or has passed. Kind 'ended': the last day is today or later. Last day = D6 |
| | told | a message of the same `notice` went to this `roster_id` on this India day and was not taken back |
| Not in the app | archived | the person is archived ("Has dues" shows them; the app refuses them) |
| | no_app | `_report_reach(gym, person)` (0205) is not 'ok' |
| | no_popup | it is 'ok', but `_roster_app_members(gym, person)` (0073, 0105, 0121) is empty: no address for pop-ups |
| | not_seen | all app entries of that person have a `last_seen` older than 7 days |
| In the app | app | all others |

- **Whose app it is.** Both functions are live and are the rule of today's personal pop-ups; the new code gives the same answer (D3, "Fast for a long list"). They ask for a proven number or the desk's yes, and a shared number counts only when the app entry is surely this person (`roster_id`). So nobody reads the fees of another person. Do not invent another rule.
- **Due now** (`_notice_due_p(gym, person)`, in paise): the sum over the person's plans that are not cancelled and not booked, of greatest(0, price + joining fee − payments that count − `_paid_waiting_p(gym, plan)`). "Booked" = the first day is after today and the pay-by day is empty or after today (`owedSince` and `isBooked` in logic/membership.ts). Money paid online without a receipt (0210) counts as paid.
- Two app entries of one person: both get it. The person counts once.
- 7 days is the number of R-1392 (`APP_SEEN_MS`).
- iPhone members are no_popup until F444 opens. Nothing changes here on that day.
- **Limit that stays, and the words respect it:** the server knows only what the app told it at its last opening. A member who switched pop-ups off in the phone's settings after that still counts as "in the app" until the app opens again or 7 days pass. They do get the message in the inbox, so "get it in the app" stays true; only the ring is missing. We never say "18 phones will ring".

**D3. Calls. The server writes the words, not the browser.**
- `desk_notice_look(p_key, p_kind, p_lang, p_people text[])` gives `{ok, left, place, people: [{id, state, body}]}`. `body` only for state 'app': the words this member will read (`_notice_words`, D6). `payBy` (state later) = the agreed day. `left` = how many of the 10 messages the gym still has on this day; `place` (only for 1 person) = a personal place is free.
- `desk_notice_send(p_key, p_kind, p_lang, p_people text[], p_once text, p_text text default null)`, 1 to 1,000 people. It works out the states AND the words again under the gym's row lock, sends to 'app' only, and gives `{ok, messageId, sent, notSent: [{id, state}], again}`. So the amount is the amount of that second, not of the page. Nobody left: `{ok: true, sent: 0}` and no row. For exactly one person the state 'later' is no stop: the message goes out with the words for a later day (D6).
- `p_text` = the desk's own words, for exactly one person, 400 letters at most; with more people it is refused (INVALID). So nobody can send free text to a list, also not with a call from outside the panel.
- `desk_notice_marks(p_key)` gives the newest such message of each list person in the past 3 days: `{memberId, kind, at, byName}`, `memberId` = `roster_id`. It reads the messages; no second table.
- **Fast for a long list.** `_notice_who` reads the numbers, the sharing and the app entries one time for the whole list, not one time for each person (the two live functions count the gym again for each call). It must give the same answer as `_report_reach` and `_roster_app_members`; a test compares them for each person of a made-up gym with shared, unsure, archived and two-phone people. Limit: 1,000 people in less than 3 seconds, look and send.
- Who may: owner and front desk (`_owner_gym`). A staff row with a line in `gym_trainers` gets NOT_ALLOWED. A gym on hold gets SUSPENDED for the send; the look and the marks work.
- The title comes from the server's own fixed list (D6), so a fee title can never hold an amount.
- Double tap and lost answer: `_once_begin('desk_notice_send', …)` and `_once_done`, as in 0140. The panel keeps one key for one opening of the page until an answer comes.
- deploy/panel/proxy.js `PUSH_RPCS` gets 'desk_notice_send', so the pop-up leaves at once.

**D4. Limits (no new number).**
- A send that reaches 2 or more people takes one of the 10. At 10 the send is refused with TOO_MANY.
- A send that reaches exactly 1 person takes a personal place (`apart = 'person'`; 2 a day for the member, 50 a day for the gym, all kinds together with the owner's own single messages). No place free: refused with NO_PLACE, and the page offers WhatsApp. It never takes one of the owner's 10.
- `_message_apart` (0198) looks only at the kind 'announcement', so it is not used here. New `_notice_place(p_gym, p_members uuid[])` counts the same rows with the same two numbers; 0198 stays as it is.
- A notice always rings. In `_message_quiet`: `new.notice is not null` gives `quiet = false`, and rows with a notice do not count for the quiet rule of other messages. The calm line of the panel (`calmNudge` in shop/messages.ts) leaves them out in the same way, else it says "no pop-up" when there is one. The count of 10 (`capProblem`) still counts them.
- One person gets one message of a kind a day (state told).

**D5. Left out by itself: today's automatic reminder.** The panel works it out (logic/appSends.ts, new `autoToday`), because the rule is the phone's own:
- A phone shows at most ONE reminder a day. So `autoToday(view)` first finds the one case of today, in the order of the phone (`AUTO_CASES`): birthday, plan ends today, fee due, plan ends soon, plan ended. Only when that case is the kind of this message, the person is left out. Example: birthday today and fee due today = the phone shows the birthday wish, so the fee message of the desk goes out.
- birthday: the switch is on. ending: 0 days left with `plan_ends_today` on, or the days left are in `plan_ends_soon.days`. fees: today minus the earliest pay-by day of an unpaid plan (30 days back at most, 0127) is in `fee_due.days` (a day before is a minus number). ended: the days since the end are in `plan_ended.days`. away, welcome, anniversary: never.
- No test of 18 hours: that is the age of the phone's own reading, and the server does not see it. State 'app' (seen in 7 days) is enough.
- Only for a person with state 'app'. The words say "should get", because the phone may have its reminders off.
- These people are never in "WhatsApp the other {n}": they would get the same message two times on one day (MAIN found it in the pictures, 2 January 2027). They stand in their own line with the reminder. Only "WhatsApp all {n}" has them, and there their row says "Should get today’s automatic reminder", so the desk can skip them.

**D6. Words.** All in logic/appNotice.ts (panel) and the server's title list. Final words after the member-words pass stand here; the builder copies them.

| Kind | Title (English) | Title (Hindi) |
|---|---|---|
| fees | Your gym fee is due | आपकी जिम फ़ीस बाक़ी है |
| ending | Time to renew your gym plan | जिम प्लान रिन्यू करने का समय |
| ended | Your plan has ended | आपका प्लान ख़त्म हो गया है |
| birthday | Happy birthday! | जन्मदिन की शुभकामनाएँ! |
| welcome | Welcome to the gym! | जिम में आपका स्वागत है! |
| away | We miss you at the gym | जिम में आपकी कमी महसूस हो रही है |
| away, joined in the past 30 days | How is your training going? | आपकी ट्रेनिंग कैसी चल रही है? |
| anniversary | Thank you for training with us | हमारे साथ ट्रेनिंग के लिए शुक्रिया |

**Body, written by the server** (`_notice_words(gym, person, kind, lang)`). {n} = the first name without a title (Mr, Mrs, Ms, Dr, Shri, Smt, Sri); no name: "Hi," and "नमस्ते जी,". {gym} = the gym's name, or "the gym" / "जिम" while it is empty or "My gym". Dates as "5 Jan" / "5 जनवरी", with the year when it is not this year. Amounts as "₹1,23,456" (new helper `_notice_inr`), with paise only when there are some.

| Kind | English | Hindi |
|---|---|---|
| fees | Hi {n}, {amount} of your fees is due. Please pay at the front desk. If you have already paid, thank you. | नमस्ते {n} जी, आपकी {amount} फ़ीस बाक़ी है। कृपया डेस्क पर जमा करें। अगर जमा कर दी है, तो धन्यवाद। |
| fees, with a UPI ID | Hi {n}, {amount} of your fees is due. Please pay at the front desk or on UPI. If you have already paid, thank you. (next line) UPI ID: {id} | नमस्ते {n} जी, आपकी {amount} फ़ीस बाक़ी है। कृपया डेस्क पर या UPI से जमा करें। अगर जमा कर दी है, तो धन्यवाद। (next line) UPI ID: {id} |
| fees, one member with a later day | Hi {n}, please pay {amount} of your fees by {date}. (UPI line as above) | नमस्ते {n} जी, कृपया अपनी {amount} फ़ीस {date} तक जमा करें। (UPI line as above) |
| ending | Hi {n}, your plan ends on {date}. Renew at the front desk to keep training without a break. | नमस्ते {n} जी, आपका प्लान {date} को ख़त्म हो रहा है। बिना ब्रेक ट्रेनिंग जारी रखने के लिए डेस्क पर रिन्यू करें। |
| ending, last day today | Hi {n}, your plan ends today. Renew at the front desk to keep training without a break. | नमस्ते {n} जी, आपका प्लान आज ख़त्म हो रहा है। बिना ब्रेक ट्रेनिंग जारी रखने के लिए डेस्क पर रिन्यू करें। |
| ended | Hi {n}, your plan ended on {date}. We miss you at the gym. Renew and come back any day. | नमस्ते {n} जी, आपका प्लान {date} को ख़त्म हो गया। जिम में आपकी कमी महसूस हो रही है। कभी भी रिन्यू करके वापस आइए। |
| birthday | Happy birthday, {n}! Wishing you a great year and great workouts. | जन्मदिन की बहुत-बहुत शुभकामनाएँ, {n} जी! आपका साल शानदार रहे। |
| welcome | Hi {n}, welcome to {gym}! See you at the gym. | नमस्ते {n} जी, {gym} में आपका स्वागत है! जिम में मिलते हैं। |
| away | Hi {n}, we haven’t seen you at the gym for some time. All well? See you soon. | नमस्ते {n} जी, आप कुछ दिनों से जिम नहीं आए। सब ठीक है? जल्द मिलते हैं। |
| away, joined in the past 30 days | Hi {n}, how is your training going? If you need help to start, ask us at the gym. | नमस्ते {n} जी, आपकी ट्रेनिंग कैसी चल रही है? शुरू करने में मदद चाहिए तो जिम में हमसे पूछिए। |
| anniversary | Hi {n}, today you complete {years} with {gym}. Thank you for training with us! (1 year: "1 year"; no gym name: "at the gym") | नमस्ते {n} जी, आज {gym} के साथ आपके {years} साल पूरे हुए। हमारे साथ ट्रेनिंग के लिए शुक्रिया! (1 year: "आपका 1 साल पूरा हुआ"; no gym name: "जिम में") |

These are the first sentences of today's WhatsApp messages. The app message leaves out the plan's name, the longer-plan offer, the UPI pay link and the sign line (the gym's name stands above each message). Date in ending and ended = the last day of all gym plans that are not cancelled; a member who has only PT packs: the last day of those (the rule `gymTerms` in logic/pt.ts). No day at all = state renewed, no message. "30 days" = `SETTLING_IN_DAYS`. Language "Both": the English title, then the English and the Hindi body with an empty line between.

Panel words (English; each one also in lang/hinglish.ts):
- Button on a list: "Message all {n}". Page title: "{kind} · {n} members".
- "{n} get it in the app" / "{n} should get today’s automatic reminder" / "{n} do not get it in the app" / "{n} need no message now" (this line only when there is one). For 1: "1 gets it in the app" / "1 should get today’s automatic reminder" / "1 does not get it in the app" / "1 needs no message now".
- Fold row: "See who". Reasons, not in the app: "No MettleUp app", "Pop-ups are off, or an iPhone", "App not opened for 7 days", "Archived member". Reasons, no message now: "Told in the app today", "Paid already", "Renewed already", "Pays by {date}", "Payment not saved yet", "Not on the list any more".
- Main: "Send to {n} in the app" ("Send to 1 member in the app"). Sending: "Sending…". Second: "WhatsApp the other {n}, one by one". For 1: "WhatsApp the other member". Quiet: "WhatsApp all {n}, one by one".
- Under the fee message: "The locked phone shows only “Your gym fee is due”. The amount shows inside the app."
- After: "Sent to {n} members in the app." plus, when somebody fell out, "{n} did not get it: see who."
- Only members with today’s automatic reminder are left (nobody for the app, nobody without the app): "These members should get today’s automatic reminder. You do not need to send anything now." No main button; quiet "WhatsApp all {n}, one by one".
- Nobody in the app: "None of these members gets it in the app. Send it on WhatsApp." and WhatsApp is the main button.
- Another desk sent it already, and only others are left: "{n} members already got it in the app today. Send it to the others on WhatsApp." (for 1: "1 member already got it…") and the button "WhatsApp the other {n}, one by one". Never "None of these members gets it in the app" in this case.
- After the send the list "See who" closes; its first group then reads "Sent in the app".
- Limit: "Your gym sent 10 messages today. That is the most for one day. Send it on WhatsApp now, or in the app tomorrow."
- No personal place: "{name} already got 2 messages in the app today. Send this one on WhatsApp." or "Your gym sent 50 single messages today. Send this one on WhatsApp."
- Everybody needs no message: "Nobody on this list needs this message now." with "See who" and no send button.
- No answer: "We could not confirm that it was sent. Tap “Try again”. Nobody gets it twice." Button "Try again" (same key).
- One member: main "Send in the app", second "Send on WhatsApp instead". Reason line when the app does not reach them: "{name} does not get messages in the app. Reason: {reason}."
- Mark: "{name} told them in the app: “{kind}” ({when})", without a name "Told in the app: “{kind}” ({when})".
- Sent list: "{kind} · each member got their own words" and "Sent by {name}".

**D7. Screens.**
- New `ui/AppNoticeSheet.tsx`, because a list with three numbers has no page today. It uses `Sheet`, `Button`, `LanguagePicker` and the fold row of kit.tsx. Order: numbers, "See who" (closed), the words of the first member, buttons. It opens WhatsAppQueue for the second button with only the people who do not get it in the app. {n} on that button is always the number in the line "{n} do not get it in the app". With 0 such people the button does not show. At the limit of 10, the button also has the people who would get it in the app, and it still leaves out the automatic ones. The button says "all" only when nobody of the list is left out; else it says "the other {n}". The group "need no message now" is never in "WhatsApp the other {n}", so a second desk one hour later does not tell everybody again. "WhatsApp all {n}" has everybody except paid, later, renewed, gone and not saved yet. Order: not in the app, in the app, automatic (with the line "Should get today’s automatic reminder"), told today (with the line "Told in the app").
- (Found in the pictures of 2 January 2027.) The text box for one member uses `autoGrow`: without it the last line (the UPI ID) is hidden. The text boxes of WhatsAppSheet and WhatsAppQueue get it too: today "Both" hides the Hindi half there. After the send the message chips go away.
- New `ui/MessageSheet.tsx` for one member: it asks `desk_notice_look`, shows the app view when the state is 'app', and the present WhatsAppSheet when it is not (with the reason line) or when the person taps "Send on WhatsApp instead". The words can be changed for one member (400 letters at most); for a list they can not (the server refuses it, D3). Each opening of a page asks the server again, so two desks see the same.
- MemberDetail's button "WhatsApp" and the link "WhatsApp" in Your numbers become "Message". Today and Stopped coming say "Message" already.
- The Sent list: `whatsAppLeft` (shop/messages.ts) gives nothing for such a send, else the owner reads the wrong hint "Some members of this group may not have the app". `sentFromRow` reads `notice` and `byName`.
- The new marks have their own reading and their own "not on this server" switch in shop/messageMarks.ts. A server without them never hides or stops the WhatsApp marks.
- `MessagedMark` shows the newer of the two marks (WhatsApp opened, told in the app).
- The AI Assistant changes nothing: its messages to a group are one text for all, and it sends them in the app first today ("Send now to 2 members", then WhatsApp for those without the app). It has no personal fee list. Its help text that names the WhatsApp buttons is in task 3.2.
- Design call: a new page, so pictures of the real build are needed (Gate).

**D7b. The look (2 January 2027, second order). It replaces the layout words of D6 and D7 where they differ.** The owner refused the first look: "The reminder design for the admin panel is just awful". His second order: "designs should match the design system of the software we are building it for ... The feel is different." The function, the limits and the words of the messages stay. Real code: branch try/f687-design, `ui/NoticeParts.tsx`. `apps/dashboard/DESIGN.md` describes the old landing page: do not use it.
- Parts of the panel that are used, with no change of size, colour or round corner:
  - rows of "Who gets it": `Fold` (the rows of Today), with two small additions: a sign in place of the icon, and the number of people;
  - message box: the box of the one-by-one list (`SendQueueSheet`);
  - language: `LanguagePicker`; app or WhatsApp: `ChipToggle variant="tabs"`; kind of message: `ChipToggle`;
  - buttons: kit `Button` (primary, ghost) and the green of `SendLink`;
  - "it worked": the round sign and title of the Saved page (`JoinedNote`); "nobody needs it": `EmptyState`; fault: `ErrorBanner`; limit: the note card with the yellow edge (as on the member page);
  - Message, Call, Check in, Member card: the squares of Today's quick buttons (`QuickActions`), two in a row. They replace the round buttons of the brief, because the panel has no round button with a word under it.
- New parts, each with its reason: the pop-up of the locked phone (it shows that the amount is not on the locked phone); the waiting page (the brief asks for it, the panel has none).
- List page, top: the language, the pop-up, then the message in the app. When the next step is WhatsApp, the WhatsApp message. Middle: one row for each way with its number; a tap opens names and reasons (8 names, then "Show all {n}"). "No message needed" holds today's automatic reminders and the members who paid, renewed or pay later; its line is the reason when it is the same for all, else "Tap to see why". Bottom: a bar that stays in view with one main button. Before the send "Send to {n} in the app", with "WhatsApp the other {n}, one by one" as the quiet second. After the send: the round sign, "Sent to {n} members in the app.", the rows, and the green WhatsApp button as the main one, with "Done". The message is not shown again there. At the limit of 10: "Send it on WhatsApp now. {n} of them can get it in the app tomorrow.", and the button says "WhatsApp these {n}, one by one". When the server does not answer, the WhatsApp button leaves out the members that the panel knows get an automatic reminder today (useAppSends).
- One member: the tabs "MettleUp app | WhatsApp" only when the state is "app" and a place is free. Else WhatsApp, with one line: "{name} does not get messages in the app. Reason: {reason}." (not in the app), "{name} already got this message in the app today." (told) or "{name} may not need this message. Reason: {reason}." (paid, renewed, pays later, automatic reminder today); these last two stand in the yellow note card with "You can still send it on WhatsApp."; the kind of message; the same preview with the words to change; one button.
- One by one on WhatsApp: the member, "1 of 3", a thin progress line, the message, one green button, then "Next: {name}" and "Send again".
- Member page: the four squares, then "Share app link" and "Take photo" (full width on a phone, side by side on a computer). "Archive member" stands at the end of the page; "Restore member" stays at the top for an archived member. The phone number stays as text; "Call" does what the tap on the number did.
- At the build, not in the pictures: the one-by-one page says "sent" when WhatsApp was only opened (a word of today's page). Say "WhatsApp opened" and "{n} opened so far"; changed_words_guard.py then names 6 tests of other pages with "· sent" (HQ payments, Gym talk): they stay right, so the guard needs an answer first.
- Long gym name: one line, cut with "…", and the boxes never leave the page.
- Computer: the preview at the left, "Who gets it" at the right; the buttons at the right of the bar, as in each form.

**D8. When the app part does not show.** Old server (no such function), offline, the member app not switched on for the gym, a trainer: the pages are as today. A failed look: "We could not see who has the app." with "Try again" and the WhatsApp button.

**D9. How long the own words stay.** The fee amount is personal. `_notice_words_forget(p_gym uuid)` empties `gym_message_to.body` and `roster_id` 90 days after the send, run by the nightly keep rules ('gym_message_to' goes from 'linked' to 'gym_fn'; the job of 0136 calls it with the gym). A gym on hold refuses changes (0027), so the function works with `forgeai.hq` on, as the other clean-ups do. Taking a message back empties them at once. So does deleting the person from the list (the same trigger that deletes the WhatsApp marks, 0196), "Remove test member", and a member who leaves the gym in the app.

**D10. Money that waits on this device.** A member with a payment or plan that is not saved yet (R-1183, `heldMoney`) is left out of fees, ending and ended, with "Payment not saved yet" (group "need no message now"). On another device the server's state 'paid' covers it after the save.

**D11. Demo gym.** demoServer.ts answers the three calls with made-up states by the demo's own app members (about 7 of 10 in the app), a real count after the send, and the marks. shop/messageMarks.ts reads no marks in the demo today (line 176): the new marks are read there too, from demoServer only. Nothing leaves the browser.

## Who sees what / Other side

The two tables in the owner summary are the same tables.

## Source of truth and refresh

| Data | Truth | How a page refreshes |
|---|---|---|
| Who the app reaches | `_notice_who` on the server | at each opening of the page, again inside the send |
| Told in the app | `gym_message_to` + `gym_messages` | with the WhatsApp marks (messageMarks.ts: when a page with these lines opens, at Refresh, and every 5 minutes). The send itself never trusts the marks: the server looks again |
| Automatic reminder of today | the phone's rule, worked out in the panel | useAppSends, each 5 minutes |
| The member's words | `member_messages` | pop-up tap, app to the front |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| `_message_quiet` | every gym message, challenge prizes, "Well done" | still works: the calm rule of other messages | supabase/tests/0042, 0196, 0198 |
| `gym_messages` columns | owner_messages, _message_json, HQ, join-up of a new phone (0151) | still works: messages to everyone | supabase/tests/0008, 0025, 0151 |
| `member_messages` | inbox of all app versions | still works: the member's inbox | supabase/tests/0106 and 0242 (shape of the answer) |
| `hq_push_next` (not changed) | pop-ups of messages, offers, replies | still works: pop-ups | deploy/hq tests of push.js, 0242 (title only) |
| WhatsAppQueue, WhatsAppSheet | Members, Today, Your numbers, Visits, member page | still works: WhatsApp one by one | e2e/sent-whatsapp-uat.spec.mjs |
| SendQueueSheet | Messages & offers, AI Assistant | still works: group messages on WhatsApp | e2e/messages.spec.mjs, e2e/assistant-uat.spec.mjs |
| MessagedMark | Members, Today, Visits | still works: who opened WhatsApp | e2e/member-told-right.spec.mjs |
| appSends | WhatsApp pages, Today "Messages to send" | still works: the app sends this too | test/crm/appSends.test.ts |
| `calmNudge`, `capProblem` (shop/messages.ts) | Messages & offers, AI Assistant | still works: the calm line | test/crm/messages.test.ts: a notice is left out of the calm line and counted in the 10 |
| `_report_reach`, `_roster_app_members` (read only) | report requests, trainer pop-ups | not changed | supabase/tests/0205 |
| PUSH_RPCS | deploy/panel/proxy.js | still works: pop-ups | deploy/panel/proxy.test.mjs |
| heldMoney | fee messages | still works: no fee message while a payment waits | e2e/offline-money-said.spec.mjs |
| keep rules | nightly job | still works: the nightly clean-up | supabase/tests/0136 |
| "WhatsApp" words | help articles, tutorials, Hinglish, phone-free e2e tests | still works: help names the real buttons | deploy/panel/helpArticles.test.mjs |

## Android and iPhone

Accepted for now: the member can not copy the UPI ID from the inbox (InboxScreen.tsx shows plain text). The next app release makes the text selectable: one line for Mobile's list. The WhatsApp message keeps its pay link.

The member app does not change. Android rings. iPhone: see D2.

## Live order

1. Panel (it hides the app part until the server has the calls). 2. File 0242. 3. Look: one test send in Crispy Curves to one member who agreed. Undo: 0242 has its own undo text; the panel can stay.
