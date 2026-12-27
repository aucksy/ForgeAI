# Design

One line changes in `public.owner_talk_reply(text, uuid, text)` (0069). The 4-argument form (0139) calls it, so the panel of today and an old panel both get the new words.

- Decided by the thread: `kind = 'complaint'` or `anonymous`. Not by the reply's text.
- The line is swapped inside the live function (the way of 0198). An unknown version of the function stops the file.
- The pop-up kind (`gym_reply`), the page it opens and the tag stay, so no app and no Worker changes.
- The notes that are there already get the new sentence in the same step.
- The note holds the first 150 letters of a reply; the phone shows 120 characters of the whole line (`deploy/hq/push.js`). Neither changes.
- The sentence is the one of the member app's own pop-up (`apps/mobile/src/shop/talkReplyAlerts.ts`), so the two never say different things.

Risk: low. Undo: the same swap the other way round.

| State | Result |
|---|---|
| Phone without pop-ups allowed | nothing, as today; the unread mark in the app |
| Reply sent twice by a bad connection | one pop-up (0139) |
| Gym paused | the reply is refused, as today |
| Member left the gym | the reply is refused, as today |
