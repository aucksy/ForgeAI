# Design: Help saves every real message (F553, R-1225)

Files: deploy/panel/feedback.js, deploy/panel/help.js, deploy/panel/questionCredits.js (read only), apps/dashboard/src/crm/ui/GymDataActions.tsx. No migration, no app release.

## A. The limits on saving (feedback.js `takeMessage`)

A1. Numbers, all for one India day or 24 hours:
| Name | Number | Counts |
|---|---|---|
| PER_INSTALL | 100 | one install id, 24 hours |
| PER_ADDRESS_NO_ID | 20 | one address, for messages without an install id |
| PER_ADDRESS | 200 | one address, all messages, for a caller with an install id |
| PER_ADDRESS_KNOWN | 500 | one address, for a known caller |
| ALL_UNKNOWN | 2,000 | all messages of the India day; at this number an unknown caller stops |
| ALL_KNOWN | 5,000 | the same count; at this number everybody stops |
A2. The address and the install are counted with their own indexes (feedback_ip, feedback_sender), each with `LIMIT`, never a read of the whole table:
`SELECT COUNT(*) AS n FROM (SELECT 1 FROM feedback WHERE ip_hash = ? AND at > ? AND status <> 'crash' LIMIT 500)`, and the same for sender (LIMIT 100, only with an install id).
Today's query reads every row of the table for each message (kept 1 year). The free plan of the web database gives 5 million rows read and 100,000 rows written a day; sign-in codes and payments use the same database.
A3. The count of all messages: one row of `ai_usage` for each India day, kind 'voice-msg', gym_id 'all', plus 1 after each saved message. Kinds that begin with 'voice' are already deleted after 7 days (voice.js deleteOldVoiceCounts) and are left out of the import's own limit
(aiMatch.js:777-780). The name says "voice" only for that; a comment there says so. If this count cannot be read or written, the message is still saved and the log says it.
A4. "Known" = the gym server knows the key: `takeQuestion` answers `ok` or `none` (every reason). `skip` = unknown. The key is asked only when an unknown caller would be stopped by PER_ADDRESS or ALL_UNKNOWN, so a normal message costs no extra call.
`takeMessage(request, env, now, { known })`: `known` is a function that gives true or false; without it the caller is unknown. PER_INSTALL and PER_ADDRESS_NO_ID hold for everybody.
A5. help.js gives `known` = its own `creditsFor`, kept in a variable, so the question is taken one time only and used again for the AI answer. When the message is refused or not saved after the question was taken (`ok`), `giveBack` returns it.
handleFeedback (the backup address) gives `known` = takeQuestion with body.memberKey (member) or X-Forge-Key (admin), then giveBack at once.
A6. Words for every 429: "This message was not sent, because too many came from here today. Try again tomorrow, or email contact@mettleup.fit." Both apps show the server's words as they are.

## B. The limits on free AI answers (help.js `answerHelp`)

B1. Only when `credits.state` is 'skip' (no key, a false key, the gym server did not answer, charging held). `ok` and `none` stay exactly as today.
B2. Before `answerFor`: `takeClip` of voice.js, two times: ('h:' + ip hash, 60 a day, all 1,000,000, kind 'voice-help-ip'), then ('h:' + install id, or the ip hash when there is none; 5 a day, all 300, kind 'voice-help'). Null = no AI answer.
B3. Over the limit, or the count cannot be read: the help pages answer (`pagesAnswer` with why = '', trimmed, as the code does after `giveBack`; its last line already says that we read every message and reply), `ai: false`, as for reason 'day_limit' today. The message is saved before.
B4. `answerFor` gave nothing (AI down, month limit): the count is not given back. It only counts tries.
B5. screen 'settings/delete-request' from source 'admin': no AI call and no question taken for the answer; the answer is NO_ANSWER. The owner sees the words of today (DELETE_WORDS.sent).

## C. The panel

GymDataActions.tsx: `sendFeedback(text, 'settings/delete-request', fetch, undefined, forgeKey)`, with forgeKey made as in screens/Feedback.tsx:49.

## D. Papers

docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md line 18 (row 6: the new limits) and lines 13, 111-112 (credit charging is ON: deploy/panel/wrangler.jsonc:115). docs/legal/data-flows.json: the row that names `ai_usage` also names the Help counts. The privacy notice
already says that a random number for the install and a coded internet address are used to stop misuse: no change. No news line: nobody can notice it. No help article names a limit.

## Who sees what

| Person | What they see | When |
|---|---|---|
| Member with a gym, on the gym Wi-Fi | the message is sent, the AI or the help pages answer | at once |
| Member with no gym | the same; from the 6th question of the day, help pages in place of the AI | at once |
| Owner or desk | as today | at once |
| Owner, "Delete our gym" | "sent", as today | at once |
| Gym in a browser only (no key) | as the member with no gym | at once |
| Anybody over a stop | the words of A6; the text stays in the box, as today | at once |

## Other side

| One side does | The other side sees | How fast |
|---|---|---|
| A person sends the 21st message from one Wi-Fi | HQ shows it with the others | as today |
| An owner asks to delete the gym on a busy day | HQ's list of delete requests shows it | as today |
| A script sends thousands | HQ shows at most 2,000 that day; the Worker's log says which limit stopped it | at once |

## Impact map

| Part | Today | After | Scenario |
|---|---|---|---|
| A retry with the once-only id | the retry gets the first answer | same | still works: the retry (`help.test.mjs`) |
| AI answers that the gym pays | the gym pays | same, and given back when the message is refused | still works: answers the gym pays (`help.test.mjs`) |
| Replies from the team, "Did this solve it?" | work with the install id and the secret | not touched | still works: team replies |
| Spoken messages | own limits in ai_usage | not touched; the new kinds have other names | still works: spoken message limits |
| The import of a member list and its day limit | the import has its own limit | same: it leaves out kinds that begin with 'voice' | still works: import limit (`aiMatch.test.mjs`) |
| Crash reports | crash reports have own limits | not counted, as today | still works: crash reports (`crash.test.mjs`) |
| HQ: inbox, delete requests, AI use for each gym | HQ lists them | same; the new rows have no gym id of a real gym | still works: HQ lists (`hq.test.mjs`) |
