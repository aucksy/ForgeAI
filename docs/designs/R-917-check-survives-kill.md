# R-917 addendum: the WhatsApp check survives an app the phone closed (10 Dec 2026)

## What a member sees today
Verify your gym membership -> type number -> "Verify with WhatsApp" -> WhatsApp opens with "MettleUp code 123456" ->
member sends it -> comes back. If the phone closed MettleUp while WhatsApp was open (iPhone does this often; seen in
iPhone run 48426537054, big iPhone at the largest text), the app opens on the EMPTY verify form. The number is gone,
the sent message is wasted, and the member must type the number and send a second message.

Cause: `useGymFirst` keeps `step: 'waiting'`, `start` (the check) and `number` in memory only. Only "joined, verify
next" is saved on the phone (G2 A4 in the R-917 design). Shared code: Android has the same gap.

## The fix
1. When the check starts (`startVerify`, after `startCheck` answers), save one record on the phone, key
   `forgeai-gym-first-check`: `{ code (gym join code), start (CheckStart), number, at }`.
2. Read it back where the verify screen opens:
   - welcome host: `resumeJoined()` (after it restores the joined gym);
   - app host: `openVerify()` (the /verify-gym screen) when its state is fresh.
   Use it only when: the gym code matches the open gym, and `start.expiresAt` is still in the future (the server's own
   limit for the code). Then set `step: 'waiting'`, `start`, `number`, `triedNumber`, and start the poll again. The
   waiting card shows; the poll finds the message the member already sent.
3. Delete the record when: "Start again" (`restartVerify`), "Try another number", a proof arrives (`onProof`, before
   it is used, so a used proof is never polled again), `clearJoined`, `forgetGymFirst` (Erase everything / Leave gym).
   An expired or damaged record is deleted when read.
4. A pure function `parseCheck(raw, code, nowMs)` in gymFirst.ts decides "use it or not" (unit-tested).

## Must not
- Never resume a check for another gym, or one past `expiresAt`.
- Never keep the record after Erase everything or Leave gym (eraseCoverage test lists every key).
- Never open WhatsApp again by itself on resume (the member already sent the message).

## Tests
- Unit: parseCheck (match, other gym, expired, damaged, missing fields); resume sets waiting + poll; restart, try
  another, proof, clear and forget delete the record; erase coverage includes the new key.
- iPhone: ios-r917-join step "after verify tap -> Home -> back" passes on small and big iPhone, normal and largest text.
