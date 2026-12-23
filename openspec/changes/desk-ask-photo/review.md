# Reviews of the plan desk-ask-photo

Both reviews were made by a fresh critic that read the plan and the code. Nothing of this plan is built. The full text of the
first one is in git (commit ce9b78c68).

## First review, 24 Dec 2026 (plan ccbac4fe2): NOT READY, repaired

| Point | Repair that stays in the plan |
| --- | --- |
| 1 A photo that the desk removed must stay away | The mark `deskAsk.noPhoto` in the FIRST save (design D10) |
| 2, 3, 11 Words of the notice | Two parts, "While your request waits" and "After the gym has added you"; "every signed-in staff member" (E1, E2). One older sentence has its own small landing (0.4) |
| 4, 8, 10 A photo that waits on the phone | No resend; "Try again" or "Continue without a photo"; sign out clears left-over files (D14, S6) |
| 5 A photo after the join | Ask the front desk (D11, S12) |
| 6 Delete only after a proven copy | Step N 6 |
| 7 One time for one request | Stored key with the time of the first tap (D4) |
| 9 Every member agrees again | Owner summary, D17 |
| 12 Storage limit | 60 MB for both photo tables together (design "Storage") |
| Builder gaps | Files named in the tasks and in docs/changes/R-1135.json |

## Second review, 24 Dec 2026 (plan ce9b78c68): NOT READY, repaired and made smaller

The critic found the design right, with 8 finds, 6 tasks that a medium builder could not follow, and a list of cuts. The main chat
took all cuts, also the biggest one: no photo step inside the verify page.

| Find | What changed | Where |
| --- | --- | --- |
| 1 Remove and leave must work when the gym's MettleUp plan has ended | Both delete the photo directly with `_desk_photo_drop`; the save of the request uses the way of `_r1082_forget` | design D12, step N 3 to 5; A1; spec "remove the photo", "she leaves" |
| 2 The step went away after the camera on the verify page | No step there any more: one page `/desk-photo`. The page below does not read while it is open | design D2, "App: parts"; C5 |
| 3 The desk's own photo was lost for "Same person" and after a failed plan | The form saves a touched photo for every desk request | handoff P7; spec "the desk takes its own photo on the form" |
| 4 "Bring them back" set no mark | It calls `beforeSave` first | handoff P7; spec "the desk removes the photo on the form" |
| 5 The base text of `member_ask_desk` | 0175 is live since 23 Dec 2026, 23:12 IST; step N starts from its text | design "How it works today", step N 8; 0.4 |
| 6 iPhone swipe on the invite page | Gone with find 2: the page's own clean-up effect runs for each way out | design table `from`; C4 |
| 7 "Remove test member" wipes the request | The trigger tests the old row too | step N 6; A1; spec "she leaves" |
| 8 Found under 18 after the join | One database function handles it (`gym_member_under18_delete`, text of 0167, read in the code): it now also deletes the member photo that came from the app. The notice says it | design D13, step N 8; E1, E2; spec "she is found to be under 18" |

| Task that was not clear | What changed | Where |
| --- | --- | --- |
| C13 | The test answers give `photo` and `askedAt`; the card after skip, send and remove is written down | C7 |
| C9, C10 | `deskPhotoAfterAsk` is awaited; the exact line is given; the verify page and the welcome use `photoNext` | C5 |
| C8 | `mode` is gone; `from` has three values in one table | design "App: parts"; C4 |
| C12, D3 | Cut: no photo comes back after Android closed the app. The clean-up of left-over files stays | design D14; C3, C5 |
| D8 | The Preview waits for the database step and the panel | D5 |

**Cut:** the second trigger with "the member record comes late", the limit of 300 photos, S14, the phone runs for joined and declined, the
way back for a photo after Android closed the app, and 29 scenarios (merged or gone).

**Found while the plan was made smaller**

| Find | What changed | Where |
| --- | --- | --- |
| The write limit of `gymApi` is 30 seconds, the plan said 15 | An own limit `DESK_PHOTO_MS = 15_000` | C2 |
| "Try again" on the verify page can also send the ask | The page opens from the kept `photoNext`, not from the button | C5 |
| On the welcome she can type her age after the ask | `adultHere()` is asked again when the app opens | design D15; C5; spec "under 18" |
| Remove and leave could wait for each other with a save of the desk | `_desk_photo_drop` takes the gym row lock first, as the desk's save does | step N 3 |
