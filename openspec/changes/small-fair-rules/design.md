# Design: small-fair-rules

- **D1. Lines are added at one place of the live text.** The file reads each function as it stands, adds the rule before one known line, and stops when that line is not there exactly once. So a newer text is never lost, and a second run changes nothing.
- **D2. The status comes from HQ's own log.** The newest "suspend_gym" line whose old status was "trial" or "active". A gym that was paused two times keeps the status of the first pause. No line: "active", as before. HQ's button sends "Un-pause" as its reason; on a gym that is not paused that changes nothing, so a second press or a second tab never does more. The old server only writes the reason down.
- **D3. Classes left** = the classes of the packs that run now, less the classes written down as done. **Booked from now on** = bookings that are not cancelled and not over. The same count as the panel. The function holds the lock of the gym's bookings already, so the second desk counts the first booking.
- **D4. A pack that has none left does not stop a booking.** The rule works only when at least one class is left.
- **D5. Is the work there?** The panel gives the request id of each part. The server finds the sale, the payment, the enquiry or the expense with that id, the membership that now ends on the day the task asked for, or the message with its once-only id, saved since the credit was taken. Every part must be there. What the server cannot recognise counts as "not there", so an owner never loses a credit because of a doubt.
- **D6. Old and new together.** The new panel works with the old server (it only sends two more fields). The old panel works with the new server (a message without its mark counts as "not there").
- **D7. The panel reads TASK_DONE as "saved".** The card says "This was saved." and is done. A message is asked once more with its once-only id: that sends nothing twice, and the list for WhatsApp still opens.
- **D8. Order.** The panel and HQ first, then this file: an older panel has no own words for NO_CLASSES and shows its general line.
- **D9. Undo.** Run the three functions again from 0027, 0065 and 0071, and drop the helper. No row changes.

## Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| HQ | The status from before the pause; a second press of "Un-pause" changes nothing | Mark the gym as checked, as before |
| Owner | A clear line when the last class is taken; true AI credits | Sell a pack, or cancel a booking |
| Front desk | The same line when the last class is taken | Sell a pack, or cancel a booking |
| Trainer | The same bookings | As before |
| Member with one class left | One booking, not two | As before |
| Member with no class left | As before | As before |

## Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| HQ un-pauses a gym | The gym | Its panel opens again, as before | At the next page |
| The last class is booked at one desk | The other desk | The line at the press, and the booking in the schedule | At once |
| An AI task did not save | The owner | The credit is back in the wallet | At once |

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| hq_set_gym_status | Pause and Un-pause in HQ, and the mark "checked" | still works: HQ marks a new gym as checked, and a pause closes the gym | supabase/tests/0232_small_fair_rules.sql |
| owner_book_pt | The trainer schedule and the member page | still works: a class is booked, the same press again makes no second one, and a member with no class left is booked as before | supabase/tests/0065_trainer_schedule.sql |
| owner_ai_refund | Every task of the AI Assistant | still works: a task that did not save gives its credit back once | supabase/tests/0232_small_fair_rules.sql |
| assistant/execute.ts, the record of a task | A payment of the assistant | still works: a payment is saved after its credit was taken | apps/dashboard/test/crm/assistant/planExecute.test.ts |
