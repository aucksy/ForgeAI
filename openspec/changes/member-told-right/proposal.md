# The member and the desk are told the right thing (change id: member-told-right)

Read against the folder wt-admin-f484, commit 30cae7b7e (24 Dec 2026). Nothing here was run; every fault is read in the code. Repaired after review 1 (24 Dec 2026), read again in the folder wt-admin-callme.

## Owner summary

**What goes wrong today.**
1. Asha has a gym plan until 30 June. The desk sells her a training pack that ends later. Her app then shows the pack as her plan, with the pack's last day. Her "plan ends" reminder comes for the wrong day. A pack that is booked to start during the plan stops the reminder.
2. The desk asks Asha in her app to pay ₹1,500, then takes the cash. When you use "Collect payment" with internet, the panel already takes the request away. It stays, for up to 30 days, in four cases: the cash was saved without internet, the server did not answer, the plan was cancelled, or the cash was saved through the AI assistant (also with internet). Asha can then pay a second time.
3. The desk sends Asha a WhatsApp. No other person at the desk can see that. The next one sends it again.
4. Today says "Remind them" and "Send a wish", also for members whose app does it by itself. They get two messages.
5. "Gym closed today" makes no phone ring when it is the third message of the day. Two "Well done" notes to two single members are enough to cause that.

**What changes for you.**
1. The app shows the gym plan and its true last day. The training pack stands under it: "Personal training: 3 of 12 used, with Ravi." A pack that ends after the gym plan also stands there as "Next", because it may be the renewal.
2. The request goes away by itself as soon as the panel that took the cash has internet. It also goes away when you cancel the plan, and when the AI assistant saves the cash. A request that another desk made after the cash stays.
3. Next to a member you read "Asha K opened WhatsApp: Plan ending, 10:40 am", on every device of the gym, for 3 days. The panel knows that WhatsApp was opened, not that Send was tapped, so it says only that.
4. Today counts the members whose app does not do it. The Messages page and the WhatsApp button on the Members lists leave the others out and say how many. One tap adds them. A member who has not opened the app for 2 days stays in the "plan ends" list, because that phone may stay silent.
5. "Gym closed" always rings. A note to one single member no longer uses up the day for messages to many. The note itself follows today's rule: from the third message of the day it is silent. **Know this:** one member can now get up to 4 ordinary pop-ups on one day, before it was 2: two notes to that member alone, and after them two messages to everybody. The automatic "you won" message of a challenge with one winner counts as such a note. "Gym closed" comes on top, and is silent only when 10 messages already stand on that day.

**You will notice:** the members need no app update. Old app versions show the right plan too.

**Cost.** ₹0. One database step (0196) and one panel deploy, each on your yes. No app release, no new screen.

**Two questions for you:**

**Question 1. Should the desk's reminder list leave out members whose own app already reminds them?**
What it is: the Today page of the gym panel tells the desk "5 plans end in the next 7 days. Remind them", and a tap opens a WhatsApp list. Why now: the member app also sends its own "your plan ends soon" reminder, so many members get two messages. You chose on 16 Nov to leave such members out for birthdays; plan reminders are about money, so I ask again.
- **A: leave out the members whose app reminds them.** No double messages. The panel leaves a member out only when the member opened the app in the last 2 days, because the phone goes silent when the app has not been opened for longer. One gap stays: a member who opens the app but switched off its reminders gets nothing from either side, because the panel cannot see that switch. The page says how many are left out, and one tap adds them. Cost: ₹0.
- **B: keep every member in the list, as now.** Nobody is missed; many members get two messages about the same thing. Cost: ₹0, and that part is not built.
- **My pick: A.** The 2-day limit keeps the members most likely to leave in front of the desk.

**Question 2. Which gym messages should always make members' phones ring, also late in a busy day?**
What it is: since 30 Oct, on your word, phones stay silent from the third message that a gym sends in one day; the message only stands in the app. Why now: "Gym closed today" is also silent when it is the third one, and members then stand before a closed door. This changes your own rule, so I need your word.
- **A: only "Gym closed" always rings.** Every other message stays silent from the third one. A gym closes a few times a month, so it cannot become noise.
- **B: "Gym closed" and "Timing change" always ring.** Nobody comes at the wrong hour, but there is one more kind of message that a gym can use too often.
- In both, a note to one single member (for example "Well done") no longer counts toward the two loud messages to many members. Such a note itself follows today's rule: after two messages in a day it arrives silently. The limit of 10 messages a day stays. Cost of A and of B: ₹0.
- **My pick: A.**

