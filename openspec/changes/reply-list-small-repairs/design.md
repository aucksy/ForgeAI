# Design

- `apps/dashboard/src/crm/logic/feedback.ts`, `syncHelp`: an answer other than 200 and 401 asks `/api/help/replies` once (`refreshHistory`), only when nobody signed out and the gym is the same. 401 asks nothing more. No internet: nothing more, as before.
- `rateHelp` sends `old`, the random number of this browser, while it is kept. `deploy/panel/help.js` `handleHelpRate` looks for the question under both; a number that starts with `p-` is never taken as `old`.
- `Feedback.tsx`, `WhatsNew.tsx`, `hinglish.ts`: three sentences through `t()`.
- `apps/hq/public/app.js`: the words "says it is gym", and "Deleted" in place of the code box and the button.
- `deploy/panel/helpArticles.js`: "Each person sees the questions from their own sign-in."

| State | Result |
|---|---|
| Gym server down, question of this browser has a reply | the reply shows |
| Sign-in ended (401) | the list stays as it is |
| Signed out while the list was on its way | nothing is written |
| Rated under the old number | saved once |
| A stranger with another number | refused, 404 |

Risk: low. Undo: this commit back.
