# Design: app-first-messages

Base: origin/main 09f034fc5. Version 7 (2 January 2027): the nine questions of task 1.0 are answered in D1, D2, D6, D7 and D9. Version 6 (2 January 2027, 10:29, the owner's answer about limits): D4 is new, with its lines in D3, D6, D7, D7b and D11. Version 5 (2 January 2027, after the owner's yes to the look and two more critic looks): D3, D5, D6, D7, D7b and D8 are written again for the new look. Versions 1 to 3 had two critic looks (review.md). Next free migration number: 0242 (0240 waits on a branch, 0241 is live). The builder takes the next free number on the day and uses it everywhere this plan says 0242.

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
- `gym_message_to` gets `body text` (1,000 letters at most, so the server's own words in the language "Both" can never stop a list; 400 is the limit for the desk's own words, refused in the call, D3), `due_key text` (fees only, see below), `person_no int` (the number of the person inside this send: 1, 2, 3; two phones of one person have the same number; it names nobody and is never emptied) and `roster_id text` (the list person this line is about; "told" and the marks read this, so a new phone or a new join does not lose them).
- The title is the same for everybody in the send, so nothing personal stands on a lock screen. `member_messages` gives `coalesce(t.body, m.body)` as the body. Every member app of today reads it with no update.
- `gym_messages.kind` is 'reminder' for fees, ending and ended, and 'announcement' for the other four, because the app knows only its old kinds.
- `gym_messages.body` of such a row is "Ask at the front desk for the details." (Hindi: "ज़्यादा जानकारी के लिए फ्रंट डेस्क पर पूछें।"). No member reads it: after D9 emptied the own words, `member_messages` leaves the message out of the inbox. The owner's list still has the line. Language "Both": the English sentence, an empty line, the Hindi sentence.
- `recipients` of such a row = the number of list PERSONS. "Seen by x of y" counts different `coalesce(person_no::text, member_id::text)`, so two phones of one person count once, and the number stays right after the own words are emptied (D9).
- **An old pop-up does not ring.** The phone looks every 15 minutes and rings for each unread message of the past 7 days. So `member_messages` answers `quiet: true` for a message with a notice when it is older than 24 hours, and for 'fees' also when its `due_key` is another one now. Not when "nothing is due now": a single message "please pay ₹1,500 by 15 Jan" has nothing due on that day and must still ring. The phone then only remembers it (noticeAlerts.ts, `m.quiet`); it stays in the inbox as not read. **A known limit (found by the fresh reader of verify.md, 2 January 2027):** this stops only the phone's own look. The push itself waits at Google for 6 hours (deploy/hq/push.js `TTL`), and Android shows it without the app. So a member who paid in those hours, with the phone off, can still see "Your gym fee is due", without an amount; the message in the app then says that no fee is due. The repair needs HQ to know which message is about a fee, so a change of `hq_push_next` and a deploy of HQ: it is in row F693, not here.
- **An old amount never shows again.** At the send, `due_key` = md5 of the gym's UPI ID and of each unpaid plan with its open rest and its pay-by day (the day itself, not "late" or "later", so the key does not change only because a day passes). "Remind later" is not in the key: it is a note of the desk. When a member reads a fee message, the server makes the key again. The same key: the own words. Another key and nothing is due now: `seen: true` and "No fee is due now. Thank you." (Hindi: "अभी कोई फ़ीस बाक़ी नहीं है। धन्यवाद।"). Another key and something is due: `seen: true` and "This message is out of date. Ask at the front desk what is due now." (Hindi: "यह मैसेज पुराना हो गया है। अभी कितनी फ़ीस बाक़ी है, फ्रंट डेस्क पर पूछें।"). So it is true when the amount changed, and also when only the gym's UPI ID changed: nobody pays to an old UPI ID. A new plan makes another key, so the words of January never come back in February. We never say "paid": a cancelled plan also ends a debt.

**D2. Who gets it: one rule on the server, `_notice_who(p_gym, p_kind, p_people text[])`.** It gives one state for each list person, the first that fits, in three groups:

| Group | State | When |
|---|---|---|
| No message needed | gone | not on the gym's list, or deleted |
| | paid | kind 'fees': nothing is due now (the rule below), and no unpaid plan has a pay-by day after today |
| | later | kind 'fees': nothing is due now, and one or more unpaid plans have a pay-by day (`dueOn`) after today (the rule of logic/feeDue.ts). A booked plan with no pay-by day does not count for this. The answer carries `payBy`, the earliest of these days |
| | snoozed | kind 'fees': something is due now, and EACH plan that is due now has a "remind later" day after today (`dueSnoozeUntil`). With a note on only one of two plans the member gets the message, for all that is due now. This is a note of the desk, not a day the member agreed: it never stands in the member's words. The answer carries the earliest of these days as `payBy` |
| | renewed | kind 'ending': the last day is more than 15 days away. Kind 'ended': the last day is after today. Last day = D6 |
| | not_now | the message is not true on this day. Kind 'ending': the last day has passed, or there is no last day. Kind 'ended': the last day is today, or there is no last day. Kind 'birthday': today is not the birthday. Kind 'anniversary': today is not the day, or it is less than 1 year. A 29 February counts on 28 February in other years (`isBirthdayToday` and `yearsWithGym` of the panel). No birth date or no joining date on the list = not_now |
| | told | a message of the same `notice` went to this `roster_id` on this India day and was not taken back |
| Not in the app | archived | the person is archived ("Has dues" shows them; the app refuses them) |
| | no_app | `_report_reach(gym, person)` (0205) is not 'ok' |
| | no_popup | it is 'ok', but `_roster_app_members(gym, person)` (0073, 0105, 0121) is empty: no address for pop-ups |
| | not_seen | all app entries of that person have a `last_seen` older than 7 days |
| In the app | app | all others |

