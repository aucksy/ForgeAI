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
The tables "Who sees what", "Other side" and "Impact map" stand in design.md.
**Questions for you.** None now.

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