**Decided by me, as nothing changes for anyone:** when the gym plan has ended and a paid training pack still runs, the app goes on showing the pack, and the member can still ask the trainer. The desk sees the ended plan in the panel.

**Know this:** the saved data cannot tell a renewal with training in it ("Quarterly + PT") from an extra training pack. So the app never tells such a member to renew: when the pack ends after the gym plan, the app shows it as the next plan and sends no "plan ends" reminder. A member who paid for a renewal never reads "Renew at the desk". A member who only bought an extra pack gets no reminder from the app; the desk's list on Today keeps that member, so the desk can ask. Today that member gets no reminder before the gym plan ends either. One case reads less well than today: a renewal with training that was started a few days before the old plan ended, with a small gym plan sold after it. The app then names the small plan first and the renewal as "Next", until the small one ends. No money and no day is lost.

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | Who was messaged, by whom and when; counts without the members whose app does it; "Gym closed" that rings | Add the left-out members with one tap; cancel a plan and its request goes too |
| Front desk | Who was messaged; the same words under the numbers on Today | Message, collect, sell a pack |
| Trainer | Who was messaged, on the pages a trainer can open | Message from those pages |
| Member with the app | The gym plan and its last day, with the pack below; no request for money that is paid | Renew, ask the trainer |
| Member with no app | Nothing new | Gets the desk's WhatsApp, as today |
| HQ | Nothing | Nothing |

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The desk sells a pack | Member | "My membership" and the reminders of the app | When the app next reads: at the next opening of the Gym page |
| The desk saves cash without internet | Member | The request leaves "Pay your gym" | Within 60 seconds after the panel has internet again and is open |
| The AI assistant saves cash | Member | The same | Before the cash is saved, with internet |
| The desk cancels a plan | Member | The same | Within 5 seconds, with internet |
| Someone opens WhatsApp for a member | Every desk of the gym | The line next to the member | This device at once; the others when they open a page or a message box, or tap Refresh; a page that stays open reads every 5 minutes |
| The owner sends "Gym closed" | Members with the app | A phone pop-up | About a minute, as other messages |

## Mentor view

- **Item 1 is the one to build first.** It tells a member a wrong date about something they paid for. It is a small change of one server answer, and old apps get it too.
- **Item 2 is mostly gone.** Since 14 Nov the panel closes the request before it saves cash (R-550). The line in the list names the words of the pop-up, not a fault. What is left: the cases without an answer, a cancelled plan, and cash through the AI assistant, which never closed it. **If you want to drop one, drop this one.** I keep it because it is about money and it is one small part of the panel. I did not build a server that works out all dues again: too big for a rare case.
- **Item 3 has the most value for each day, and the most parts.** Simpler than a message history: one line, for 3 days, no page. It never blocks a second message.
- **Item 4 has a second half that the list does not name:** the birthday line on Today counts only the members without an automatic wish, but the page behind it lists all. Without that repair the double message stays.
- **Item 5 is rare, but the day it happens members stand before a closed door.** It is one short rule.
- **What not to build now:** a silent rule for each member, a count of real WhatsApp deliveries (WhatsApp does not tell us), and a pop-up that goes away from the phone's list by itself.
- **Risk:** the line of item 3 can be read as "sent". So the words say "opened WhatsApp".
- **My recommendation:** all five in one change, item 2 in its small form.

## Root cause

