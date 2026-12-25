# Design: the owner is told what happened to the payment (R-1235, F569)

## A. The gym server: `supabase/migrations/0192_payment_answer_told.sql` (needs 0191; safe to run twice)

A1. Two alert kinds: `plan_paid` (news: `_alert_needs` answers info) and `plan_payment_refused` (a job: action). 0179's way to add a kind.
A2. One trigger on `mettleup_payments`, after insert or update of `status`. HQ's functions of 0060 are not changed. The alert goes through `_alert`: audience owner,
urgent (it does not wait for "Once a day"), route `/settings/mettleup`, one tag for each payment, so the same answer never comes two times.
A3. A refused payment makes no line when the gym has a later one that waits or is confirmed: the owner corrected it already. A new payment of the gym (pending) or a confirmed one closes the open refused lines of that gym (`handled_how = 'moved_on'`).
A4. When the alert cannot be made, HQ's answer is saved all the same and `_fault` (0191) writes it down.
A5. The reason that HQ typed is not in the line. The line says where it stands.
A6. One line, in the gym that the payment is for, as for every alert about one gym. An owner who works in another branch sees it when he opens that gym. Only the opening of records tells every branch, because it is about the whole group's trust.
A7. The confirmed line names the plan that was bought and then says "Your plan is paid until". Starter that is bought during the free trial or paid Pro time leaves the gym on Pro until that time ends (0063), so "Your Starter plan" would not agree with the page.

## B. The panel

B1. `gymAlerts.ts`: the two kinds. Its title is "Your MettleUp plan payment". With other news it goes first (a refused one before a confirmed one), and only the others are counted as news from members. The card on Today says "Latest from your members and MettleUp" while it lists one.
B2. `alertHandled.ts`: both 'info' (the app itself does not know when it is done; the server closes the refused one). `bellGroups.ts`: refused = "Do now" with the button "See why"; confirmed = news without a button. Both carry the "Payment" mark: green for confirmed, red for not confirmed.
B3. `alertInbox.ts`: in History the last sentence ("Open Pay MettleUp to ...") is left out, as for the other lines.
B4. `whatsNew.ts`: one waiting line (it moves to the live list with the first panel deploy after 0192). `helpArticles.js`: one article "How to pay MettleUp for your gym plan"; the note "Not live yet" goes. The article does not name the alert, so it is true also before 0192.
B5. `PayMettleUp.tsx` reads the payments again when "See why" is tapped on the open page and when the owner comes back to the app. A look that fails leaves the page as it is.
A panel without the new kinds drops the row: no harm.

## C. The pop-up with the admin app closed

C1. `deploy/hq/panelPush.js`: for the route `/settings/mettleup` the title is "Your MettleUp plan payment", not "MettleUp: news from your members". Only these two kinds use that route.

## D. The AI Assistant and a message for later (F570, audit row FN-B-alerts-panel-assistant-b-03)

D1. `apps/dashboard/src/crm/assistant/execute.ts`: with a time, the words are "Goes out <when> to <n> in the app." (`whenWords`, as in MessagesSection.tsx:289). With members without the app:
"<n> members do not have the app: send them the WhatsApp message yourself that day." The button for WhatsApp stays. Words in Hinglish too. Nothing changes in the send itself.

## E. The internet drops while the AI Assistant saves (F571)

E1. Today: the credit is taken, the save fails, and the give-back fails too. The card keeps its task number, so each new tap shows the old error, and the credit is gone.
E2. `apps/dashboard/src/crm/assistant/execute.ts`: the page remembers that this task is paid. The next tap on the same card does the work and takes no new credit. What was saved already is not saved again (`savedSteps`, as before).
E3. When only the answer of the spend was lost, the next tap does the work too. Today it says "This was done already." and nothing was saved.
E4. The card says "Your next try here will not use another credit." When the server says that the credits came back already, the card says so.
E5. Not covered: the owner closes the page, or taps "Cancel", after such a double failure. He loses the credit of that one task. It needs two lost answers in a row, so it is left.

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| HQ confirms or refuses a payment | none: the same functions; the trigger never stops them | still works: the answer of HQ is saved (`supabase/tests/0060_pay_mettleup.sql`, `supabase/tests/0192_payment_answer_told.sql` check 7) |
| All other bell lines and pop-ups | none: the same titles, the same people | still works: other alerts (`deploy/hq/panelPush.test.mjs`, `apps/dashboard/test/crm/gymAlerts.test.ts`, `supabase/tests/0156_alert_needs_info_kinds.sql`) |
| The page "Pay MettleUp" | none: the same steps; it only reads the payments again when the owner comes back | still works: Pay MettleUp page (`apps/dashboard/e2e/pay-mettleup-uat.spec.mjs`) |
| A message sent at once by the AI Assistant | none: the same words | still works: message sent now (`apps/dashboard/test/crm/assistant/planExecute.test.ts`, `apps/dashboard/e2e/assistant-uat.spec.mjs`) |
| A task of the AI Assistant with good internet | none: one spend, one save | still works: AI task saved once (`apps/dashboard/test/crm/assistant/planExecute.test.ts`, `apps/dashboard/test/crm/assistant/planWriter.test.ts`) |
| Paying MettleUp online (off) | none: another table | none: `mettleup_payments` holds only UPI and bank transfers |

## Who sees what

| Who | Sees |
|---|---|
| Owner, admin app closed, alerts on | the pop-up, about a minute after HQ's answer |
| Owner, admin app open | the line in the bell in 15 to 60 seconds |
| Owner with no alerts on | the line in the bell at the next opening |
| Owner of more branches | the line in the gym that the payment is for |
| Desk, trainer, member | nothing |
| Aakash in HQ | nothing new |

## Other side

| One side | The other side |
|---|---|
| The owner sends a payment | HQ shows "1 payment to confirm" as before; no line for the owner |
| HQ confirms | the owner's news line and pop-up; an older refused line goes to History |
| HQ refuses | the owner's job line and pop-up; "See why" opens the page with the reason |
| The owner sends it again | the refused line goes to History as done |
