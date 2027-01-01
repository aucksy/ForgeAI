# Tell members in the app first, WhatsApp second (F687)

## Owner summary

**What you asked (1 Jan 2027):** "I'm watching the video members page and it has a WhatsApp option, which does not make sense. It should be an option, but the primary option should be to send all of them a notification in the app. With an option to send it on WhatsApp too."

**My view:** Yes, build it.
1. One tap tells 18 members. WhatsApp needs one tap for each person, and many desks stop halfway.
2. The app can not reach everybody. Members who left or stopped coming often have no app any more. So the page always says who the app does not reach, and WhatsApp starts with those people.
3. Do not make it an automatic sender. The automatic reminders exist already. This button is for the day when the desk wants to speak up.

**What changes**
- Members page, lists "Has dues", "Expiring", "Expired" and the birthday list: the big button says "Message all 24". The page then shows three numbers: 18 get it in the app, 2 should get today's automatic reminder, 4 do not get it in the app. Members who paid, renewed, agreed a later day or were told today need no message, and the page says so.
- The main button is "Send to 18 in the app". The second button is "WhatsApp the other 4, one by one". The 2 with today's automatic reminder are not in it, so nobody gets the same message two times.
- After the send: "Sent to 18 members in the app." Each member has the line "Told in the app" with the message and the time.
- One member (their page, Today, Your numbers, Stopped coming): the same order. If the app does not reach this member, WhatsApp comes first, with the reason.
- Messages & offers: the personal messages work in the same way.
- The server writes the words, so the amount is always the amount of that moment. The desk can change the words for one member, never for a whole list.
- A fee message never shows the amount on a locked phone. The member reads the amount inside the app.

**Who sees what**

| Who | What they see | What they can do | Why |
|---|---|---|---|
| Owner | The app button first, WhatsApp second, the line "Told in the app", the send in the list "Sent in the app" | Send, take back | It is their gym |
| Front desk | The same buttons and lines. No list "Sent in the app" | Send. Not take back | The desk sends these WhatsApp messages today |
| Trainer | Nothing new | Nothing new | A trainer has no fee lists |
| Member who gets it in the app | A pop-up with the gym's name and a short title. The full words in the gym's inbox | Read it | It is about their own plan |
| Member on iPhone, or with pop-ups off | Nothing in the app | Gets WhatsApp from the desk | The app can not ring their phone |
| HQ | Nothing new | Nothing new | It is between the gym and its members |

**Other side**

| Action | Who must know | What they see | How they are told | How fast |
|---|---|---|---|---|
| The desk sends a list in the app | Each member it reaches | Title in the pop-up, own words in the inbox | Pop-up on Android | Seconds for a short list, a few minutes for 200 members |
| The desk sends a list in the app | The rest of the team | "Told in the app" on each member | On the page | When the page opens, 5 minutes at most |
| The owner takes it back | The member | The message leaves the inbox | No notice | At the next opening of the app |

**Design:** pictures of the real build on a try/ branch. Then MAIN asks one question about the look.

**Questions for you:** none. The limits stay as they are.

**iPhone:** the same message does not ring on an iPhone today. iPhone pop-ups are ready but closed (not before 12 January 2027). Until then the page counts iPhone members as "not in the app" and sends the desk to WhatsApp. After that they count by themselves, with no change here.

**NOT in this plan:** the trainer's WhatsApp about a booking; the WhatsApp with a receipt; the welcome by a new join; timed personal messages; "read" marks for one member.

## Mentor view

- **Right problem?** Yes. The owner's own look found it, and each gym with more than 10 members on a list has it. The sending part exists; only the button is missing.
- **Most users need it?** Each gym uses fees and "plan ends" lists every week.
- **Simpler way?** Use one message of the gym with own words for each member. So the phone, the pop-up sender and the inbox need no new app version.
- **What not to build:** no new message centre, no new limit, no read receipts for one person, no free text from the desk to a whole list.
- **Risk:** members get too much. So one member gets one message of a kind a day, and a member with today's automatic reminder is left out.
- **Recommendation:** build it after his yes to the pictures. The live day is MAIN's choice.

## Agreed-behaviour lock

| What he agreed | Where |
|---|---|
| The app is the main way, WhatsApp stays as a second way | 1 Jan 2027, Marketing chat |
| A fee message shows the day, never the amount, where others can see it | 4 Dec 2026, R-893, question 2 b |
| 10 messages a day for a gym; no pop-up from the 3rd one | 30 Oct 2026, R-195 |
| One personal message does not use the 10 (2 a day for a member, 50 for a gym); with no place left it goes on WhatsApp | R-1251 |
| A member whose payment waits offline gets no fee message | R-1183 |
| The desk reads who opened WhatsApp for a member | R-1199 |
| Nobody is told twice without knowing | R-1392 |
| The owner takes messages back, the desk does not | today's rule |

## Roles and surfaces

Owner, front desk, trainer (refused), member on Android and iPhone. Gym panel, gym server, the sender of pop-ups (not changed), member app (not changed), help, What's new, privacy data list.

## What goes away

The big button "WhatsApp all 24, one by one" becomes the second button. His order of 1 January asks for it. Nothing else goes.

## Gate

Lane: Full
Chat: e2744821-a99c-4af6-b39c-9b21261fe330
Source: his test
Preview: no: the member app does not change
Critic review: two looks on 1 January 2027, all finds answered in review.md
Owner yes: open (after the real pictures, one question by MAIN)
