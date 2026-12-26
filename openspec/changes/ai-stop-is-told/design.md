# Design

## A. The panel counts how real questions end (new file `deploy/panel/aiService.js`)

`noteService(env, part, { good, error }, now)` is called once after each call to Claude in `answerFor` (help.js) and in the three text routes of assist.js (ask, rewrite, plan). `part` is `help` or `assist`.

A1. No new table or column. Rows `service:<part>:<cause>` in `assist_usage` (D1 forgeai-web, migration 0015), beside the month rows; cause = `key`, `credit`, `model`, `busy` or `down`. `failed` = failed questions since the last good answer of this part; `tokens_in` and `tokens_out` = the time (ms) of the first and of the last of them; `calls` = all failed ones ever. Every reader of the month rows asks for one exact name, so it never meets these rows.

A2. A good answer sets `failed` of its own part to 0, only where it is above 0: on a normal day no row changes. A good answer of one part says nothing about the other, because each can have its own key.

A2b. When both parts use one key (the Assistant has none of its own, or the same), a refused key is written for both parts, and a good answer of either sets `key`, `credit` and `model` of both to 0. `busy` and `down` stay apart. So one key gives one email.

A3. The cause, from the typed errors of the SDK:

| Answer of the service | Cause |
|---|---|
| 401; 403 with the type `permission_error` | `key` |
| 402 or `billing_error`; 429 with the code `enforced_spend_limit_reached`; 400 with "credit balance is too low" or "reached your specified (workspace) API usage limits" (a 400 has no code of its own for this) | `credit` |
| 404 (the address never changes, so it is the model) | `model` |
| any other 429, 529, `overloaded_error` | `busy` |
| 408, 500 and above, any other 403 (something between us and the service), no connection, a time-out | `down` |
| any other 400, 413, an answer that we cannot use, a fault of our own | not counted: neither bad nor good |

No question is counted that never went to the AI (a limit of the owner, no credit of the gym, our own monthly limit, no key set at all = switched off on purpose).

A4. The person never waits: the count runs in `ctx.waitUntil` (`later`, given by worker.js) and never throws. When it fails: one log line with the name of the error only.

## B. HQ looks every 10 minutes and tells (new file `deploy/hq/aiAlarm.js`)

B1. HQ reads the rows itself (binding WEB). There is no new address, so a stranger has nothing to call. It runs in the minutes that end in 1, after the pop-ups; the calls of one alarm are taken off their budget.

B2. Each part apart. Stopped = 2 failures or more of the sure causes (`key`, `credit`, `model`), or 5 or more of any cause with the newest at least 10 minutes after the first (`tokens_out` against `tokens_in`), so one bad minute is no stop. Works = all are 0. In between: no news for a part that he was told of. No rows, or not readable: nothing changes. The newest cause is named; with 2 sure failures the newest sure one. Each look writes one log line: `[ai-alarm] looked: failed since the last good answer: AI Assistant <n>, Help <n>`, or `[ai-alarm] looked: no question has failed yet`.

B3. The rules are `step()` of `whatsappAlarm.js`, used as it is; that file does not change. One KV entry `alarm/ai-down` for both parts in the same form, so one email names both; `why` = "assist:key+help:busy", `mailed` has a time for each of these words. `badSince` is the first failed question of what is stopped now. `parts` and `from` keep every part that stopped since the alarm began, and when it began. "Works again" goes once, for all of them, after 2 good looks that follow each other: a look with a failed question between them starts the count again (our side writes `badRuns` back to 2).

B4. One rule more, while he was told. An email goes at once, at most once in 24 hours for each part and cause, when:
- the same part has now `key`, `credit` or `model`: these do not end by themselves;
- the other part stops too, with another cause, or with `key` (a second key). The same `credit`, `model`, `busy` or `down` in the other part is the same fault: no email, HQ's line names both.

B5. By night (10 pm to 8 am) `busy` and `down` are an email only, as "silent" of the WhatsApp alarm: nobody can do anything then. `key`, `credit` and `model` ring.

B6. The switch: var `AI_ALARM` = "off" on the HQ Worker (no look, no line). The test: the KV entry `{"why":"assist:credit+help:credit","test":true}` sends the real words once with "TEST: " and is deleted.

## C. The words

Subject: "The AI Assistant stopped", "The AI in Help stopped", or "The AI stopped" for both; "Still: " before it a day later. The email has one sentence for each stopped part: "The AI Assistant of the gym owners has not worked since <time>." and "The AI answers in Help have not worked since <time>: people get a help page or a short thank-you." Then the cause; for two causes each one after "The AI Assistant: " or "Help: ":
- credit: "The credit for the AI is used up, or a spending limit is reached. Only you can repair this. Open platform.claude.com and look at Billing and at Spend limits. Then add credit or raise the limit."
- key: "The AI service does not accept our key. The key ended, was removed or lost its rights. Tell Claude: ai alarm, key."
- model: "The AI service does not know the AI model that we use. The model was probably retired. Tell Claude: ai alarm, model."
- busy: "The AI service says that it gets too many questions now." and down: "The AI service has a fault or does not answer in time." Both go on: "This can end by itself. If the red line in HQ is still there after 2 hours, tell Claude: ai alarm, busy." (or down). By night: "This can end by itself. Few people ask at night, so look at HQ in the morning. If the red line is still there, tell Claude: ai alarm, busy."

Each email ends: "The alarm ends when somebody gets a good answer. After a repair, ask one question in the AI Assistant yourself." ("in Help", or "in the AI Assistant and one in Help"). A reminder with no failed question since the email before it says, before the cause: "Nobody has asked since the last email, so we do not know if it works now."

Works again, subject: "The AI Assistant works again", "The AI in Help works again" or "The AI works again". Text: the same sentence (for both "The AI Assistant and the AI in Help work again.") and "It was broken for about <time>."

HQ, in the red bar on every page and under "Needs you": "The AI does not answer in <parts> since <time>: <cause>." Then "Gym owners cannot use the AI Assistant." and "In Help, people get no AI answer." for the parts that stopped, and the next step; for busy and down: "This can end by itself. If this line is still here after 2 hours, tell Claude: ai alarm, busy." (or down). `GET /api/needs` gives `ai: { why, since }`.

## Impact map

| Touched part | Also used by | Still-works scenario | Test |
|---|---|---|---|
| help.js `answerFor` | Help in the member app and in the gym panel | still works: a question in Help | help.test.mjs, aiService.test.mjs |
| assist.js, three routes | the AI Assistant of owners | still works: the AI Assistant | assist.test.mjs, assistPlan.test.mjs, assistCredits.test.mjs |
| `assist_usage` | the monthly money limit of trial gyms | still works: the monthly limit | aiService.test.mjs, assist.test.mjs |
| HQ's every-minute job | pop-ups, the WhatsApp alarm, the outage alarm | still works: the pop-ups of the same minute; still works: the WhatsApp alarm | aiAlarm.test.mjs, whatsappAlarm.test.mjs |
| HQ "Needs you" | its number in the menu, its sound | still works: the other lines | logic.test.mjs, hq.test.mjs |

## Who sees what

| Who | What |
|---|---|
| Aakash | the email, the alert, the red line in HQ |
| Owner, staff, trainer, member | nothing new |

## Other side

| Event | Who is told | How fast |
|---|---|---|
| The question fails that makes it a stop (B2) | Aakash | 10 to 20 minutes |
| A good answer comes after the alarm | Aakash | 10 to 20 minutes |

Source of truth: the rows for "does it answer", the KV entry for "what was he told". HQ's page asks every minute. Android and iPhone: no change.
