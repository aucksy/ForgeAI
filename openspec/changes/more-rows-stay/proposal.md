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
**Questions for you.** None.

### Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| Owner, any visit | AI Assistant, Member messages, Training progress and Member questions from the first moment | Tap any row at once |
| Owner with 2 or more branches | "All branches" from the second visit on that device | Open it; the page waits for the list |
| Front desk without the Trainer tick | Member messages from the first moment, no trainer rows | As before |
| Front desk with the Trainer tick | The trainer rows from the second visit on that device | As before |
| Demo gym, or a gym kept only in one browser | No change | No change |
| Member | No change | No change |

### Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner takes the "Trainer" tick away | The person at the desk | The trainer rows go with the next answer of the server; until then the page itself says that it is not for them | In a second or two |
| MettleUp switches a part off for a gym | The owner | Its row goes with the next answer | In a second or two |

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| ui/screens/More.tsx | Every phone of a gym | still works: a gym without Member messages has no such row | apps/dashboard/e2e/member-messages-uat.spec.mjs |
| CrmApp.tsx side menu and bottom bar | Every page | still works: the number on Member messages goes down after a reply | apps/dashboard/e2e/member-messages-uat.spec.mjs |
| assistant/useAssistant.ts, ui/screens/Assistant.tsx | The round AI button, Today, the assistant page | still works: a gym without the assistant goes back to Today | apps/dashboard/e2e/assistant-uat.spec.mjs |
| branches/BranchProvider.tsx, AllBranches.tsx | The branch list at the top, import | still works: two branches are added up on All branches | apps/dashboard/e2e/branches.spec.mjs |
| ui/InviteFab.tsx | Every page of a phone | still works: the front desk has the button in the place of the assistant's | apps/dashboard/e2e/invite-button-uat.spec.mjs |
| gympage/pageState.ts, pagesOpen.ts | The web page editor, Set up your gym | still works: the row shows when gym web pages are open | apps/dashboard/e2e/web-page-uat.spec.mjs |
| ui/QuestionParts.tsx | Today, the trainer pages | still works: an answer takes the number down | apps/dashboard/e2e/alerts-uat.spec.mjs |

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
