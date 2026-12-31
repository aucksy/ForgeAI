# Our reply to a gym's question reaches the person who asked (R-1320, rest of R-850)

## Owner summary

A gym owner or a staff member asks MettleUp a question in the gym panel, under "Help and feedback". Our reply waits there and nobody tells them. The question lives in one browser only. Since 22 December "Sign out" also clears that browser, so a person who signs out never sees our reply. New: the questions follow the person. They show on every device where that person signs in to that gym. When we reply, the bell in the gym panel says so.

| Who | Sees today | Sees after it |
|---|---|---|
| Owner or staff who asked | the reply only in the browser where they asked, only when they open "Help and feedback", and never after "Sign out" | their questions and our replies on every device where they sign in; a dot on the bell (beside the number, when gym jobs wait) and the line "The MettleUp team replied to your question" with the button "Read the reply" |
| Another person of the same gym, also on the same computer | nothing of it | nothing of it, as today (each sign-in has its own list) |
| You, in HQ | a question from "Admin app", with no gym | the same, with the gym's code |
| Member | no change | no change |

| One side | The other side |
|---|---|
| An owner asks | You see the question in HQ with the gym's code, at once |
| You send a reply in HQ | The person who asked sees it when the gym panel opens or comes to the front, and at most 15 minutes later in a panel that stays open |

**Cost:** nothing. No database step. **Goes away:** nothing.
**Questions for you:** none. Going live needs your yes, with a later gym panel.

## Mentor view

Is it the right problem? Yes. Real gyms use MettleUp since 23 December, and their first questions come now. An answer that nobody sees is the same as no answer.
Is there a simpler way? WhatsApp or email to the owner needs a number or an address, and it goes to the owner also when a staff member asked. The bell reaches the right person and costs nothing.
What not to build now: a pop-up on a closed computer, questions of members on a second phone (members get a pop-up already), "Show older".
Recommendation: build it.

## Agreed-behaviour lock

- R-319 and R-320 (4 Nov 2026, "where do I see the ..."): "Your questions" shows each question, the quick answer and our replies. It stays.
- R-850 slice 1 (live since 22 Dec 2026): on a shared computer each person sees only their own questions, and "Sign out" clears them there. It stays: only the computer is cleared, not the person's list.
- F209: a question costs AI credits one time. Showing the list on a second device asks no AI and costs nothing.
- R-1007: the number on the bell is only the gym's own open jobs. News from MettleUp shows as a dot. The same here.
- R-1249: a log line never holds the words of a question, a key or a person's id.
- Words for R-850: "I approve it if you have ensured everything is good" (owner, 9 Dec 2026).

## Out of scope

Members' questions on a second phone (R-850 row 3), the shop key of a gym without sign-in (row 6), "already sent" lists (row 7). The quick buttons and the alerts of the next person at the desk are in work in the Admin chat.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find, tracker row R-850 (T169, his data list R-924); card R-1320
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (owner, 23 Dec 2026, 17:23 IST; R-850 is one of the open data problems there)
Critic review: a fresh critic, 25 Dec 2026, 14 finds (3 serious); 13 repaired in the plan, 1 decided in another way (number 9), see review.md
No new design: one more line in the bell's group "From MettleUp", in the form of the lines that are there; the Help page keeps its layout
Preview: no: no change in the Android app