- **Whose app it is.** Both functions are live and are the rule of today's personal pop-ups; the new code gives the same answer (D3, "Fast for a long list"). They ask for a proven number or the desk's yes, and a shared number counts only when the app entry is surely this person (`roster_id`). So nobody reads the fees of another person. Do not invent another rule.
- **Due now** (`_notice_due_p(gym, person)`, in paise): the sum over the person's plans that are not cancelled, not booked and have no pay-by day after today, of greatest(0, price + joining fee − payments that count − `_paid_waiting_p(gym, plan)`). "Booked" = the first day is after today and the pay-by day is empty or after today (`owedSince` and `isBooked` in logic/membership.ts). Money paid online without a receipt (0210) counts as paid. So with one plan due now and one agreed for later, the message asks only for the first. The list in the panel may then show a bigger number; the page shows the words before the send.
- **One person, all plans later:** the amount and the date of the plan(s) with the earliest pay-by day.
- Two app entries of one person: both get it. The person counts once.
- **Limit that stays:** a member who leaves the gym in the app and joins again on the same day can get the same kind a second time, because leaving deletes the link to the person at once (D9). That promise is worth more. A new phone or a new install without leaving keeps the link (0151 moves the lines).
- 7 days is the number of R-1392 (`APP_SEEN_MS`).
- iPhone members are no_popup until F444 opens. Nothing changes here on that day.
- **Limit that stays, and the words respect it:** the server knows only what the app told it at its last opening. A member who switched pop-ups off in the phone's settings after that still counts as "in the app" until the app opens again or 7 days pass. They do get the message in the inbox, so "get it in the app" stays true; only the ring is missing. We never say "18 phones will ring".

**D3. Calls. The server writes the words, not the browser.**
- `desk_notice_look(p_key, p_kind, p_lang, p_people text[])` gives `{ok, title, full, people: [{id, state, body, payBy, got}]}`. `title` = the title of this send (D6), so the panel has no second copy of the titles. `body` only for state 'app': the words this member will read (`_notice_words`, D6). `payBy` = the agreed day, for state later. `got` only for state 'app': how many messages of this gym reached this person today (D4). `full` = true when the safety stop of D4 is reached. **For exactly one person the states 'later' and 'snoozed' are not used**, in the look and in the send: the person gets the next state that fits, and for state 'app' the body has the words for a later day.
- `desk_notice_send(p_key, p_kind, p_lang, p_people text[], p_once text, p_text text default null)`, 1 to 1,000 people (the look too: the panel asks in parts of 1,000). It works out the states AND the words again under the gym's row lock, sends to 'app' only, and gives `{ok, messageId, sent, notSent: [{id, state, payBy}], again}` (`payBy` as in the look). So the amount is the amount of that second, not of the page. Nobody left: `{ok: true, sent: 0}` and no row. **`p_people` holds only the people that the panel shows under "MettleUp app"**, never the whole list: the server does not know today's automatic reminder (D5) and the payment that waits on this device (D10).
- `p_text` = the desk's own words, for exactly one person, 400 letters at most; with more people it is refused (INVALID). So nobody can send free text to a list, also not with a call from outside the panel.
- `desk_notice_marks(p_key)` gives the newest such message of each list person in the past 3 days: `{memberId, kind, at, byName}`, `memberId` = `roster_id`. It reads the messages; no second table.
- **Fast for a long list.** `_notice_who` reads the numbers, the sharing and the app entries one time for the whole list, not one time for each person (the two live functions count the gym again for each call). It must give the same answer as `_report_reach` and `_roster_app_members`; a test compares them for each person of a made-up gym with shared, unsure, archived and two-phone people. Limit: 1,000 people in less than 3 seconds, look and send. The words and the keys of a list are read in the same way, one time for the whole list (`_notice_words`, `_notice_fees`): a call for each person took 4 and 7 seconds in the cloud (run 53255201651), and the live server stops a call of the panel after a few seconds.
- Who may: owner and front desk (`_owner_gym`). A staff row with a line in `gym_trainers` gets NOT_ALLOWED. A gym on hold gets SUSPENDED for the send; the look and the marks work.
- The title comes from the server's own fixed list (D6), so a fee title can never hold an amount.
- Double tap and lost answer: `_once_begin('desk_notice_send', …)` and `_once_done`, as in 0140. The panel keeps one key for one opening of the page until an answer comes.
- deploy/panel/proxy.js `PUSH_RPCS` gets 'desk_notice_send', so the pop-up leaves at once.

