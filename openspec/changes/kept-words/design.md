# Design: kept-words

**D1. The words on the card.** `editedWords(card, shown)` in assistant/conversation.ts gives the message's words with what stands in the boxes. Not changed by hand: the AI's words. English on: the boxes are the English. Hindi on: the boxes are the Hindi. Both on: `splitBoth` cuts at the line where the most letters stand on their own side (English on top, Hindi below), so one Hindi word in the English does not move it; a title "Offer / ऑफ़र" gives both titles. The day line that the card adds by itself is taken off only when it stands there exactly; with one word of his own on it, it is his.

**D2. A rewrite.** `rewriteAsk(card, shown, how)` sends those words. `staleLang` says which language is older than his edits; that one is sent empty and the ask gets "Write the same message in Hindi too." (or English). The card keeps it (`stale`) when he taps a language, so the old words never go to the AI. The card also keeps which languages he typed himself (`own`): the AI writes over them only when he asks for a rewrite of them, and then it gets his words. When he changed the old language too, no language is old. The server reads up to 1,000 letters, so "Shorter" sees the end of a long message; the answer stays at most 300. `afterRewrite` still gets what he tapped, so the card stays on his language. While the AI writes, the edit boxes are away: its answer takes the place of the words.

**D3. A language button.** `pickLang` starts from D1. English changed by hand and older Hindi words there: the AI writes the Hindi again (R-501's way, one rewrite). No rewrite left, or the Hindi was changed: the button switches, both texts stay, and one line says which words are still the old ones. When only the Hindi was asked, his English stays word for word (`takeRewrite`). A new day on a "Gym closed" card also changes the old date in the kept words (`withDay`).

**D4. The ask box.** `keepTyped` and `typedText` keep the text in memory for one panel key, like the turns: nothing on the device, gone after a reload. `send` empties the box only for the text of the box. When no answer comes, the words come back, unless he typed something new. VoiceSheet's `onClose(heard)`: the cross and Escape give the heard words, `withHeard` puts them after the text, 600 letters at most. "Cancel" gives nothing.

**D5. Small words.** MemberDetail: a pass member who owes money gets the line with the amount, the same number as the tile "Dues" (money due now, else the money for a plan that starts later). JoinCode: both cards for a gym with no member app show `title`. MemberFormSheet: a hint under "Date of birth". autoReminders: the birthday line.

**D6. The AI's rules.** assist.js: `NO_BODY_PROMISE` in the rules for a message and for a rewrite; pageChat.js: one rule for visitors. `giveSecondsBack` runs when each voice service was down. A clip that the service calls not sound (400, 413, 415, 422) keeps its seconds used, and only 20 failed clips a day come back, so a loop still meets the daily limit. The count stands in the `failed` column that exists. A clip in which nothing was heard still counts, because the service did its work.

**D7. History and credits.** `savedAction(card)` gives the task that is saved when the owner taps Send or Save: a message with the title and words that stand on the card (also after a language button or "Shorter"), an expense with his amount, day and note. A message changed in Hindi goes out in Hindi only, so its old English title is not kept. `refreshAssistantWallet` runs one question for each panel key, and drops a late answer when another branch is open. `noteBalance(key, ...)` takes the new balance only for the branch that paid. The questions of today (`allowance.ts`) and the typed words are kept for each branch.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | All of it | The same buttons, on his own words |
| Front desk | The pass line, the hint under "Date of birth" | Nothing new; no assistant |
| Trainer | Nothing new | Nothing new |
| Member | The message that the owner really wrote | Nothing new |
| HQ (Aakash) | Nothing new | Nothing new |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner sends a message | The members | The same pop-up and list as before, with the owner's own words | At once |
| A pass member owes money | The desk | The line and the tile "Dues" on the member's page | When the page opens |

## States

- No internet or the AI fails during a rewrite: the card keeps the typed words and says why.
- The free questions of the day are used: the box is grey and keeps its words, also the words of the question that met the limit.
- A card that is sent: no boxes and no buttons, as before.
- Two owners, or another gym on this browser: each panel key has its own text.
- Hinglish: the pass line and the hint have a twin in hinglish.ts. The birthday setting's page is English only, as before.

## Impact map

| Journey it touches | What changes there | Still works |
| --- | --- | --- |
| The owner asks for a message and sends it | The rewrite and language buttons take the typed words | A message that nobody changed: the same rewrite, the same message, the same credits |
| A "Gym closed" message with a day | The day line is not sent to the AI | The day line shows once, also when the day is changed |
| The owner speaks a request | The cross keeps the heard words | "Send to AI Assistant" sends the heard words at once |
| A suggestion of Today is tapped | It leaves the typed words in the box | The suggestion is asked at once, and the typed words stay in the box |
| The owner sends a message or saves an expense | The task keeps his title and amount | History shows a message that nobody changed with the AI's title |
| The owner changes the branch | The credits of the new branch are asked at once | The same branch asks for its credits one time |
| A pass member's page | A line about money owed | A pass member with no money owed reads "No plan and no dues" |
| Settings, Member app, Invite and Branding with no member app | A title over the button | Under the new title, the button "Turn on the shop" gives the gym code |
| A visitor asks the helper on a gym page | A rule about body results | A question about fees is answered from the page |
