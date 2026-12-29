# Arrow keys, prize days for many winners, and an HQ page that stays open (change id: arrow-keys-and-open-pages, card R-1397)

## Mentor view
- **Right problem: yes, small.** With the keyboard, a look through the branch list opened each branch on the way. One failed prize stopped the prizes of all winners after it.
- **The simple way was taken.** One small part for all rows of choices, and the line that the gym panel has already for an update.
- **Not built:** a faster fill of missing details in an import. It needs a new bulk save of member data: a card of its own.
- **My recommendation:** build it as one batch.

## Owner summary
**What it is.** Small faults from the audit, in the gym panel and in HQ.
**After:**
1. The list of branches: the arrow keys only name a branch, and Enter opens it. With a mouse or a finger nothing changes.
2. Dark and Light, English and Hinglish, "Paid by" and the two logos: the arrow keys move the choice, as a screen reader says.
3. "Give all their free days" goes on when one winner fails. The line then says who did not get the days.
4. HQ says "HQ was updated" on a page that stays open, with a "Reload" button.
5. "Other ways back in" tells a screen reader if it is open.
**Cost.** Rs 0. No database step, no app release, no new screen.
**Questions for you.** None.

### Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| Owner with branches, on a computer | The branch that the arrow keys name, and "Press Enter to open this branch." | Open it, or take it back with Escape |
| Owner with one branch | No change | No change |
| Owner, a challenge has ended | How many winners are done, and who is not | Tap "Give all" again for the rest |
| Front desk and trainer | The arrow keys work in a row of choices | As before |
| HQ | "HQ was updated" with "Reload" | Finish typing, then reload |
| Member | No change; the free days come as before | No change |

### Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A winner gets the free days | The member | The alert and the new end date in the app, as before | At once |
| A winner does not get them | The owner | The line with the names | At once |

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| branches/BranchSwitch.tsx | The top of every page | still works: a pick with a mouse or a finger opens the branch at once | apps/dashboard/e2e/branches.spec.mjs |
| ui/forms/MemberSteps.tsx ChoiceTiles | Sell a plan, Import | still works: a tap on "Paid by" picks it, and the receipt says it | apps/dashboard/e2e/desk.spec.mjs |
| ui/kit.tsx Button | Every page | still works: a button without the new part is the same as before | apps/dashboard/e2e/desk.spec.mjs |
| ui/screens/Challenges.tsx Winners | The Challenges page | still works: "Give" for one winner says what happened | apps/dashboard/test/crm/challengeConfirm.test.ts |
| apps/hq/public/app.js, the lines at the top | Every HQ page | still works: a red line of an outage shows at the top | apps/hq/test/logic.test.mjs |

## Root cause
The parts were made for a finger and for the good case. Stage: user states. Type: GOOD-CASE-ONLY.

## Gate
- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel and HQ, not the Android app
- Critic review: see review.md
- No new design: one line that the gym panel has already, and keys
- Needs his own yes later: the panel and HQ deploy

## Capabilities
### New Capabilities
- `arrow-keys-and-open-pages`: choices move with the arrow keys, one failed prize never stops the others, and HQ says that it was updated.

## Impact
apps/dashboard/src/crm/ui/radioKeys.ts (new), ThemeToggle.tsx, LangToggle.tsx, kit.tsx, forms/MemberSteps.tsx, screens/Challenges.tsx; branches/BranchSwitch.tsx; brand/BrandingScreen.tsx; auth/ForgotPin.tsx; logic/challenges.ts; apps/hq/public/app.js, logic.js.
