# Design: answer-buttons-own-card

- `FollowUp` (crm/assistant/answer.ts) with a `request` can have `start: { action, memberId, membershipId? }`: the same action that the AI would give back, with the exact member and, for a payment, the exact plan.
- `startedCards` (conversation.ts, pure): `cardsFor([action])`, then `chooseOnCard(memberId)`, so two members with one name are no question. No member of that id on the list: no card. A payment card gets the plan of its button; `checkDraft` blocks Save when that plan is paid.
- `startedAlready` (conversation.ts): a second tap does nothing while the card of the first stands last and is open.
- `start` in ui/useConversation.ts: adds the turn as done and saves the draft as a task (free), as `ask` does after an answer.
- ui/Cards.tsx: a button with `start` calls it; without, `ask`; with a path, the page.
