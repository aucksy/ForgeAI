# Undo of an import puts everything back (change id: undo-puts-back, card R-1367)

Read in the code of 27 Dec 2026 (6c3098e50). Nothing live was read. Source: audit finds A-24 (3 finds) and A-34 (two desks give one freeze twice).

## Mentor view

- **Right problem: yes.** A new gym imports its old list in the first week, makes a mistake and taps Undo. Two things go wrong: a member seems to owe money that is not real, and a person who uses the app already goes from the list.
- **Simpler way:** take the button away when somebody uses the app. Not good: one person in the app would block the repair of 300 wrong rows.
- **What not to build:** an undo of single filled-in details (an e-mail, a birthday). The words now say that they stay.
- **My recommendation:** keep the people who are in use, give the old price back. One small database step that only reads (0220).

## Owner summary

1. **Prices.** You import a second file, and it raises the price of a plan that you have already. You tap "Undo this import". The old price is back, and the member does not owe money that is not real.
2. **People.** "Undo this import" no longer removes a member who uses the MettleUp app, was measured, has a door number, a trainer, a photo, a diet plan, a workout plan or a request. The page says how many stay, and why.
3. **No internet.** When the panel cannot see who uses the app, it removes nothing and says so.
4. **Details.** The page now says that details which the file filled in for your old members stay.
5. **Two desks, one freeze.** Two people at the desk give the same member 7 days at the same moment. Before: 14 days. Now: 7 days, and the second person reads that the plan was changed a moment ago and when it ends now. The same when the answer of your first tap got lost, for Approve of a pause, and for the AI Assistant.

**Cost.** Rs 0. One database step that only reads, and one panel deploy, each on your yes. No app release.

**Questions for you:** none.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | The four points on "Import members from Excel", Past imports | Undo, as before |
| Front desk | No undo. Point 5 on "Freeze / extra days" | Look at the new last day, then add days again if they are still needed |
| Trainer | Nothing | Nothing new |
| Member | They stay on the gym's list, with their plan | As before |
| HQ | Nothing | Nothing |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner undoes an import | A member who uses the app | Nobody tells them: for them nothing changes, which is the point | - |
| A price goes back | The member who saw the wrong due in the app | The app reads the gym's list again | When the app comes to the front |

## Root cause

- **What was missed:** the import changes records that it did not make, and keeps no mark of it; and "used by the gym" was read only from the lists that the panel holds.
- **First stage that could have caught it:** the plan of the import, question "what does undo NOT put back?".
- **Type:** UNDO-IS-NOT-THE-MIRROR. Stage fix: each plan with an undo lists every record that the action changes, not only what it adds.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| What the gym used since the import stays (16 Oct 2026) | logic/undoImport.ts | Kept, and wider |
| R-1065: an old plan that was "Not chased" goes back to that | data/local.ts undoOldPlanPrice | Unchanged; the new mark is never put on such a plan |
| Undo in parts of 1,000 records at most | data/cloud.ts | Kept: each price that goes back counts as one record |
| Only the owner can undo | ImportMembers.tsx, server 0014 | Kept; the new read refuses the desk too |

## Out of scope

- Imports of before this change have no mark, so their undo cannot give an old price back.
- Single details that a file filled in.
- The server's own refusal to delete a person who is in use. The panel is the only place that undoes an import.

## Impact

apps/dashboard/src/crm: logic/undoImport.ts, data/local.ts, data/cloud.ts, data/adapter.ts, store.tsx, types.ts, shop/api.ts, demo/demoServer.ts, ui/screens/ImportMembers.tsx, ui/forms/ExtendMembershipSheet.tsx, logic/whatsNew.ts; supabase/migrations/0220_who_is_in_use.sql and its test; tests: undoImport, cloud, importDues, desk-lists-and-amounts.spec, import.spec, desk.spec, aiimport.spec.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: 27 Dec 2026, goldfish-critic, 12 points, all answered (review.md)
- No new design: words on a page that exists
- Needs his own yes later: database step 0220 and the panel deploy