**D4. Warnings in place of limits (the owner's answer, 2 January 2027, 10:29; his words stand in the Gate).**
- **No daily limit that a normal gym can meet.** A list and a send to one person both stand apart: `apart = 'notice'`, added to the check of 0198. They never count in the owner's 10 messages, and not in the 2 for a member and 50 for a gym of 0198. 0198 and `_message_apart` stay as they are: the owner's own personal messages keep their rule (row F693 speaks about those).
- **They always ring.** `_message_quiet` already leaves each row with `apart` out of the count and lets it ring (0198), so no change of that function is needed, and `calmNudge` and `capProblem` of the panel leave these rows out already. The tests prove it.
- **The warning.** The server counts `got` for each person with state 'app': the different rows of `gym_messages` of this gym, of every kind (to everyone, to a group, personal, prize, notice), not taken back, with `coalesce(send_at, created_at)` on this India day and not later than now, that reached an app entry of this person. "Reached" is the rule of `member_messages`: not `to_group`, or a line in `gym_message_to` for that entry; and not older than the entry's `joined_at`. Two phones of one person: each message counts once. The phone's own reminders, offers on the offers page and a trainer's replies do not count. The count is made one time for the whole list, inside the 3 seconds of D3.
- The panel adds up the people of group app with `got` of 2 or more. With 1 or more such people it shows the warning of D6 before the send. It is a warning only: the send button stays the main button, no extra tap, and the server never refuses because of `got`.
- **One safety stop**, only against a fault or a stolen sign-in: 300 rows with `apart = 'notice'` for one gym on one India day, lists and single sends together, rows that were taken back too. Counted under the gym's row lock. The 301st send is refused with TOO_MANY, and the look says `full: true`. A repeat with the same once key still gets its first answer. The number stands one time in the file, in `_notice_full(p_gym)`.
- One person gets one message of a kind a day in the app (state told). That stops a double message; it is no limit for the gym, and WhatsApp stays open for that person.
- **The owner's list "Sent in the app" keeps its old lines.** `owner_messages` gives the newest 100 that count and the newest 100 that stand apart. Many single sends would push prizes and personal messages out of the second 100. So the window of 0198 `partition by z.apart is null` becomes `partition by z.apart is null, z.apart = 'notice'`: three groups of 100.

**D5. Left out by itself: today's automatic reminder.** The panel works it out (logic/appSends.ts, new `autoToday`), because the rule is the phone's own:
- A phone shows at most ONE reminder a day. So `autoToday(view)` first finds the one case of today, in the order of the phone (`AUTO_CASES`): birthday, plan ends today, fee due, plan ends soon, plan ended. Only when that case is the kind of this message, the person is left out. Example: birthday today and fee due today = the phone shows the birthday wish, so the fee message of the desk goes out.
- birthday: the switch is on. ending: 0 days left with `plan_ends_today` on, or the days left are in `plan_ends_soon.days`. fees: today minus the earliest pay-by day of an unpaid plan (30 days back at most, 0127) is in `fee_due.days` (a day before is a minus number). ended: the days since the end are in `plan_ended.days`. anniversary: the switch is on and today is the day. welcome and away: never, because the phone sends them on a day that the panel can not know (welcome one time after the join, "miss you" 14 days after the last visit, off at the start). **Limit that stays:** a new member can get the phone's own welcome and the desk's welcome.
- No test of 18 hours: that is the age of the phone's own reading, and the server does not see it. State 'app' (seen in 7 days) is enough.
- Only for a person with state 'app'. When the look failed (D8), for each person that `useAppSends` counts as reached.
- These people stand under "No message needed" with the reason "Automatic reminder today, if it is on" (a member can switch the reminders off on the phone, and the panel does not know). They are never in "WhatsApp the other {n}": they would get the same message two times on one day (MAIN found it in the pictures, 2 January 2027).
- **The settings are not known.** `useAutoToday()` answers 'waiting', 'failed' or a function. Waiting: the page stays grey. Failed (the switches or the app members were not read): the page of a failed look (D8) with one more line, and no send in the app, because the panel can not keep the promise "nobody is told twice".
- **Gym pop-ups off, reminders on.** "Messages from my gym" and "Reminders from my gym" are two switches on the phone. A member with only the first off is 'no_popup', and the server can not tell this phone from an iPhone, which gets no reminder at all. So they stay in the row WhatsApp, and on the one-by-one page the present line "Their MettleUp app sends them this too, if its notifications are on." tells the desk before the tap. Limit that stays.
- `appSends` (the line "Their MettleUp app sends them this too") speaks about the coming days, and `autoToday` about today only. Do not use one for the other. One addition (browser test of 2 January 2027): for a fee, `appSends` was always false, so the desk did not read the line on the day of the fee reminder. Now it is true for a fee on that day only (`autoToday` = fees), in the one-by-one page, on the page of one member and in the WhatsApp sheet.

**D6. Words.** All in logic/appNotice.ts (panel) and the server's title list. Final words after the member-words pass stand here; the builder copies them.

| Kind | Title (English) | Title (Hindi) |
|---|---|---|
| fees | Your gym fee is due | आपकी जिम फ़ीस बाक़ी है |
| ending | Time to renew your gym plan | जिम प्लान रिन्यू करने का समय |
| ended | Your plan has ended | आपका प्लान ख़त्म हो गया है |
| birthday | Happy birthday! | जन्मदिन की शुभकामनाएँ! |
| welcome | Welcome to the gym! | जिम में आपका स्वागत है! |
| away | We miss you at the gym | जिम में आपकी कमी महसूस हो रही है |
| away, only in a send to one person who joined in the past 30 days | How is your training going? | आपकी ट्रेनिंग कैसी चल रही है? |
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

These are the first sentences of today's WhatsApp messages. The app message leaves out the plan's name, the longer-plan offer, the UPI pay link and the sign line (the gym's name stands above each message). Date in ending and ended = the last day of all gym plans that are not cancelled; a member who has only PT packs: the last day of those (the rule `gymTerms` in logic/pt.ts). No day at all = state not_now, no message. "30 days" = `SETTLING_IN_DAYS`. Language "Both": the English title, then the English and the Hindi body with an empty line between.

Panel words. English here; the Hinglish of each line without (new) stands in `lang/hinglish.ts` on the branch try/f687-design. The Hinglish of a (new) line stands behind it.

| Where | Words |
|---|---|
| Button on a list | "Message all {n}" |
| Page title | "{kind} · {n} members", "{kind} · 1 member" |
| Above the pop-up | "{name} sees this on the locked phone" |
| Above the message | fees: "In the app. Only here they see the amount."; else "In the app"; WhatsApp: "{name} sees this on WhatsApp" |
| Title of the rows | "Who gets it" |
| Row 1 | "MettleUp app" with "All with one tap", after the send "Sent just now", told before "Sent today" |
| Row 2 | "WhatsApp" with "You send one by one" |
| Row 3 | "No message needed" with the one reason, or "Tap to see why" |
| In an open row | "Show all {n}"; (new) "Send to these {n} on WhatsApp" = "In {n} ko WhatsApp par bhejo"; (new) "Send to this member on WhatsApp" = "Is member ko WhatsApp par bhejo"; in the row "MettleUp app" before the send, because the app button has the same people (new): "WhatsApp these {n} instead" = "In {n} ko WhatsApp hi karo", "WhatsApp this member instead" = "Is member ko WhatsApp hi karo" |
| Reasons, not in the app | "No MettleUp app", "Notifications are off, or it is an iPhone", "App not opened for 7 days", "Archived member" |
| Reasons, no message needed | (new) "Automatic reminder today, if it is on" = "Aaj automatic reminder, agar on hai", "Told in the app today", (new) "No fee is due" = "Koi fees baaki nahi" (in place of "Paid already"), "Renewed already", (new) "This message does not fit today" = "Yeh message aaj fit nahi hota" (state not_now), "Pays by {date}", (new) "You set a reminder for {date}" = "Aapne {date} ka reminder rakha hai", "Payment not saved yet", "Not on the list any more" |
| Main button | "Send to {n} in the app", "Send to 1 member in the app"; during the send "Sending…" |
| WhatsApp button | "WhatsApp the other {n}, one by one", "WhatsApp the other member", "WhatsApp these {n}, one by one", "WhatsApp all {n}, one by one" |
| After the send | "Sent to {n} members in the app.", "Sent to 1 member in the app."; under it "Now WhatsApp the others."; (new) "{name} did not get it. See the reason below." = "{name} ko nahi mila. Wajah neeche dekho."; (new) "{n} members did not get it. See the reasons below." = "{n} members ko nahi mila. Wajah neeche dekho."; button "Done" |
| Told before, others are left | "1 member already got it in the app today.", "{n} members already got it in the app today." |
| Nobody in the app | "Nobody on this list gets messages in the app, so they all go on WhatsApp." |
| Nobody needs it | "Nobody on this list needs this message now." with "See the reasons below." |
| Members who got 2 or more messages today (warning, before the send) | (new) "{n} of these members already got 2 or more messages from your gym today." = "In mein se {n} members ko aaj aapke gym se 2 ya zyada messages mil chuke hain."; (new) "1 of these members already got 2 or more messages from your gym today." = "In mein se 1 member ko aaj aapke gym se 2 ya zyada messages mil chuke hain."; one person, on a list of 1 or on the page of one member (new): "{name} already got 2 or more messages from your gym today." = "{name} ko aaj aapke gym se 2 ya zyada messages mil chuke hain."; under each of them (new) "Members who get many messages start to ignore them." = "Jin members ko bahut messages milte hain, woh unhe padhna chhod dete hain." |
| Safety stop, a list | (new) "Your gym already sent 300 messages in the app today. That is the most for one day." = "Aapke gym ne aaj app mein 300 messages bhej diye. Ek din mein itne hi ja sakte hain." with "Send it on WhatsApp now. {n} of these members can get it in the app tomorrow." (1: "Send it on WhatsApp now. 1 of these members can get it in the app tomorrow.") |
| The look failed | "We could not see who has the app." with "Try again, or send it on WhatsApp."; button "Try again"; (new) "1 member is left out. Reason: {reason}." = "1 member ko chhod diya. Wajah: {reason}."; (new) "{n} members are left out. Reason: {reason}." = "{n} members ko chhod diya. Wajah: {reason}."; the reminder settings were not read (new): "We could not read today’s automatic reminders, so some members may get this two times." = "Aaj ke automatic reminders nahi dikhe, isliye kuch members ko yeh do baar mil sakta hai."; it stands inside the red box, because it is the biggest risk of this page |
| More than 1,000 people get it in the app | (new) "Send to the first {n} in the app" = "Pehle {n} ko app mein bhejo" |
| The send has no answer | "We could not confirm that it was sent." with "Tap “Try again”. Nobody gets it twice."; button "Try again" |
| One member, title | "Message {name}"; tabs "MettleUp app" and "WhatsApp" |
| One member, box | "In the app, with the amount (you can change it)", "In the app (you can change it)", "Message (you can change it)" |
| One member, buttons | "Send in the app", "Send on WhatsApp"; after the send "Sent to {name} in the app." |
| One member, why not in the app | "{name} does not get messages in the app. Reason: {reason}.", "{name} already got this message in the app today.", "{name} may not need this message. Reason: {reason}." with "You can still send it on WhatsApp." |
| One member, the server is slow | (new) after 2 seconds, above the WhatsApp message: "Looking for {name} in the app…" = "{name} ko app mein dhoondh rahe hain…"; it goes away with the answer. While another kind or language is asked, the grey box says (new) "Getting the message…" = "Message aa raha hai…" |
| One member, safety stop | (new) "Your gym already sent 300 messages in the app today. That is the most for one day. Send this one on WhatsApp." = "Aapke gym ne aaj app mein 300 messages bhej diye. Ek din mein itne hi ja sakte hain. Yeh WhatsApp par bhejo." |
| One member, more than 400 letters | (new) "This is too long for the app. Take out {n} letters, or send it on WhatsApp." = "App ke liye yeh bahut lamba hai. {n} letters kam karo, ya WhatsApp par bhejo." (1: "Take out 1 letter, or…" = "1 letter kam karo, ya…") |
| One by one on WhatsApp | "{kind} · one by one", "{i} of {n}", "Send on WhatsApp", "Next: {name}", "Open WhatsApp again" (words of the panel, in place of "Send again"), "Skip", "Back", "Done", "{n} without a full mobile number left out", "Nobody on this list has a full mobile number."; (new) after the tap "WhatsApp opened" = "WhatsApp khula", and "{n} opened so far" = "Ab tak {n} khole" in place of "sent" and "{n} sent so far": the panel knows only that WhatsApp was opened |
| Mark | (new) "{name} told them in the app: “{kind}” ({when})" = "{name} ne app mein bataya: “{kind}” ({when})"; without a name (new) "Told in the app: “{kind}” ({when})" = "App mein bataya: “{kind}” ({when})" |
| Sent list (owner) | (new) "{kind} · each member got their own message" = "{kind} · har member ko apna message"; (new) "Sent by {name}" = "{name} ne bheja" |
| Messages & offers, personal | (new) "Goes to the app first. WhatsApp is there for the members the app does not reach." = "Pehle app mein jata hai. Jin tak app nahi pahunchta, unke liye WhatsApp hai." |

A refused send (the server answered with an error, for example a gym on hold) shows `errorWords(e)` of shop/logic.ts, the words of other refused saves, in the red box at the top; the main button stays and can be tapped again, and the WhatsApp button stays. The same on the page of one member.

**D7. Screens: what they do.** How they look stands in D7b.

*The three groups of a list* (`logic/appNotice.ts`, pure, `sortPeople(look, views, {held, autoToday, kind})`). For each person, the first that fits:
1. server state gone, paid, later, snoozed, renewed, not_now or told: group none (told is shown in row 1, see below).
2. `heldMoney` has the member and the kind is fees, ending or ended: group none, reason "Payment not saved yet".
3. server state archived, no_app, no_popup or not_seen: group WhatsApp, with the reason.
4. server state app and `autoToday(view)` is this kind: group none, reason "Automatic reminder today, if it is on".
5. else: group app.

*List page* (`ui/AppNoticeSheet.tsx`), one opening = one list that does not change, one once key:
- "Send to {n} in the app" sends the ids of group app only. "WhatsApp the other {n}" opens `WhatsAppQueue` with group WhatsApp only.
- Row 1 shows group app before the send, and after the send the ids that were sent minus `notSent` ("Sent just now"); its number is the number in the title. Members who were told earlier stand in row 3 with "Told in the app today". Only when nobody is left for the app and nothing was sent now, row 1 shows the told ones with "Sent today".
- After a send with `notSent`: each of these people moves to the group of the new state with its reason, and the line "{n} members did not get it…" shows. After a send with `sent: 0` the page looks again and shows the page that fits; it never says "Sent to 0".
- **Nobody is lost for WhatsApp.** Today's button offers WhatsApp for the whole list, and the owner said "With an option to send it on WhatsApp too". So at the end of the open row 1, and of the open row 3, a quiet button "Send to these {n} on WhatsApp" opens `WhatsAppQueue` with the people of that row, without paid, renewed, not_now, gone and not saved yet. With 0 such people the button does not show. Closed rows look as in the pictures the owner said yes to.
- **The warning of D4** stands at the top of the page, above the language and the pop-up, in the yellow note card. It shows only while the app button is there to tap: not after the send, not when nobody is left for the app, not at the safety stop, and not after a failed look. {n} counts only group app. With parts of 1,000 it counts the part that the button sends.
- Safety stop reached (`full` is true and group app has 1 or more people, or the send is refused with TOO_MANY): the same yellow card with the words of the safety stop, no app button, and the WhatsApp button has group WhatsApp and then group app. The warning does not show beside it.
- Group app above 1,000: the button says "Send to the first 1,000 in the app"; after the send the page looks again and offers the rest. Each part is one list.
- The name of the WhatsApp button: "all" when it holds the whole list; "the other" when an app button shows on the page, after a send, and when somebody was told today; "these" in each other case (nobody in the app with somebody in row 3, the safety stop, the failed look).
- The language is asked again from the server at each change. During that time the main button is off and the box keeps its height.
- **Members page, the line of each member.** While a list with a ready message is open, each row has `MessagedMark` (the line "Meena told them in the app…" or "Meena opened WhatsApp…"), and the page reads the marks (`useMessageMarks()`). Today this page has neither. Until the marks answered, the list button says "Message all {n}"; when the server does not have 0242 it says "WhatsApp all {n}, one by one" (D8).
- `WhatsAppQueue` opens in place of the page, as in the pictures; "Done" closes all.

*One member* (`ui/MessageSheet.tsx`, with `startWith` like WhatsAppSheet today). It replaces `WhatsAppSheet` on all four pages: MemberDetail, TodayNeeds, OwnerNumbers, Attendance. The component `WhatsAppSheet` goes away; `SendLink` and `WhatsAppQueue` stay in that file.
- It asks `desk_notice_look` for each kind and language that is opened, and keeps the answers of this opening. It never shows the words of another kind while it waits: the box is grey until the answer.
- The tabs show only when the group of this person is app and `full` is false. Else the WhatsApp way opens with the line of D6. With `got` of 2 or more the warning of D4 stands under the tabs in the yellow note card, on the tab "MettleUp app" only; the button works as always. The yellow note card is for group none (without told); a plain line for the others.
- "Send in the app" gives `p_text` only when the desk changed the words. Above 400 letters the button is off and the line of D6 shows at the box.
- Refused with TOO_MANY, and a send with `sent: 0`: it looks again and shows the page that fits. Never "Sent" without a send. No answer: the same red box and "Try again" as on the list, with the same once key. A change of the kind, the language or the words makes a new once key only after an answer came.
- Told today and the safety stop: the line about "told" shows.
- **WhatsApp never waits long.** The page is grey for 2 seconds at most. After that the WhatsApp way shows and works. When the answer comes later, the tabs appear, and the page stays on WhatsApp.
- No full mobile number: "Send on WhatsApp" is off and today's line stays ("This mobile number is not complete, so WhatsApp can’t open it. Tap Edit on their page to fix it."). The app way still works.
- The buttons that open it say "Message": the member page (a square), and in Your numbers the link "WhatsApp" (`aria-label` "Message {name}"). Today and Stopped coming say it already.

*Messages & offers, personal* (`shop/MessagesSection.tsx`): under "On WhatsApp" stands a new first button "Message all {n}" (primary, opens `AppNoticeSheet` with `queuePeople` and `personal.waKind`). The button "WhatsApp one by one ({n})" stays under it as the quiet one (ghost), with its list that goes on where it stopped. **The two share who is done:** `AppNoticeSheet` gets `onDone(ids)` and calls it after a send (the sent ids) and at each tap in its `WhatsAppQueue`; this page writes them with `saveDone` under the signature of the message (logic/sendQueue.ts), so "WhatsApp one by one" starts at the first member who got nothing. The line of D6 takes the place of "Sent on WhatsApp only, one member at a time, each with their own name and dates.". Old server or no cloud: as today, with the old line.

*The rest*
- The Sent list: `whatsAppLeft` (shop/messages.ts) gives nothing for such a send, else the owner reads the wrong hint "Some members of this group may not have the app". `sentFromRow` reads `notice` and `byName`.
- The new marks have their own reading and their own "not on this server" switch in shop/messageMarks.ts. A server without them never hides or stops the WhatsApp marks.
- `MessagedMark` shows the newer of the two marks (WhatsApp opened, told in the app).
- The AI Assistant changes nothing: its messages to a group are one text for all, and it sends them in the app first today ("Send now to 2 members", then WhatsApp for those without the app). It has no personal fee list. Its help text that names the WhatsApp buttons is in task 3.2.

**D7b. Screens: the look (owner yes 2 January 2027).** The pictures: run 53241918145, commit 0d2643022 of try/f687-design. The code there is the start of the build for these files, and only these: `ui/NoticeParts.tsx`, `ui/AppNoticeSheet.tsx`, `ui/MessageSheet.tsx`, `ui/WhatsAppSheet.tsx`, `ui/Fold.tsx`, `ui/icons.tsx`, `ui/screens/MemberDetail.tsx`, `ui/screens/Members.tsx`, `index.css`, `lang/hinglish.ts`, `logic/appNotice.ts`. `docs/changes/R-1438.json` comes too and is then changed (task 2.0). **Never take over** from that branch: `logic/feedPanel.ts` (it switches the feed on for a film), `e2e/support.mjs` (other dates), `e2e/today-calm.seed.mjs`, `e2e/design-pics.spec.mjs`, `.github/workflows/design-pics-tryout.yml`. Each line "PICTURES ONLY" goes away. `apps/dashboard/DESIGN.md` describes the old landing page: do not use it.
- Parts of the panel, with no change of size, colour or round corner:
  - rows of "Who gets it": `Fold` (the rows of Today), with two small additions: a sign in place of the icon, and the number of people;
  - message box: the box of the one-by-one list (`SendQueueSheet`); the box to change the words: kit `TextField` with `autoGrow` (without it the last line, the UPI ID, is hidden);
  - language: `LanguagePicker`; app or WhatsApp: `ChipToggle variant="tabs"`; kind of message: `ChipToggle`;
  - buttons: kit `Button` (primary, ghost) and the green of `SendLink`;
  - "it worked": the round sign and title of the Saved page (`JoinedNote`); "nobody needs it": `EmptyState`; fault: `ErrorBanner`; the warning, the safety stop and "may not need it": the note card with the yellow edge (as on the member page);
  - Message, Call, Check in, Member card: the squares of Today's quick buttons (`QuickActions`), two in a row.
- New parts, each with its reason: the pop-up of the locked phone (it shows that the amount is not on the locked phone); the waiting page (no page of the panel has one, and without it the page jumps).
- List page, top: the language, the pop-up, then the message in the app; when the next step is WhatsApp, the WhatsApp message. Middle: the rows; a tap opens names and reasons (8 names, then "Show all {n}"), then the quiet button of D7. Bottom: a bar that stays in view with one main button. After the send: the round sign, the title, the rows, and the green WhatsApp button as the main one, with "Done". The message is not shown again there.
- One member: tabs, kind of message, preview with the words to change, one button.
- One by one on WhatsApp: the member, "1 of 3", a thin progress line, the message, one green button; after the tap "WhatsApp opened", "Next: {name}" and "Open WhatsApp again".
- Member page: the four squares, then "Share app link" and "Take photo" (full width on a phone, side by side on a computer). "Archive member" stands at the end of the page, after the last card, with "Remove test member" (test gym only); "Restore member" stays at the top for an archived member. The phone number stays as text; "Call" does what the tap on the number did.
- Long gym name: one line, cut with "…", and the boxes never leave the page.
- Computer: the preview at the left, "Who gets it" at the right; the buttons at the right of the bar, as in each form.
- The word "sent" of the one-by-one page goes away (D6). `scripts/ci/changed_words_guard.py` then names 6 checks of other products that also say "· sent" (HQ payments: hq-pay-uat 157 and 159, apps/hq logic.test 506, 507, 521; the app's Gym talk: sub-gym-talk-send.yaml 187). They stay right. Tried on 2 January 2027: the guard looks for the old word only in the code of the app, the panel and the packages, not in the pages of HQ. The repair is in the guard: its search also reads `apps/hq/public/` (task 2.9).

**D8. When the app part does not show.**

| Case | How the panel knows | What shows |
|---|---|---|
| The server does not have 0242 | `isNoSuchFunction` of the look, or of the marks (new `noticesOff()` in shop/messageMarks.ts) | The list button says "WhatsApp all {n}, one by one" and opens `WhatsAppQueue` with the whole list. One member: the WhatsApp way, no tabs and no line. Messages & offers as today |
| The member app is not switched on for the gym | `useShop().cloud` is null | the same |
| No online sign-in on this device ("Start demo", a gym that is only on this device) | no session key, so nobody can be asked | the same (found by the browser test of 2 January 2027: the page said "We could not see who has the app." and "Try again" could never help) |
| No internet | `useOffline()` | the list button and the square "Message" are off with "Needs internet", as today |
| A trainer | the WhatsApp buttons of the front desk's pages | the same; no app button and no fault line (NOT_ALLOWED counts as "no messages in the app here") |
| The look has no answer or is refused | any other error of the look | list: the red box of D6, "Try again", and WhatsApp for the list without the people of `autoToday` and of `heldMoney`; one line for each of the two reasons with its number. With 0 people left only "Try again" shows. Were the reminder settings not read: the line of D6, and WhatsApp for the list without `heldMoney`. When the server did answer about these people, nobody of "No message needed" is offered either (told, paid, pays later, renewed, does not fit, gone), each reason with its number; a later day has one short reason, (new) "Pays on a later day" = "Baad mein pay karenge" (2 January 2027, after verify.md). One member: the line "We could not see who has the app.", the WhatsApp way, and a quiet button "Try again" |

**D9. How long the own words stay.** The fee amount is personal. `_notice_words_forget(p_gym uuid)` empties `gym_message_to.body` and `roster_id` 90 days after the send, run by the nightly keep rules ('gym_message_to' goes from 'linked' to 'gym_fn'; the job of 0136 calls it with the gym). A gym on hold refuses changes (0027), so the function works with `forgeai.hq` on, as the other clean-ups do. Taking a message back empties them at once. So does deleting the person from the list (the same trigger that deletes the WhatsApp marks, 0196), "Remove test member", a member who leaves the gym in the app, and a member under 18 who deletes the shared data (`gym_member_under18_delete`, newest live text; counted text swap). Each of these clean-ups runs with `forgeai.hq` on, else a member could not leave a gym on hold. They empty `body`, `due_key` and `roster_id`; `person_no` stays.

**D10. Money that waits on this device.** A member with a payment or plan that the server refused, so it is not saved yet (R-1183, `heldMoney`; a payment that only waits for the internet goes up by itself in a moment, and is not in it), is left out of fees, ending and ended, with "Payment not saved yet" (row "No message needed"). On another device the server's state 'paid' covers it after the save.

**D11. Demo gym.** demoServer.ts answers the three calls with made-up states by the demo's own app members (about 7 of 10 in the app), a real count after the send, and the marks. `full` is always false, and `got` is the number of such messages the visitor sent to this person in this visit, so the warning comes with the third kind. shop/messageMarks.ts reads no marks in the demo today (line 176): the new marks are read there too, from demoServer only. Nothing leaves the browser.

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
| `gym_messages.apart` gets the value 'notice' | every gym message, challenge prizes, "Well done" | still works: the calm rule of other messages | supabase/tests/0042, 0196, 0198 |
| `gym_messages` columns | owner_messages, _message_json, HQ, join-up of a new phone (0151) | still works: messages to everyone | supabase/tests/0008, 0025, 0151 |
| `member_messages` | inbox of all app versions | still works: the member's inbox | supabase/tests/0106 and 0242 (shape of the answer) |
| `hq_push_next` (not changed) | pop-ups of messages, offers, replies | still works: pop-ups | deploy/hq tests of push.js, 0242 (title only) |
| WhatsAppQueue, WhatsAppSheet | Members, Today, Your numbers, Visits, member page | still works: WhatsApp one by one | e2e/sent-whatsapp-uat.spec.mjs |
| SendQueueSheet | Messages & offers, AI Assistant | still works: group messages on WhatsApp | e2e/messages.spec.mjs, e2e/assistant-uat.spec.mjs |
| MessagedMark | Members, Today, Visits | still works: who opened WhatsApp | e2e/member-told-right.spec.mjs |
| appSends | WhatsApp pages, Today "Messages to send" | still works: the app sends this too | test/crm/appSends.test.ts |
| `calmNudge`, `capProblem` (shop/messages.ts) | Messages & offers, AI Assistant | still works: the calm line | test/crm/messages.test.ts: a notice is left out of the calm line and of the 10 |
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

## Read before the build (task 1.0, 2 January 2027, code of origin/main f8408b85f)

| Part that no critic read | What it means for this change |
|---|---|
| iPhone code (iphoneGymAlerts.ts) | `OPEN = false`: an iPhone saves no push address, so `_roster_app_members` is empty and the state is no_popup. No code of ours asks for the kind of phone. |
| Refunds and discounts at the save | There is no "refund" of a fee in the records: a payment is taken back with `voided`. A discount is inside `priceP`. So the due amount is price + joining fee - payments that are not voided (0210 does the same), and a voided payment changes `due_key` by itself. |
| demoServer.ts | `owner_messages`, `owner_send_message` and `owner_withdraw_message` work in memory, and an unknown call answers PGRST202. The three new calls need their own cases, and a demo send must also stand in `sent` with `notice`, `byName` and `apart`. |
| Help articles | 'send-messages-to-members' says "Only the owner can send." and 'who-was-messaged' has the sentence about the 3rd message, as task 3.2 says. The first one also says "App limits: 10 messages a day": it speaks about the owner's own messages. |
| Readers of `gym_messages` in HQ | None in apps/hq and deploy/hq. HQ gets a message only from `hq_push_next`: title, and as body `gym_messages.body`, so the fixed sentence of D1 and never the own words. |
| Delete of a member under 18 (0101, 0112) | It deletes nine tables of the member, not `gym_message_to`, and it does not set `left_at`. So D9 does not empty the own words in this case (question 8 in tasks.md). |
| 0189 and 0151 (join-up of a new install) | `_member_join_into` moves each row that points at the old entry, `gym_message_to` too, BEFORE it sets `left_at`. So the own words and `roster_id` go to the new phone, and a rule on `left_at` finds only rows that clashed. Older messages come as seen on the new phone, so an old fee message does not ring there. |
| 0027, gym on hold | `gym_message_to` refuses each UPDATE of a gym on hold, but a member may still leave such a gym. So the rule that empties the words at `left_at` must run with `forgeai.hq` on, as the nightly one, or the leave itself would fail. |
