# Small truths at the desk (change id: desk-small-truths, card R-1202)

PRIVATE until the build. Read against the folder wt-admin-callme, branch member-told-right, commit 1adc3214b (24 Dec 2026). No test and no build was run. Two things were read on the public site on 24 Dec 2026, about 18:46 IST: the script names of the admin app, and the answer for a script that does not exist. All other faults are read in the code.

## Mentor view

- **Right problem: yes, but these are small.** No P1 row is open. Every item is a place where the panel says something that is not true, or leaves a person with no next step.
- **The most important one is smaller than the audit says.** The audit says that Download data and Excel import fail after each update. That is not so: the two files they need had the same name in five builds made between 11 November and 24 December, and on the live site. They fail only when we change the Excel library, or when the internet drops. What is true: a tab that stays open is never told about an update. We update about each day, so that part is worth it.
- **A simpler way was taken** for "Active members" and "New members". One count is repaired. The growth page keeps its own way of counting, because it shows past months, and now says so.
- **Lane manager, 24 Dec 2026:** nothing is taken away from what people see today; item 10 is in the plan with one line only.
- **What not to build now:** a page that reloads by itself (typed words would go), a new count for each diet or workout plan (each needs its own rule), and the same line in HQ (one person, another deploy).
- **Risk:** the update line is on every page of every gym. It is quiet unless the live site really names another script.
- **My recommendation:** build all nine as one change, after R-1199, R-1200 and R-1201 are on main. If one must go, drop item 8.

## Owner summary

**What goes wrong today, and what changes.** (Ten items since 24 Dec 2026, 19:08.)

| No | Today | After |
| --- | --- | --- |
| 1 | We update MettleUp while the desk has it open. The desk keeps the old version for days, and nothing says so. When a part of the page does not load, Excel import blames the gym's file | A line at the top: "MettleUp was updated. Save what you are doing, then reload this page." with the button "Reload". It never reloads by itself. When a part does not load, the panel says that, with the same button |
| 2 | Gym timings: the owner changes an hour and reads "Right now members see" with the new hour, before he saved it | "Not saved yet. After you save, members see: ..." |
| 3 | An empty Shop page sends members to a "Shop tab" that the app does not have. Three places send the owner to "Settings, Staff & sign-in", which does not exist | The real names: "Gym tab, then Shop" and "Settings → Sign-in & data" |
| 4 | "New members" in the Monday summary counts archived people; Today's numbers do not. "Active members" on Your growth can differ from Today, with no reason given | The summary counts like Today's numbers. Your growth says in one line how it counts |
| 5 | The growth Excel file shows a renewal rate and "members lost" for months that are not final, and does not say so | All numbers stay. A new last column "Final" says "Yes" or "Not yet" for each month |
| 6 | An owner with no AI credits is sent to Help. Help sends him back to the assistant | Help has a new first button "Ask for credits", which starts the message for him. "Open AI Assistant" stays under it |
| 7 | "Open" on All branches leaves a branch while its payments still wait to be sent. The branch list at the top already refuses that | "Open" waits too, with the same words. Also: the list "Plan ended" starts with the newest, and a search that stops at 50 says so |
| 8 | Branding, Gym timings, Challenges and Automatic reminders say what members see, also when nobody has joined in the app | One line says how many members have joined in the app |
| 9 | Times in "Download all your gym's data" are 5 and a half hours behind | India time |
| 10 | When a script file is gone, a browser keeps the wrong answer for a year, and the panel can stay empty in that browser | The browser asks each time if the file is still right |

**You will notice.**
- The new line shows only on tabs that were opened after this update went live. A tab that is open now has the old page, so load it once by hand.
- "New members" in the Monday summary can be lower than before, when you archived somebody who joined that week.
- Nothing is taken away. In Help, "Ask for credits" comes above "Open AI Assistant".
- A data file downloaded before this change has the old times. Do not compare the two by time.

**Cost.** Rs 0. No database step, no app release, no new screen. One panel deploy, on your yes. Each open tab asks our own site at most once an hour, only while somebody looks at it: about 10 small requests a day for each desk, of the 100,000 free ones a day.

