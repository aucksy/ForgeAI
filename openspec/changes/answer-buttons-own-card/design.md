# Design: answer-buttons-own-card

- `FollowUp` (crm/assistant/answer.ts) with a `request` can have `start: { action, memberId }`: the same action that the AI would give back.
- `startedCards` (conversation.ts, pure): `cardsFor([action])`, then `chooseOnCard(memberId)`, so two members with one name are no question.
- `start` in ui/useConversation.ts: adds the turn as done and saves the draft as a task (free), as `ask` does after an answer.
- ui/Cards.tsx: a button with `start` calls it; without, `ask`; with a path, the page.
