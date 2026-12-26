# How it works

1. `supabase/migrations/0212_desk_answers_the_app.sql`. Two deferred constraint triggers on `crm_records` (a member or a plan is added; a member's number, name, pass company, archive mark or removal changes; a plan's end, cancel mark or removal changes). They run at the commit of the desk's save, after 0147 and 0167.
   The panel saves the person first and the plan in a save of its own a moment later (`memberJourney.ts`, `JoinedOnlineCard.tsx`, `execute.ts`). So the line with no plan waits 30 seconds (0205's sender leaves a note of the future alone), and `_r1317_plan_came` turns it into "Welcome!" when the plan comes in that time.
2. `_r1317_saved` looks first if anybody at the gym waits. If not, it ends.
3. `_r1317_let_in` reads the record as it stands then, and links with the rules that the app uses by itself when it is opened: the claim rule (0133), the sure rule for the person (0105), and 0167's "no other app member uses this record" (the same person's older, quiet install does not count: 0151's rule). It never links more than the app does; when several people wait with one number, only the one whose first name is on the record.
   `_r1317_not_theirs` is the one question for two people on one number: the first name when several wait, and "another app member uses this record". 0147's `_r950_joined` and 0167's `_r1082_number_set` get it too, by a change of their live text (0191's fault lines stay).
4. 0147 and 0167 run before it, inside the save. They remove the waiting number, so nothing is left to do: never two pop-ups.
5. `_r1082_ask_closed` is 0167's function with 0191's fault line; the part for a request with a join form is new.

## Connected journeys

| Journey | Still works because |
|---|---|
| "Refresh" and opening the app (`member_relink`) | not touched; it finds the person linked |
| First plan (0147), number after a request (0167) | not touched; they run first |
| Reinstall joins up (0151, 0189) | `_r950_link` is the same call as before |
| "Joined your gym" alert of the desk (0189) | made at the join, not here |
| Import of a list | the panel saves the people first and their plans later. A person of an import lets nobody in by itself (an old member would look like a new one); the plan does, by the claim rule. No plan at all: the app links when it is opened, as today |
| Undo of an import | a deleted or archived record lets nobody in, and a line that still waits its 30 seconds goes |
| Desk with two devices | the closed request gets a new version after the save, so each device reads it |
