# Verify

Read by a fresh reader on 25 Dec 2026 against cloud run 51737540212 (commit f7b614c53). The same tests, and the tests that were new then, ran green in cloud run 51793409350 on c29d09e51, the commit that landed. PASS = the named test ran green in that run. PARTLY = the part that is written there was not tried. WAITS = not built, it waits for an answer.

Short names: `E2E` = apps/dashboard/e2e/desk-small-truths.spec.mjs (its tests run on a phone and on a computer). `unit/x` = apps/dashboard/test/crm/x.

Counts: PARTLY 13, PASS 44.

## branches-and-numbers

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a payment waits | `E2E`, "another branch opens only when all is sent; a search with many finds says so" | PASS |
| all is sent | `E2E`, the same test (the button "Open {name}" in Settings works by itself after the send) | PARTLY: on the page All branches itself, "the line goes and Open works, with no reload" is not checked; the test loads that page new first |
| a member of the branch that is open now | `E2E`, the same test | PASS |
| a refused payment does not lock the branches | `unit/offlineMoneySaid.test.ts`, "open when only refused things are on the device; closed again when something waits to be sent" | PARTLY: checked on the branch list at the top only (same count is used); "Open" on All branches is not drawn or tapped after a refusal |
| no internet | NEW (25 Dec; ran green in 51793409350) `E2E`, "no internet after "Add branch": Open is grey with "Needs internet", and no line about sending" | PASS |
| a branch that was just added | `E2E`, "another branch opens only when all is sent; ..." | PASS |
| plans that ended | `unit/branches.test.ts`, "lists across branches say which branch each member belongs to" (c2, c3, c1) | PASS |
| a search with many finds | `E2E`, "another branch opens only when all is sent; ..." (50 and 51 finds) | PASS |
| new members in the Monday summary | `unit/launchFixes.test.ts`, "counts only last week and says it in plain lines"; `unit/ownerNumbers.test.ts`, "joined inside the days, newest first, archived left out; ..." | PARTLY: "the assistant's week answer" is not checked with an archived member (`unit/assistant/answer.test.ts` "week_summary: ..." has none); the code uses the same count |
| Your growth says how it counts | `unit/businessGrowth.test.ts`, "R-1202: the lines under the names say how the page counts" (both full sentences) | PASS |
| a month that is not final in the Excel file | `unit/businessGrowth.test.ts`, "R-1202: a month that is not final keeps all its numbers and says "Not yet" in the last column"; `e2e/growth.spec.mjs` J-G1 | PASS |
| clock times in the data file | `unit/gymExport.test.ts`, "R-1202: clock times are India time, and the file says so" and "a file name any phone or computer accepts" | PASS |
| still works: a final month keeps its figures | `unit/businessGrowth.test.ts`, "has a row per month with the same figures as the page" (whole row of Apr 2026, "Yes") | PASS |
| still works: totals and Fees due order | `unit/branches.test.ts`, "each branch: active, ending soon, dues, money, ..." and "lists across branches say ..."; NEW (25 Dec; ran green in 51793409350) `unit/branches.test.ts`, "lists across branches say ..." now has three people who owe | PASS |
| still works: a downloaded file is imported again | NEW (25 Dec; ran green in 51793409350) `unit/importFixtures.test.ts`, "the sheet "Members" opens by itself, and the same members come out; ..." | PASS |
| still works: the growth print page | `e2e/growth.spec.mjs`, "J-G1 owner: Your growth from Today and More; ..." | PARTLY: "never the update line" is not checked (no test prints while the line shows; the code has no-print) |

## desk-words-true

| Scenario | Proof | Verdict |
| --- | --- | --- |
| changed and not saved | `e2e/timings.spec.mjs`, "J70 gym timings: ..."; `E2E`, "R-1202 timings: after the save the page says what members see right now" | PASS (the plan words were older than the screen; corrected on 25 Dec 2026) |
| never saved | `e2e/timings.spec.mjs`, "J70 gym timings: ..." | PASS (the plan words were older than the screen; corrected on 25 Dec 2026) |
| saved | `E2E`, "R-1202 timings: after the save the page says what members see right now" (after the save, and changed back) | PASS |
| the save fails | `e2e/other-forms-own-fields.spec.mjs`, "R-1205 phone: no answer from the internet, the change stays on the form and nothing is sent" | PARTLY: "Not saved yet. ... stays" is not checked, only the alert and the kept form |
| a wrong time | NEW (25 Dec; ran green in 51793409350) `e2e/timings.spec.mjs`, J70 (the line shows at the overlap and goes when it is fixed) | PASS |
| an empty Shop page | `unit/deskSmallTruths.test.ts`, "never sends anybody to a page or a tab that does not exist" | PARTLY: only the old wrong words are refused; the new sentence and the gym code are not checked |
| reminders and offers in a gym that is not online | the same source test | PARTLY: "the words name Settings → Sign-in & data" is not checked on either page |
| staff of a new branch | the same source test | PARTLY: "Settings → Sign-in & data" and "Staff & sign-in codes" are not checked in the tip |
| the owner asks a question with no credits left | `E2E`, "no AI credits: Help starts the message, and the assistant is still there"; `deploy/panel/helpPages.test.mjs`, "whyLine: ..."; `deploy/panel/helpCredits.test.mjs`, "the admin help box: ..." | PARTLY: only "under it" (the order of the two buttons) is not checked |
| the owner asked for credits | `E2E`, the same test; `unit/deskSmallTruths.test.ts`, "yes: ..." (Hindi letters) and "leaves out the very sentence of the server" | PASS |
| a question about selling on credit | `E2E`, the same test; `unit/deskSmallTruths.test.ts`, "no: ..." (credit card, PT credits, Hindi letters) | PASS |
| the front desk has no credits left | `e2e/ai-questions-uat.spec.mjs` (desk part, lines 248 to 250); `deploy/panel/helpCredits.test.mjs`, "the admin help box: ..." | PASS |
| nobody has joined in the app | `E2E`, "the pages for members say how many have joined in the app"; `unit/deskSmallTruths.test.ts`, "nobody, one, some, and the most one read gives" | PASS (the plan words were older than the screen; corrected on 25 Dec 2026) |
| some have joined | `E2E`, the same test (1 and 12); `unit/deskSmallTruths.test.ts`, "on Automatic reminders the second sentence is about reminders" | PASS (the spec does not name the third sentence of unsaved Gym timings: "They will see this after you save.") |
| several challenges | `E2E`, the same test (one running, one planned, the line stands once) | PARTLY: "above the first of them" is not checked |
| the list is not known | `E2E`, the same test (the server answers 500); `unit/deskSmallTruths.test.ts`, "says nothing while the number is not known" | PARTLY: "loading" and "the gym is not online" are not checked on a screen |
| still works: the set-up step ticks after saving | NEW (25 Dec; ran green in 51793409350) `e2e/timings.spec.mjs`, J71 (open before the save, done after it) | PASS |
| still works: staff and members read their own line | `deploy/panel/helpPages.test.mjs`, "whyLine: members never read about credits; the owner and staff each read their own next step" | PASS |
| still works: the front desk reads the saved timings | `e2e/timings.spec.mjs`, "J71 gym timings: the front desk sees them but cannot change them; ..." | PASS |

