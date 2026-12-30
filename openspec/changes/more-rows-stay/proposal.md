# Each row of the menu keeps its place (change id: more-rows-stay, card R-1420)

## Mentor view
- **Right problem: yes.** On the page More, up to four rows came in one after the other, each a moment after the page. Each pushed the rows below it down. A person at the desk who taps "Shop" in that moment opens "Plans" or "Invite members".
- **The simple way was taken.** No grey empty lines and no waiting page: the device remembers which rows this person has, and draws them at once. No new look, and no row goes away.
- **Not built:** an answer from the server before the page opens. It would make each start of the panel slower for one rare moment.
- **My recommendation:** build it, together with the other repairs of the audit.

## Owner summary
**What it is.** The rows of the page More and of the computer's side menu stand still.
**After:**
1. Every row stands in its place from the first moment. The number beside it ("2") comes a moment later and moves nothing.
2. Without internet, or when an answer is late, the rows stay as they were the last time.
3. The pages "All branches" and "AI Assistant" say "Loading…" until their answer is there. If it does not come, they say so and have "Try again".
**What can still move, one time.** A new device learns two things with the first answer: "All branches" for an owner with 2 branches or more, and the trainer rows for a person with the "Trainer" tick. Also "Set up your gym", when the owner moved it down on another device. From the second visit they stand still.
**Cost.** Rs 0. No database step, no app release, no new screen.
The tables "Who sees what", "Other side" and "Impact map" stand in design.md.
**Questions for you.** None.

## Root cause
Each row was hidden until its own answer came. The tests waited for the answers, so nobody saw the moment before. Stage: user states (the moment before an answer). Type: LATE-ANSWER-MOVES-THE-PAGE.

## Gate
- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: see review.md
- No new design: the same rows, in the same places
- Needs his own yes later: the panel deploy

## Capabilities
### New Capabilities
- `more-rows-stay`: a row of the menu never moves because an answer of the server came late.

## Impact
apps/dashboard/src/crm/logic/lateRows.ts and ui/useLateRows.ts (new); CrmApp.tsx; ui/screens/More.tsx, Assistant.tsx; ui/MemberMessageParts.tsx, QuestionParts.tsx; assistant/useAssistant.ts; branches/context.tsx, BranchProvider.tsx, AllBranches.tsx; BranchSwitch.tsx; ui/OnTheWay.tsx (new), InviteFab.tsx, AppShell.tsx; gympage/pageState.ts, pagesOpen.ts; shop/trainerApi.ts; assistant/api.ts; lang/hinglish.ts.
