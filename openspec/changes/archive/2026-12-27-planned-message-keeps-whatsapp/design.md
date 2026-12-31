# Design: the button in the list "Sent in the app" (R-1253)

Read before this plan: the playbooks quality and product-ux, `openspec/config.yaml`, and the skills ux-copy, member-words and frontend-design. The Gemini style pass of member-words was not run (this work reads and writes files only). The label of the button is the assistant's own, already in use.

## Decisions

- D1. The button stands on a message that is not taken back and waits or went out at most 7 days ago (`whatsAppOpen`, `whatsAppLeft` in `messages.ts`). Praise and a prize have none.
- D2. A message to everyone: the list is today's members without the app, worked out each time. A member who joined since is in it; one who left, or has the app now, is not. The server shows an "everyone" message also to a member who gets the app later (0106: messages from up to 7 days before he joined).
- D3. A message to a group: the server's list does not say who was in the group. So the browser that sends it keeps the record numbers (no names, no mobile numbers) of the group's members without the app. A member who left the gym is not counted. A member who got the app since stays counted: the server shows a group message only to those who had the app when it was sent (0025, 0106), so WhatsApp is the only way to him. The assistant's card keeps the same record numbers and counts the same people.
- D4. The note is made before the send. After a lost answer the row with the same words and time, at most 10 minutes apart, takes it. A refused send leaves none.
- D5. A group message with no note (another phone or browser, or an older message): one line says how to reach them. Not for praise (an announcement sent now to 1 receiver) and not for a prize.
- D6. The words are those of the Messages page: the title in bold, the message, the gym's name. The assistant's button uses the same words from now on.
- D7. Who is done goes by the message id. Before the message is on the server, or when it goes on WhatsApp only, by the title, the words and the India day; a send in the app takes that list over. A list that goes on only on WhatsApp starts again after midnight. Lists and notes stay 40 days; a personal list only on its own day. Old records are read without a crash and count as not done.
- D8. Sign-out keeps these notes, as it keeps the lists of who is done. They hold record numbers only, which say nothing without a sign-in to that gym. If sign-out removed them, an owner who signs in again the next day would lose the group's button, the very fault of this change.
- D9. One count (`queueList(...).people.length`) for the card, its words and the list: no member without a full mobile number, a shared number once. The open list says how many are left out. With 0 there is no button and no promise.
- D10. The assistant's card keeps the message id. When the gym's list says "withdrawn", the card hides the button and says so. The Messages page tells an open assistant after a cancel; on a phone the assistant reads the list when it opens.

Source of truth: the messages and the app members come from the gym's server; the page reads both when it opens and every 2 minutes. The members come from the gym's records in the panel. The group and who is done live in this browser. Android and iPhone: no difference, no app change.

## Words

| Where | English |
|---|---|
| Button | "{n} without the app: send on WhatsApp" (for a screen reader, the title follows) |
| The same button when all are done (fresh look at the pictures, 25 Dec 2026) | "All {n} done on WhatsApp: open the list" |
| The small time of a planned message | "Written just now", in place of "just now" |
| The line of a planned message that was cancelled before its time | "It was planned for {when}. It will not go out." |
| Under it, while the message waits | "Only the app message goes out by itself. You send the WhatsApp ones from your own phone." |
| Under it, always | "{x} of {n} done on WhatsApp. This counts only what was sent from this phone or computer." |
| A group that this browser does not know | "Some members of this group may not have the app. To send it to them on WhatsApp, write the message again above and pick the group." |
| The assistant's card, planned | "Goes out {when} to {app} in the app. {wa} members without the app can get it on WhatsApp. Use the button below now, or that day in Messages & offers, under “Sent in the app”." For a group: "..., on this phone or computer only." |
| The assistant's card, cancelled since | "This message was cancelled or taken back, so there is no WhatsApp button any more." |
| The assistant's card, nobody can be reached | "None of these members has the MettleUp app or a full mobile number, so this message cannot reach them." |

These lines have Hinglish too; the rest of the Messages page is in English, as before.

## Impact map

| Touched part | Also used by | Still works | Proof |
|---|---|---|---|
| `apps/dashboard/src/crm/shop/MessagesSection.tsx` | Messages page: write and send, take back a message | still works: write and send on the Messages page; still works: take back a message | `apps/dashboard/e2e/messages.spec.mjs` (J35, J35d), the new part in `assistant-uat.spec.mjs` |
| `apps/dashboard/src/crm/logic/sendQueue.ts` | WhatsApp list of personal messages, message language | still works: WhatsApp list of personal messages; still works: message language | `apps/dashboard/test/crm/sendQueue.test.ts`, `apps/dashboard/e2e/messages.spec.mjs` |
| `apps/dashboard/src/crm/assistant/execute.ts` | AI Assistant: message sent now, other tasks of the assistant | still works: message sent now; still works: other tasks of the assistant | `apps/dashboard/test/crm/assistant/planExecute.test.ts`, `planWriter.test.ts` |
| `apps/dashboard/src/crm/assistant/ui/AssistantHome.tsx`, `Cards.tsx` | WhatsApp button on the assistant's card before sending | still works: WhatsApp button on the assistant's card | `apps/dashboard/e2e/assistant-uat.spec.mjs` |
| the list "Sent in the app" | praise from Training progress, demo gym | still works: praise from Training progress; still works: demo gym | `apps/dashboard/test/crm/messages.test.ts`, `apps/dashboard/e2e/messages.spec.mjs` |

## Who sees what

| Who | Sees |
|---|---|
| Owner, some members without the app | the button with their number |
| Owner, all members have the app | no button |
| Owner, no member has the app | the button with all members who have a full mobile number |
| Owner on another phone, message to everyone | the same button; the count of who is done starts at 0 |
| Owner on another phone, message to a group | the line that says how to reach them |
| Owner offline | with the page open, the button stays; after a reload without internet the list does not load, as before |
| Front desk, trainer | nothing: this section is for the owner |
| Demo gym | the button on the demo's messages of the past 7 days |

## Other side

| Action | Who must know | How and how fast |
|---|---|---|
| The owner taps "Open WhatsApp" | that member | WhatsApp from the owner's phone, within seconds after he taps send there |
| The owner cancels or takes back a message | the owner | the button goes at once; WhatsApp messages that he sent already stay with the members |
| The time of a planned message comes | members with the app | as before: the app shows it; the owner gets no alert |