**1:** the server's answer takes the plan that ends last. Training packs came to the panel with their own rule (a pack never decides the gym status), and nobody listed the member app as a place that needs that rule. Stage: impact map. Type: SAME-FACT-TWO-RULES.
**2:** closing the request was planned for the good case with internet. Stage: user states (offline, no answer, cancelled). Type: GOOD-CASE-ONLY.
**3:** "done" was kept in one browser, for one person who works through a list. Stage: the other side of an action (two desks). Type: OTHER-SIDE-NOT-TOLD.
**4:** R-608 repaired the birthday idea and one line on Today. The tiles, the ending line and the page behind the button were not listed. Stage: "which other places say this". Type: FAMILY-NOT-FIXED, a repeat.
**5:** the calm rule of 30 Oct counts messages of the gym, not what a member gets, and knows no urgent kind. Stage: user states. Type: GOOD-CASE-ONLY.
**Fix for the stage:** the database test holds one example table for "gym plan and pack" that uses the same cases as the panel's own test, and a source test names every place on Today that asks the desk to message. Run again on the old plan, the table shows the wrong row for a pack that ends later. The builder adds these rows to D:/Brain/Dev-Framework/gap-register.md with this change id.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| "the birthdays are set to be automated but the AI assistant is still suggesting that" | R-608, 16 Nov 2026 | desk-messages: members whose app wishes them are left out, now on the page too |
| "from the 3rd message of the day members get no phone pop-up, and the daily maximum is 10" | R-195, 30 Oct 2026 | Kept, with the two exceptions of item 5; his answer to question 2 is needed because this changes his own rule |
| Offers and events: 1 a day, 3 a week | 0025 | Unchanged |
| "If there's a communication coming from the gym to the user, there has to be a notification around it." | 14 Nov 2026 | Unchanged; the pop-up for a payment request stays |
| A member never sees an amount in a reminder | R-893, 4 Dec 2026 | Unchanged |
| A booked renewal gets no "plan ends" | R-1186 | Unchanged. In the app a pack counts as the renewal only when it ends after the gym plan; in the panel a pack never does, as today |
| The desk never takes money twice (paid online a moment ago) | R-550 | Unchanged |

## Not in it

- The member app's payment card that reads again by itself while the member stands at the desk: it can show the old amount until the member comes back to the Gym page. It needs an app release, so it is a change of its own, "pay-card-reads-again" (end of design.md), and gets a tracker row.
- A request pop-up that already stands in the phone's list. A tap opens the Gym page, which shows the truth.
- The rows in the list that stand near: a member is not told of a booked training session; packs on the gym web page.
- The AI assistant's "Send them a renewal reminder" still covers every member whose plan ends. The owner sees the whole group in the draft and confirms it, and the assistant can already be asked for fewer. The same rule there would change its list, its words and its count, so it is a change of its own.
- When the old plain plan has ended, the panel calls a member with a running "Quarterly + PT" "Expired" (logic/pt.ts:65-68), as today; the cure is a choice "includes gym entry" at the sale, a change of its own with a tracker row.
- Receipts, payment links, membership cards, invitations and enquiries on WhatsApp get no "opened WhatsApp" line.
- No new design: one line of words beside a member, new words under two numbers, one line with a button on the Messages page. Nothing goes away except double messages.

## Impact

supabase: migrations/0196_member_told_right.sql and tests/0196_member_told_right.sql, tests/security.sql (two names). apps/dashboard: shop (birthdayAuto, messages, MessagesSection, api, new messageMarks), assistant (plan, execute, ui/useConversation), logic (new messageMarks, new autoCover, new feeAsks), pay (useDeskPay, paidOnlineJob, payApi, CollectOnline), ui (WhatsAppSheet, SendQueueSheet, new MessagedMark), ui/screens (Today, Attendance, MemberDetail, Members), lang/hinglish, logic/whatsNew. deploy/panel: helpArticles, pay.js (`settleForDesk` only) and payAngles.test.mjs. docs/system-map. No file of deploy/hq or apps/hq. apps/mobile: tests only (the app code does not change).

Order of going live: the database step first, then the panel. The panel works without the database step as it does today.

## Gate

- Lane: Full (money words, member data, reminders and alerts change)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: open. The two questions above wait for his answer.
- Critic review: review 1 done 24 Dec 2026, answers at the end of review.md
- Preview: no: it changes the panel and the server, not the Android app
- No new design: words beside things that exist today
- Needs his own yes later: the live database step 0196 by name, and the panel deploy
