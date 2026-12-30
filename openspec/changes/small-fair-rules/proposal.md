# Three small server rules (change id: small-fair-rules, card R-1421)

## Mentor view
- **Right problem: yes, small.** In three places the server can look at its own rows, so the answer is right on every screen.
- **The simple way was taken.** A few lines inside three functions that are there already. No table, no new screen, no new button.
- **Not built:** a stop for a booking when no class is left at all. Today the desk can do that on purpose (the panel asks to sell first), and that stays.
- **My recommendation:** build and test now. It goes live with the next database evening that Aakash agrees to.

## Owner summary
**What it is.** Three rules of the server, in one small file.
**After:**
1. HQ presses "Un-pause" on a gym: the gym gets back the status it had before the pause.
2. Two people at the desk book the last personal-training class of one member at the same moment: the first one gets it. The second one reads "All the personal-training classes this member has left are already booked. Sell more first, or cancel a booking. If you sold a pack just now, try again in a minute.", and sees the other booking in the schedule.
3. AI Assistant: the credit comes back when the work was not saved. When the work is there and only the answer was lost, the card says "This was saved."
**Cost.** Rs 0. One small database file, which waits for your yes. No app release.
**Questions for you.** None now.

### Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| HQ | The status from before the pause; a second press of "Un-pause" changes nothing | Mark the gym as checked, as before |
| Owner | A clear line when the last class is taken; true AI credits | Sell a pack, or cancel a booking |
| Front desk | The same line when the last class is taken | Sell a pack, or cancel a booking |
| Trainer | The same bookings | As before |
| Member with one class left | One booking, not two | As before |
| Member with no class left | As before | As before |

### Other side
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
| assistant/execute.ts, the record of a task | The list of done AI tasks | still works: a payment is saved after its credit was taken | apps/dashboard/test/crm/assistant/planExecute.test.ts |

## Root cause
The page counted or decided, and the server did not look at its own rows. Stage: impact map. Type: SERVER-TRUSTS-THE-PAGE.

## Gate
- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the server and the gym panel, not the Android app
- Critic review: see review.md
- No new design: one line of words
- Needs his own yes later: running file 0232 on the live database

## Capabilities
### New Capabilities
- `small-fair-rules`: the status after a pause, the last class, and the credit of an AI task come from the server's own rows.

## Impact
supabase/migrations/0232_small_fair_rules.sql; apps/dashboard/src/crm/assistant/execute.ts; apps/dashboard/src/crm/logic/trainerSchedule.ts; ui/screens/Trainers.tsx; lang/hinglish.ts; apps/hq/public/app.js; docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md.
