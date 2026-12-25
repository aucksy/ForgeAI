# Design: which messages count, and where (R-1251)

Read on 24 Dec 2026, the newest version of each function: `_message_quiet` and `owner_send_message` (6 values) in 0042; the `p_once` form in 0140, which only calls the first; `_challenge_rewards` in 0047 (0048 and 0091 change its callers, not itself; since 0048 each "Give" is one call, so one message for each winner); `owner_messages` in 0025. 0173 raised two other limits. So D-75 is still true in the files on main. The live database was not read.

## Before and after, for one gym and one India day

| Message | Before | After |
|---|---|---|
| To everyone, a group, timed, or another kind to one member | 10 together with all others; no pop-up from the 3rd | the same 10 and the same 3rd, but personal and prize messages are not counted |
| Announcement sent now to exactly one app member ("Well done", "How's it going?") | in the 10; no pop-up from the 3rd | the first 2 to one member and the first 50 of the gym: not in the 10, always a pop-up; any further one: as before |
| To a challenge winner | in the count; no pop-up from the 3rd | no count; always a pop-up; one for each won challenge |
| Offer, event | 1 a day, 3 a week | the same |

## Decisions

- D1. A new column `gym_messages.apart`: null, `person` or `prize`. Old rows stay null and count as before.
- D2. The server decides `person` by itself: kind `announcement`, no later time, exactly one active app member of the gym in the list, and a free place left. The panel sends the same call as now. An open older panel page sends with the new rule too, but its own early check still counts every message until the page is loaded again: Training progress has no early check, the Messages page and the assistant have one.
- D3. A message taken back keeps its place in the 2 and the 50, as in the 10. If not, send and take back would have no limit.
- D4. No new refusal. When the free places are used up, the message is an ordinary one: it counts in the 10 and gets the ordinary refusal words. A personal message that reaches nobody active answers `NO_ONE`, also after the 10.
- D5. The count runs under the gym's row lock that `owner_send_message` already takes. Two taps at once cannot pass the limit. The same send tried again (0140) is still one message.
- D6. Prize messages need no limit: a winner's line leaves "pending" once only (0047).
- D7. Lines are swapped inside the live functions, as in 0173. Each swap must match the expected number of times, or the file stops.
- D8. The mark is in the owner's answers only. The member app gets the same keys as before.
- D9. No pop-up rule for the night exists in the send path. The one time rule there (a pop-up more than 6 hours late is dropped) does not change.

- D10. The panel reads the key `apart` in the Sent list. Until a row carries it (also as null), the panel keeps the old check and the old line "without a phone pop-up", so its words never run ahead of the server. The Sent list holds no member ids, so the panel cannot count the 2 for each member: from the third personal message of a day to the same member, the owner learns the ordinary limit, or the missing pop-up, from the server after "Send". Nothing is sent wrongly.
- D11. The Sent list holds the newest 100 ordinary rows and the newest 100 marked rows, newest first. So praise and prizes push no timed message out of it.
- D12. The free places count for each app entry of a member. A person who joined twice has two entries, so 2 free places in each.
- D13. "Give" for a prize now tells HQ to send the pop-ups at once, as a message does.

## Order with the files of the Admin chat

Read on 24 Dec 2026 in the Admin chat's folder:
- 0196 (member-told-right, R-1199) replaces one of the five functions as a whole: `_message_quiet`. It does not touch the other four. My two swaps there fit the text of 0042 and of 0196 (the line `where gym_id = new.gym_id and withdrawn_at is null` and the line `return new;`, one time each).
- 0197 (desk-alerts-reach-someone) was not in any Admin folder yet, so it is NOT compared.

The safe order is 0196, then 0198. If 0196 runs after 0198, it wipes the two swaps in `_message_quiet`: prizes and praise go silent again and count for the pop-ups. Then run 0198 again; it puts back only what is missing. 0198 alone, without 0196, is also safe. If a swap text is not found, 0198 stops, names the function and swaps nothing.

Three checks of 0196's test expect the old rule for a note to one member, and go red when both files are in: "calm note after three", "calm three notes" and "calm note as 3rd". With 0198 these notes ring. The chat that joins second writes the new values: `false/due`; `false/due,false/due,false/due`; `false/due`.

In the panel, both changes edit `calmNudge` and its two calls. Joined: keep Admin's version (its `kind` and `toOne`), count only rows without a mark in `live`, and skip the line when `standsApart` is true.

Source of truth: the server's count. The panel's count from the Sent list only warns early. Android and iPhone: no difference, no app change.

## Impact map

| Journey | Also used by | Still works | Proof |
|---|---|---|---|
| Messages to all members | Messages page, AI assistant | still works: messages to all members; none for the AI assistant: it uses the same send, and `apps/dashboard/test/crm/assistant/planExecute.test.ts` holds its words | `supabase/tests/0042_message_calm.sql`, `0198_praise_own_limit.sql` part 2 |
| Offers, timed and group messages | Messages page, AI assistant | still works: offers, timed and group messages; none for the AI assistant: the same send, `planExecute.test.ts` | `supabase/tests/0025_workout_offer.sql`, 0198 part 4 |
| Giving challenge prizes | Challenges page, member's plan | still works: giving challenge prizes; none for the member's plan: the free days are given by the same function, which this change does not touch | `supabase/tests/0047_challenge_rewards.sql`, 0198 part 7 |
| The same send tried again | Training progress, Messages page | still works: the same send tried again; none for Training progress and the Messages page: they only send, the answer comes from the same record | `supabase/tests/0140_once_writes.sql`, 0198 part 5 |
| The member's inbox and notification switches | member app, all versions on phones | still works: the member's inbox and notification switches; none for older app versions: the member app reads the same answer | `supabase/tests/0038_member_push.sql`, `0106_new_member_messages.sql`, 0198 part 5 |

## Who sees what

| Who | Sees |
|---|---|
| Owner | "Sent. It is in their app now."; after the free places, the same words as today, also at the 10 |
| Trainer | "Only the gym owner can send these from here for now.", as before |
| Member with the app | a pop-up and the message in the list |
| Member who left, or has no app | nothing; the owner reads that this member is not on the app any more |
| Paused gym | sending is refused, as before |

## Other side

| Action | Who must know | How and how fast |
|---|---|---|
| The owner sends praise | that member | the phone's pop-up, through the same sender as every gym message, started at once |
| The owner gives a prize | that winner | the same; the start at once is new (it waited up to a minute) |
| The 10 are used up | the owner | at once, in the line under the buttons, with today's words |