## open-tab-after-update

| Scenario | Proof | Verdict |
| --- | --- | --- |
| the desk comes back to a tab after an update | `unit/panelUpdate.test.ts`, "a hidden tab never asks; it asks when somebody looks at it again"; `E2E`, "an update while the tab is open: ..." (line and button) | PASS (two halves, no single test hides the tab and then sees the line) |
| the tab stays in view across the update | `E2E`, "an update while the tab is open: the line, then Reload opens the same page, still signed in" (76 minutes) | PASS |
| nobody is signed in | `E2E`, "R-1202 the sign-in page shows the update line; the demo gym never asks and never shows it" | PASS |
| no update | `E2E`, "no update, a script that is not there yet, a Wi-Fi page: no line, and few questions" | PASS |
| the site gives no clear answer | `E2E`, the same test; `unit/panelUpdate.test.ts`, "R1: ...", "an error page, ...", "after no answer the next look asks again" | PASS |
| the panel asks seldom | `unit/panelUpdate.test.ts`, "3 hours in view: at most 3 questions", "20 looks in the first minute: ...", "a hidden tab never asks; ..." | PASS |
| the demo gym | `E2E`, "R-1202 the sign-in page shows the update line; the demo gym never asks and never shows it" | PASS |
| something was typed on this page | `E2E`, "something was typed on this page: it asks first; no internet at the tap: no reload"; `unit/unsavedWork.test.ts`, "typed words count on their own page, until they are saved"; NEW (25 Dec; ran green in 51793409350) `E2E`, "typing alone asks, and so does a colour picked in Branding; after Save nothing is asked" | PASS |
| work done by taps only | `E2E`, "work done by taps only: Reload asks for a tapped template, an import under review and an open form"; NEW (25 Dec; ran green in 51793409350) `E2E`, "typing alone asks, and so does a colour picked in Branding; ..." | PASS |
| an import is being saved | `E2E`, the same test | PASS |
| our site never answers | `E2E`, "something was typed on this page: ..."; `unit/panelUpdate.test.ts`, "no answer from %s within the time limit: ..." | PASS |
| reload works | `E2E`, "an update while the tab is open: ..." | PARTLY: the button reads "Loading…" is not checked |
| no internet at the tap | `E2E`, "something was typed on this page: ..." | PASS |
| a payment waits to be sent | `E2E`, "a payment waits, then Reload: it is still there and is sent once" | PASS |
| a script was gone for a moment | `apps/dashboard/test/legal/selfHostFonts.test.ts`, "built files and the font sheet are always re-checked; nothing is kept for a year" | PARTLY: only the rule in the headers file is checked; "gets the script, and the panel opens" is not. A live read of the header after the deploy would show it |
| a page in the place of a script is not kept for offline use | `unit/swKeeps.test.ts`, "a script is kept; a page in the place of a script is given on, but not kept" and "while its script is not there yet: ..." | PASS |
| Excel import | `E2E`, "a part of the page does not load: the file is not blamed, and Reload is there" | PASS |
| Download data | `E2E`, the same test | PASS |
| the assistant gets an answer that an old page does not know | NEW (25 Dec; ran green in 51793409350) `e2e/assistant-uat.spec.mjs`, "AI Assistant R-1202: an answer that this page does not know: ..." | PASS |
| still works: a broken file is still called a broken file | `E2E`, "a part of the page does not load: ..." (last part); `unit/panelUpdate.test.ts`, "a damaged Excel file is not that error" | PASS |
| still works: the offline bar and the move bar | `e2e/offline.spec.mjs`, "J34 offline: ..."; `e2e/move.spec.mjs`, "J105b something saved offline still waits: ..." | PASS |
| still works: a tap on an alert asks before it closes a form | `unit/alertTaps.test.ts`, "on Members: "Cancel" keeps the page, "OK" goes" and "the words, in English and in Hinglish" | PASS |
