# Design: more-rows-stay

- **D1 One rule for two menus.** `useLateRows` answers for the side menu and for More, so they can never differ. Six rows wait for the server: AI Assistant, All branches, Member messages, Training progress, Member questions, Your web page.
- **D2 Four answers.** Yes: the row is there. No: it is not. Not known yet: what this device kept, else the usual answer for that person (owner: the assistant, messages and the two trainer rows; front desk: messages). A failed answer is "not known yet". Switched off just now (the assistant): hidden for this visit, and nothing is kept.
- **D3 What is kept.** Only a real yes or no, in this browser, for one person in one branch, at most 12 of them. No name, no number and no message. When the browser's store is blocked, the usual answer counts.
- **D4 No new power.** A row is only a link. The server still decides what a person may read, and each page says so when it is not for them. The questions are still asked only for a person whom the server named as owner or trainer, never because of a kept row.
- **D5 The pages behind the rows.** They must work when they are opened before the answer: "All branches" waits for its list, and has "Try again" when the list does not come. The assistant does the same when its credits cannot be read, and goes back to Today only on a real "no".
- **D6 No internet.** No answer is "not known yet", so the rows stay. A tap gives the card "needs the internet", as for Shop.
- **D7 What stands beside the menu.** The list of branches over the side menu is taller than the gym name: its room is there before it comes. The round Invite button stands above the place of the assistant's button from the first moment. "Set up your gym" keeps its place, top or bottom, until the gym's web page is known (its last step).

## Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| Owner, any visit | AI Assistant, Member messages, Training progress and Member questions from the first moment | Tap any row at once |
| Owner with 2 or more branches | "All branches" from the second visit on that device | Open it; the page waits for the list |
| Front desk without the Trainer tick | Member messages from the first moment, no trainer rows | As before |
| Front desk with the Trainer tick | The trainer rows from the second visit on that device | As before |
| Demo gym, or a gym kept only in one browser | No change | No change |
| Member | No change | No change |

## Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner takes the "Trainer" tick away | The person at the desk | The trainer rows go with the next answer of the server; until then the page itself says that it is not for them | In a second or two |
| MettleUp switches a part off for a gym | The owner | Its row goes with the next answer | In a second or two |

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| ui/screens/More.tsx | The row Member messages | still works: a gym without Member messages has no such row | apps/dashboard/e2e/member-messages-uat.spec.mjs |
| CrmApp.tsx side menu and bottom bar | The number on Member messages | still works: the number on Member messages goes down after a reply | apps/dashboard/e2e/member-messages-uat.spec.mjs |
| assistant/useAssistant.ts, ui/screens/Assistant.tsx | A gym without the assistant | still works: a gym without the assistant goes back to Today | apps/dashboard/e2e/assistant-uat.spec.mjs |
| branches/BranchProvider.tsx, AllBranches.tsx | All branches | still works: two branches are added up on All branches | apps/dashboard/e2e/branches.spec.mjs |
| ui/InviteFab.tsx | The round button of the front desk | still works: the front desk has the button in the place of the assistant's | apps/dashboard/e2e/invite-button-uat.spec.mjs |
| gympage/pageState.ts, pagesOpen.ts | The row for gym web pages | still works: the row shows when gym web pages are open | apps/dashboard/e2e/webpage-uat.spec.mjs |
| ui/QuestionParts.tsx | The number on Member questions | still works: an answer takes the number down | apps/dashboard/e2e/alerts-uat.spec.mjs |

The changed parts also stand on Today, in the import, on the trainer pages and in the menu of every other page. These have no test of their own here: the whole browser run at the landing opens them.
