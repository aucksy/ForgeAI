# Design

## A. One coded number for one person (deploy/panel/help.js)

A1. `personSender(env, who)` = `p-` + the first 40 letters of `hmacHex(PHONE_CODE_SECRET, "help-person.v1:<gymId>:<who>")`. `<who>` = the staff id for an owner; the staff id + `:` + the phone number for staff and trainers (a staff record that gets another number can be another person); `owner` for an old owner key with no person. It fits the column `feedback.sender` (index `feedback_sender`, live since migration 0009). So there is no new table, no new column and no database step. The number says nothing about the person to a reader of the table, and nobody can make it without the secret.

A2. New route `POST /api/help/mine`, header `X-Forge-Key` (the sign-in key), body `{ sender, keys }`: the browser's own old number ('' when there is none) and the secrets of all questions of this browser (at most 50, may be empty).
1. Key missing or malformed: 401 `{ error: 'Sign in again.' }`. No `WEB`, no secret, the gym server does not answer, or ANY error of our database: 503 `{ error: 'Try again in a minute.' }`.
2. `whoIsAsking(key)` of aiMatch.js, which gives two more fields: `staffId` and `phone` (`me.person?.staffId`, `me.person?.phone`, '' when none). `denied`: 401. `demo` (also a real gym with nobody signed up): 200 `{ sender: '', items: [] }`, and the panel then changes nothing.
3. Move-over: only when `sender` is valid and does not start with `p-`, and `keys` is not empty: `UPDATE feedback SET sender = <person> WHERE sender = <old> AND source = 'admin' AND reply_key IN (<hashes>)`. The secret is the proof that this browser asked the question. Without this step, questions asked before the update would be lost at the next "Sign out".
4. The answer: 200 `{ sender: <person>, items: [...] }`: at most 30 rows of `sender = <person> AND source = 'admin' AND status <> 'crash'`; rows with a reply of the past 14 days come first into the 30, then the newest; sent newest first. Each item: `id, at, text, answer, covered, helped, replies` (all replies, `replyListOf`), `reply, replyAt` (the newest) and `key` (the browser's own secret when its hash matches, else absent).
5. No AI is asked and no credit is taken (`takeQuestion` is never called).
The answer is `no-store`. No log line holds a key, a person, a number or words.

A3. Limit: none of its own. It needs a live sign-in key, reads the rows of one person by an index, and the panel asks at most once in 15 minutes and when the tab comes to the front (`startVisiblePoll` waits between looks).

A4. `/api/help`, `/api/help/replies` and `/api/help/rate` do not change. An older open tab goes on with its own old number until its first `mine`.

## B. The panel (apps/dashboard/src/crm/logic)

B1. `feedback.ts` new `syncHelp(forgeKey, fetcher, store)`:
- `forgeKey` follows the rule of Feedback.tsx: `online && !session.demo ? ownerKey : ''`. '' = nothing is asked, the list stays as today.
- It sends ALL local secrets each time. `sender` = the number under the new store key `mettleup_feedback_sender_old:<scope>` when there is one; else the browser's number when that does not start with `p-`; else ''. While a question waits for its answer (`anyWaiting`), `sender` = ''.
- 200 with an empty `sender`: change nothing at all.
- 200 with a person's number: read the scope and the local list AGAIN. Another scope, or the list was cleared by a sign-out: write nothing. Else `saveHistory(joinServerList(local, items, now))`. When no question waits now, the person's number becomes the browser's number, and the old one goes under `mettleup_feedback_sender_old:<scope>`. That old number is removed only when the server has returned every local question with its `key`.
- Any other answer: the list and the numbers stay; one `console.warn` with the status only.
- The prefix `mettleup_feedback_sender` is cleared at each sign-out already (`forgetHelpCopy`), so the old number goes too.

B2. `helpHistory.ts`:
- `HelpQuestion` gets `replies: { text, at }[]` (older saved lists: from `reply` and `replyAt`). `mergeServer` and `serverItemsFrom` carry it too (`/api/help/replies` sends it already).
- New parser `mineItemsFrom(raw)`: `id` a whole number above 0, `at` a date, `text` words; else the item is left out. `waiting` = false; `answer` and `ai`: as in `mergeServer` (`ai` when `covered` is yes or no); `rated` from `helped`.
- New `joinServerList(local, items, now, readMarks)`, pure: each question one time (same `key`, or same `id`), newest first, at most 30. A local question that has no id yet always stays; when the list is full, the oldest questions without an unread reply go first, no matter which device asked them (code review, 25 Dec 2026: a full list at the desk hid every newer question of the phone). The local `rated` and seen mark stay when they are there. A question that this browser did not know gets the key `server-question-` + the id with 10 digits; `keysToAsk` leaves these out. Its reply counts as seen when it is in the read marks or older than 14 days.

B3. Read marks: new store key `mettleup_help_read`, a list of `<id>:<replyAt>` (at most 60, newest kept; no words, no person). `markHistorySeen` adds to it. `forgetHelpCopy` does NOT clear it, so a reply that was read at the desk is not "New" again after the next sign-in there. Its name does not start with the two prefixes that sign-out clears.

B4. `sendFeedback`: `helpOpen` keeps the sender of the first try too, and a retry uses the same one, so the once-only store knows it again. The body gets `gym` (the 6-letter code, `readCloudGym()?.joinCode`) only when `forgeKey` is there. The server accepts the field already. The delete request sends no key and stays as it is.

B5. New hook `apps/dashboard/src/crm/ui/useHelpReplies.ts` (used by the bell only): `startVisiblePoll(sync, HQ_POLL_MS)` and `onPanelRefresh`, only when `forgeKey` is not ''. `saveHistory` sends the window event `forgeai:help-changed` only when the saved text really changed. Listeners of the event only read the saved list (`readHistory`); they never call `syncHelp`, so there is no loop.

B6. The bell (`WhatsNew.tsx` NewsBell):
- An unseen reply shows the dot. When the bell has a number (gym alerts wait), the dot shows beside the number, in the same colour as the news dot, and the bell's spoken label gets the words "The MettleUp team replied to you". The number itself stays the gym's number (R-1007).
- In the group "From MettleUp", above HQ's messages: one row for each unseen reply, at most 3, newest first: the day of the reply and the tag "New", the title, the question cut after one line, the button. `bellGroups` gets `mettleup: hqShown.length + replyRows.length`, so the group shows also when HQ sent no message.
- The button closes the bell and opens `/feedback` (CrmApp.tsx; `/more/feedback` opens the More menu) AT its reply: `openAtReply(key)` in useHelpReplies.ts, `useLandOnFound` in Feedback.tsx (the way of the other bell cards, landOn.ts). Decided 25 Dec 2026: the reply stands below the message box and the videos, so the top of the page would hide it on a phone.
- Opening the bell does NOT mark a reply as read: only the Help page does, because the reply stands there. There a reply counts as read when its first line was on the screen, each reply for itself (code review, 25 Dec 2026: a reply that came below the message box lost its dot unseen).

B7. The Help page (`Feedback.tsx`): on opening it calls `syncHelp`, or `refreshHistory` when `forgeKey` is ''. The 5-second wait for an answer goes on with `refreshHistory`. Under a question ALL our replies show, oldest first, each in the box of today with its day when there is more than one. (Today a second reply replaces the first, and HQ says that it shows under it.)

## C. Words

| Place | Before | After |
|---|---|---|
| Help page, empty list, signed in | Questions you send from this browser show here, with their answers. | Questions you send to MettleUp show here, with their answers. |
| Help page, empty list, gym without sign-in | the same sentence as before | stays |
| Bell, title | (new) | The MettleUp team replied to your question |
| Bell, title in Hinglish | (new) | MettleUp team ne aapke sawal ka jawab diya hai |
| Bell, button | (new) | Read the reply |
| Bell, button in Hinglish | (new) | Jawab padhein |
| Help article "Get a reply from the MettleUp team" | Admin app: "Your questions" is also on More → "Help and feedback". Each person sees only their own. Signing out clears them there. | Admin app: a dot on the bell tells you when we reply. Your questions and our replies are on More → "Help and feedback", on every device where you sign in. They show only in your own sign-in. |
| HQ, under the reply box, question from the gym panel with a gym code | They see it the next time they open the app: newer apps show a red dot on the round chat button, and the answer is in Help and feedback. | They see it on the bell when they open the gym panel, or at most 15 minutes later if it is open. |
| HQ, after "Send reply", question from the gym panel with a gym code (logic.js replyWords) | They see it the next time they open the app. | the sentence above, after "Reply sent." |
| HQ, question from the gym panel without a gym code | as before | They see it when they open Help and feedback in the browser where they asked. |
| What's new for gyms, with a button "Open Help and feedback" to `/feedback` | (new) | When the MettleUp team replies to your question, a dot on the bell now tells you. You see your questions and our replies on every device where you sign in. |
| Privacy notice, part E (English and Hindi) | (new) | **Help and feedback in the admin app:** we get your message, your gym's code, the kind of browser, the page, a coded form of your internet (IP) address to stop misuse, and a coded number made from your sign-in. The number lets you find your questions and our replies on each device where you sign in. We keep them for 1 year. |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| Owner, staff, trainer, signed in | own questions of this gym, own replies, the dot | read, ask, rate |
| Another person of the gym on the same computer | only their own | the same |
| People who all use one old owner key without a name | one common list for that key | the same |
| Owner with 2 branches | in each branch the questions asked in that branch | the same |
| Removed staff member, ended sign-in | nothing (the key is refused, the browser copy is cleared as today) | sign in |
| Gym without sign-in | the browser's own list, as today | as today |
| Demo gym | this tab's own list, as today; no bell line | as today |
| HQ | the question with the gym's code | reply |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| HQ sends a reply | the person who asked | the dot, the bell line, the reply on the Help page | bell | when the panel opens or comes to the front; at most 15 minutes in an open panel |
| A person asks from the panel | HQ | the question with the gym's code | the way of today | at once |

## Source of truth

The rows of `feedback` in our small web database. The browser's list is a copy, cleared at sign-out. Only the "read" mark lives in the browser and stays there after a sign-out: a reply that was read at the desk shows as new one time on the phone, for replies of the past 14 days.
Android and iPhone: no app file changes.

## Impact map

| Touched part | Also used by | Still-works scenario | Test |
|---|---|---|---|
| `whoIsAsking` in aiMatch.js | member-list import, HQ credits, AI matching | still works: the import knows owner, staff and demo | deploy/panel/aiMatch.test.mjs |
| `feedback.sender` | 5 free AI answers for one install, "Did this solve it?", replies on phones | still works: a member's phone gets its replies and rates its answer | deploy/panel/help.test.mjs |
| `senderId` in feedback.ts | "Delete our gym" request | still works: the delete request arrives in HQ | apps/dashboard/test/crm/feedback.test.ts; e2e feedback.spec.mjs |
| `forgetHelpCopy` at every sign-out | shared desk computer | still works: the next person at a shared computer sees nothing | e2e r1123-help-person-uat.spec.mjs (its old sentence changes, and it answers `/api/help/mine`) |
| NewsBell | gym alerts, HQ messages, What's new | still works: the bell's number is the gym's number | e2e alerts-uat.spec.mjs |
| `feedback.gym` for the panel | HQ feedback list, the pop-up test phone in HQ, counts by gym | still works: HQ lists feedback with and without a gym | deploy/hq/hq.test.mjs |

## Risks

- An owner can make a sign-in code for a staff member and sign in as that person. Then the owner sees that person's questions too. This is how sign-in codes work in the whole panel; so the words say "only in your own sign-in", not "nobody else".
- A staff member who changes their phone number starts with an empty list. Rare, and safer than the other way.
- A gym is deleted: its questions stay for 1 year and then go by themselves. The plan web-rows-go-with-the-gym (R-1254) decided this, and the privacy notice says 1 year.
- PHONE_CODE_SECRET changes: old questions stop to show on a new device; nothing leaks. Written in the code.
- A person gets a new staff record (removed and added again): a new number, an empty list. Right: the old sign-in ended.
- Two tabs move over at the same time: the second UPDATE finds no row; both read the same list.
- Way back: put the panel back to the version before. Rows that moved over keep the person's number: the old panel shows only new questions then. No loss in HQ.