**Questions for you.** None. No price, no default and no removal is in it.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | All nine | Reload; ask for credits in one tap; open another branch when all is sent |
| Front desk and trainer | 1; the read-only Gym timings as today; 3 on the Shop page; 8 on Challenges | Reload |
| Nobody signed in | The update line on the sign-in page | Reload |
| Owner of a gym kept only in one browser | 1, 3, 4, 5, 9 | The same |
| Visitor of the demo gym | The words of 2 to 5; never the update line | Nothing new |
| Member | Nothing new in the app; the right way to the Shop when the desk tells him | As today |
| HQ | The owner's message about credits, as today | Answer it, as today |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| We deploy the panel | Everybody with an open tab | The line at the top | At once when he comes back to a tab after an hour or more; else within 75 minutes of use |
| The owner saves the timings | Members | The Gym tab, as today | Within 10 minutes, as today |
| The owner asks for credits | HQ | The message in HQ's list, as today | At once |
| Payments wait to be sent | The owner on All branches | The line and grey buttons | At once; they work again when all is sent |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| The top of the page (CrmApp) | Sign-in, terms, every page, the bar of the old address, the offline bar | still works: the offline bar and the move bar | e2e desk-small-truths; offline3, move |
| alertTaps (one check is exported) | Tap on an alert | still works: a tap on an alert asks before it closes a form | test/crm/alertTaps |
| gymExport | Download a backup; import of our own file | still works: a downloaded file is imported again | test/crm/gymExport, aiImport |
| sheets | Excel import, branch import | still works: a broken file is still called a broken file | test/crm/sheets, importBranches, e2e import |
| Gym timings | Set up your gym (step "timings") | still works: the set-up step ticks after saving | e2e timings |
| weekNumbers | Monday summary on Today, the assistant's week answer and its idea for the week | still works: the assistant's week answer | test/crm/launchFixes, deskMoneyTrue |
| metricHint | Your growth, its print page | still works: the growth print page | e2e growth |
| growthCsvRows | The Excel file only | still works: a final month keeps its figures | test/crm/businessGrowth |
| helpPages owner line | Help box of the panel (owner). Staff and members have other lines | still works: staff and members read their own line | deploy/panel/helpCredits.test.mjs, helpPages.test.mjs |
| AllBranches, branches/logic | Totals and lists of All branches | still works: totals and "Fees due" order | test/crm/branches, e2e branches |
| public/sw.js, `file` and `keepShell` | The panel without internet; alerts of a closed panel | still works: the offline bar and the move bar | test/crm/swKeeps, deskSideParts, webPush; e2e offline, offline3 |
| weekSummary, also in assistant/suggestions | The ideas of the AI Assistant for the day | They read other fields of the same numbers | test/crm/assistant |
| openRequest `homeAfterSignIn` | Every sign-in and "Forgot your PIN" | The sign-in still opens Today, or the request of an alert | test/crm/openRequest; e2e of the sign-in |
| useAppMembers (read only) | Members, member page, Collect payment | still works: those screens read as today | e2e of Members |
| Alert texts in the database ("open AI Assistant and tap your credits at the top") | The bell | Not changed. They lead to the credits sheet, which leads to Help; the circle ends there | read |

## Root cause

- **1:** the page was planned for "opened each morning". Nobody listed the state "tab open across a deploy". Stage: user states. Type: GOOD-CASE-ONLY.
- **2, 8:** the words state a fact and were written for the good case. Stage: words. Type: WORD-STATES-A-FACT, a repeat.
- **3:** a page or tab was renamed, and the words that name it were not searched. Stage: impact map. Type: NAME-LEFT-BEHIND.
- **4, 5, 9:** the same figure is made in two places with two rules. Stage: "which older screens do this same job". Type: SAME-FACT-TWO-RULES, a repeat.
- **6:** each of the two screens was right alone; nobody walked from one to the other. Type: CONNECTED-JOURNEY-MISSED, a repeat.
- **7:** the rule was put into the list at the top and not into the second way to do the same thing. Type: SAME-JOB-TWO-WAYS, a repeat.
- **Fix for the stage:** a source test refuses the wrong page names, and a source test refuses a branch switch in a file that does not read `waiting`. The builder adds one row for each type to D:/Brain/Dev-Framework/gap-register.md, with this change id.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| A repeating check runs only while the tab is in view | R-522, 14 Nov 2026 | Item 1 uses the same timer |
| Nothing typed is lost by a reload that the person did not ask for | R-1189, 23 Dec 2026 | Item 1 never reloads by itself |
| Another branch opens only when all is sent | review of the offline desk, words WAIT_FIRST_WORDS | Item 7, the same words |
| A month's renewals are final 15 days after it ends | businessGrowth.ts | Item 5 |
| Members never read about credits | R-531 | Item 6 changes only the owner's line |
| No message says "check" for the WhatsApp step | word rule | Not touched |

## Not in it

- **Diet plan, workout plan, measurements and the Pay now box** (rest of row 92 D-07): who can see them is a rule for each member, not one count.
- **An assistant question that is counted although an old page cannot show the answer** (rest of row 150): giving it back needs a server step. The update line now shows at that moment.
- **The same line in HQ** (row 150, P4).
- **Our site answers a missing script file with a page and the status 200.** Item 10 only stops the browser from keeping that answer. A true "not found" answer needs a change of the server part and its own plan.
- "Message MettleUp on WhatsApp" with no number on Pay MettleUp (row 121): the owner must name the number.
- The help line about joiners who pay online (row 75): online payment is not touched on purpose.

## Gate

- Lane: Standard (words, one read-only check, counts in a report; no money is saved in another way, no member data changes, no sign-in, no alerts)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes for audit fixes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
- Critic review: 24 Dec 2026, 19:08, READY AFTER SMALL REPAIRS; each point is answered in review.md
- Preview: no: it changes the admin panel, not the Android app
- No new design: one line in the look of the bar for the new address, and words in places that exist
- Needs his own yes later: the panel deploy

## Added by the lane manager, 24 Dec 2026, 19:02 (item 10). Decided later the same day: only the one line in _headers; the wishes below about 404 are not in this change (design.md D9b)
A script that is gone is answered with a normal page, status 200, "Cache-Control: public, max-age=31536000, immutable" (read live 18:59: https://app.mettleup.fit/assets/index-doesnotexist99.js). Cause: wrangler.jsonc `not_found_handling: single-page-application` together with `run_worker_first: ["/*", "!/assets/*"]`, and the /assets/* rule in the headers file. Harm: a browser that asked while a name was gone keeps the wrong answer for a year; when that name comes back (we go back to the version before), its panel stays empty. Wanted: a missing file under /assets/ answers 404 and is never kept (`no-store`), a file that exists stays as it is, every page address (/, /members/..., /j/..., /r) stays as it is, and static files still cost no Worker request. The build must prove it in the cloud with the real `wrangler dev` or an equal check, before and after.
