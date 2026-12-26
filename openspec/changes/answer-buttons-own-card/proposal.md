# "Renew" and "Record a payment" under an answer open their card at once (change id: answer-buttons-own-card)

## Owner summary

| Today | After |
| --- | --- |
| The AI Assistant answers "How much does Asha owe?" with buttons "Renew Asha" and "Record a payment". A tap sends a sentence with the member's name to the AI, waits a few seconds and uses one question of the day | The card opens at once. The panel knows the member, the plan and the amount, so it does not ask the AI. No question is used, and the name stays in the panel |

**Cost.** Rs 0. No database change, no app release, no new screen or word. It goes with the next panel update, on your yes.

## Mentor view

- Right: a button whose result is known must not ask an AI. It is faster, always right (also with two members of one name), and works when the questions of the day are used up.
- Not changed: the owner still looks at the card and taps "Save". The price of the saved card stays 1 credit.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner (only the owner has the assistant) | The same buttons and cards, faster | As today |
| Front desk, trainer, member, HQ | Nothing new | As today |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A card opens | Nobody: nothing is saved until the owner taps Save | - | - |

## Impact map

| Connected journey | Still works because |
| --- | --- |
| Typing "asha paid 800 for silver" | It goes to the AI as before |
| A member with two unpaid plans (R-1207) | The sentence still names the plan, and the card reads it |
| History of tasks | The task is saved with the same sentence and action |
| Birthday wish, "Add as a new member" | They are requests for the AI, as before; the first names no member (R-861), the second has only what the owner typed |

## Out of scope

The monthly share of questions for gyms on a trial (R-1327).

## What goes away

Nothing.

## Root cause

R-861 took the name out of the birthday button and did not look at its two sister buttons. Stage: "fix the family".

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit FN-L19-panel-assistant-01 (its second part)
- Row: R-1326
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c)
- Critic review: review.md
- Preview: no: it changes only the admin panel
- No new design: no screen changes
