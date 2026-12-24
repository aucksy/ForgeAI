# The welcome of a gym comes one time (R-1144, F599)

## Owner summary

**What you reported (24 Dec 2026, about 09:36 IST):** the alert "Welcome to Crispy Curves, SimpleApps!" came at 09:31. It came "multiple times since yesterday". You joined nothing just then.

**Why:** the app keeps a note "already welcomed". It deletes this note each time that you leave the gym. So each new join gives one more welcome on the next morning at 9:30.

**What changes**

| Before | After |
|---|---|
| Each leave and new join gives one more welcome. | One welcome for each gym on a phone. A new join gives no second one. ("Erase all data" or a new install starts a new memory.) |
| A person who trains there for 2 years and gets a new phone is welcomed as a new member. | No welcome when they were on the gym's list for 7 days or more on the day that they joined in the app. |
| Other one-time alerts ("extra days added", "personal training: 2 left", "we haven't seen you") can also come again after a new join. | They come one time too. |

**What stays:** the time (the first morning after a new member joins, 9:30), the words, the switch of the gym owner, and all other alerts. An iPhone sets none of these alerts now, and that stays.

**Two on one day:** one app can not do that. It has one alert for each day. Two on one day means two MettleUp apps on the phone (the normal one and the Preview). Each has its own memory.

**In your own tests:** after "Erase all data" or a new install, a test member who is new on the gym's list gets one welcome again. That is correct: for the phone it is the first join.

**Questions for you:** none.

## Mentor view

- Right problem: yes. Real members join since 23 December. A wrong "Welcome" makes the gym look careless.
- Smallest repair: keep the note longer and keep it for the gym, not for the member entry. No new screen, no word, no server part.
- Pushed back: "soon after the join" instead of the next morning. The gym panel tells owners "The first morning after a new member joins". A new time needs new panel words and a panel deploy, and the app already shows a full "Welcome to" page at the join. So the time stays.
- Not built: a memory on the server for a new phone. The 7-day look at the gym's list covers that case at no cost.

## Root cause

- What he saw: more than one welcome for one gym. Proven by reading (`apps/mobile/src/shop/gymReminders.ts`): `readSent` gives an empty history for another member entry, and `forgetGymReminders` deletes the history at each leave, at each "gym let the phone go" and at erase.
- Stage that could see it first: the plan of R-86 (user states). It had "leave cancels all" but no line for "leave, then join again". The audit of 21 Nov 2026 then found a sister case (docs/system-map/AUDIT-REPORT.md, "gets 'Welcome to the gym' as if new", FN-B-time-phone-shop-1-02, small). It got no tracker row and no repair.
- Why: wrong judgement (called small), and no rule sent a small audit find to the list of the area.
- Type: ONCE-KEY-LOST-ON-LEAVE (new). A thing that must come one time keeps its note in a place that a neighbour journey clears.
- Stage fix: the system map row F-phone-408 of the gym alerts gets the line "one-time notes live for each gym and stay after a leave; only Erase all data clears them", so each next plan of leave, join or erase reads it.
- Proof on the old plan: the test "join, morning passes, leave, join again" is red on the old code (task 1.2).
- Family: every one-time key of `planGymReminders` (welcome, personal training, offer reward, offer near, away). All go through the same history, so one repair covers all.

## Agreed-behaviour lock

- "at most one gym reminder a day", 9:30 local time (R-86).
- "The first morning after a new member joins." (gym panel, Welcome switch).
- Leave cancels every alert that is still ahead (R-86).
- An alert that was cancelled before its morning can still come later (review NIT 4).
- "Erase all data" removes every kept key (R-86, erase coverage).

## Scope

Android app only (the iPhone sets no gym alerts). Removals: none. Old app versions keep their old behaviour until they update.

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: his report (24 Dec 2026, F599)
- Critic review: done 24 Dec 2026, review.md; all 11 points answered there
- Preview: no: behaviour with the same layout and no new words
- No new design: no new screen, card, page or word
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
