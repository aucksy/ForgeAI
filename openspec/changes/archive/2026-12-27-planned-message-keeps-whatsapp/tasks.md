# Tasks (apps/dashboard, deploy/panel)

## 1. Gym panel (apps/dashboard)

- [x] 1.1 `apps/dashboard/src/crm/shop/messages.ts`: `WHATSAPP_DAYS = 7`, `whatsAppOpen`, `whatsAppLeft`.
- [x] 1.2 `apps/dashboard/src/crm/logic/sendQueue.ts`: the keys by message id and by words and day, 40 days, and the group notes. New file `apps/dashboard/src/crm/shop/sendNoted.ts`: the note before and after a send.
- [x] 1.3 `apps/dashboard/src/crm/shop/MessagesSection.tsx`: the button, the lines of text and the list for each message.
- [x] 1.4 `apps/dashboard/src/crm/assistant/execute.ts`, `assistant/ui/useConversation.ts`: the note and the message id; the new words of the card. `assistant/ui/useAssistantData.ts`: read again after a cancel.
- [x] 1.5 `apps/dashboard/src/crm/assistant/ui/AssistantHome.tsx`, `Cards.tsx`: the words, the list and the count of the Messages page; the cancelled card.
- [x] 1.6 `apps/dashboard/src/crm/lang/hinglish.ts`: the 4 lines of the card, 2 more for the card and 3 for the list.

## 2. Help and papers

- [x] 2.1 `deploy/panel/helpArticles.js`, article `send-messages-to-members`.
- [x] 2.2 `docs/system-map/features.json`: F-panel-808 and F-panel-902. `docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md`: one line.

## 3. Tests, written and NOT RUN

- [x] 3.1 `apps/dashboard/test/crm/messages.test.ts`, `sendQueue.test.ts`, `browserOnlyGymChoices.test.ts`, `assistant/planExecute.test.ts`.
- [x] 3.2 `apps/dashboard/e2e/assistant-uat.spec.mjs`, test "AI Assistant R-1253", pictures assistant-r1253-01 to 05 at 360 wide; the card's words in test R-1235. `apps/dashboard/e2e/messages.spec.mjs`, test J35d. `apps/dashboard/e2e/support.mjs`: the pretend server takes a message back.

## 4. Proof in the cloud

- [x] 4.1 A fresh critic writes `openspec/changes/planned-message-keeps-whatsapp/review.md`; the line "Critic review:" in `proposal.md` names it. Proof: the review file.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 4.2 Push to a land/ branch. Proof: the CI run id with the tests of 3.1, `apps/dashboard/test/crm/hinglish.test.ts`, `deploy/panel/helpArticles.test.mjs`, the type check, and the browser tests `assistant-uat.spec.mjs` and `messages.spec.mjs` green.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 4.3 Red before: the new browser test in a run without the change of `MessagesSection.tsx`. Proof: the run's FAIL line at "1 without the app: send on WhatsApp".
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 4.4 A fresh-eyes review of the pictures assistant-r1253-01 to 05, light and dark. Proof: its report in `review.md`.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 4.5 A fresh agent writes `openspec/changes/planned-message-keeps-whatsapp/verify.md`, one row for each scenario, with a proof in each.

## 5. With the panel deploy

- [x] (closed 27 Dec 2026, see "Live" in verify.md) 5.1 `apps/dashboard/src/crm/logic/whatsNew.ts`, in the update of that day: "In “Messages & offers”, each message under “Sent in the app” now has a WhatsApp button for members without the app. It stays for 7 days after the message goes out." with the button "Open Messages & offers" to `/messages`. Proof: `apps/dashboard/test/crm/whatsNew.test.ts`.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 5.2 After the deploy of `deploy/panel/worker.js`, in the test gym: plan a message for the next day, reload, and read the button. Proof: a dated picture.

## Open from build
