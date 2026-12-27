# Design: desk-small-truths (R-1202)

Paths are under apps/dashboard/src/crm unless another folder is named. Lines are of commit 1adc3214b; find the function by name. All new words go through `t()` and get the Hinglish line named in D10, but not on Your growth and Gym timings (R8). Words that stay on an English page without `t()` today and are only corrected stay as they are (D3, D7).

## D0. What was checked in the code

| Item | List row | Place | True? |
| --- | --- | --- | --- |
| 1a | 150 C-53 web-pages-01 "Download and import fail after each update" | logic/gymExport.ts:118, logic/sheets.ts:73, :89 (the only three `import()` in the panel) | **Not as written.** `xlsx-BGhuli8m.js` and `index-BK-HUjiz.js` have the same name in the builds of 11 Nov, 21 Dec (two), 23 Dec and 24 Dec and on the live site; only the main script changes. They import nothing from the main script. They fail when the library changes or the line drops. Then the words are wrong: ImportMembers.tsx `readFile` blames the file |
| 1b | the same, "nobody says reload" | nowhere in the panel | True |
| 1c | 150 C-53 panel-assistant-01 | assistant/ui/useConversation.ts `ask`: no card gives "did not understand" | True, only when an answer type is new |
| 2 | 88 C-06 panel-screens-1-3-01 | ui/screens/GymTimings.tsx `TimingsEditor`, `preview` is made from `draft` | True |
| 3 | 103 C-22, both rows | shop/ShopScreen.tsx:162; shop/AutoRemindersSection.tsx:106; shop/OffersSection.tsx:132; branches/BranchesCard.tsx:182 | True, 4 places. All other mentions of "Settings → ..." in the panel and in deploy/panel/helpArticles.js were read and are right. In the app the Shop is a part of the Gym tab (apps/mobile/src/shop/gymTab.ts:22) |
| 4 | 91 C-05 logic-1-a-02, logic-2-a-03 | logic/weekSummary.ts:55 counts archived members; logic/ownerNumbers.ts `newMembers` and branches/logic.ts:204 do not. logic/businessGrowth.ts `countedTerms`, `activeOn`, `monthRow` | True |
| 5 | 91 C-05 A5-panel-logic-1-2-02 | logic/businessGrowth.ts `growthCsvRows` writes `row.lost` and `row.renewalRate`; the page uses `shownValue` | True |
| 6 | 121 C-03 assistant-01 | assistant/ui/CreditsSheet.tsx:209 to /feedback; ui/screens/Feedback.tsx:81-85 to /assistant; deploy/panel/helpPages.js:74 | True. The message itself does reach HQ |
| 7 | 132 C-76 | branches/AllBranches.tsx `open`; branches/BranchesCard.tsx `openMade`. BranchSwitch.tsx has the rule | True, in both places |
| 7b | 148 D-63 | branches/logic.ts `acrossBranches`, last sort; the page draws 60 rows | True |
| 7c | 105 C-56 A5-panel-small-1-03 (P4) | branches/logic.ts `searchAcross`, `max = 50` | True |
| 8 | 92 D-07, the part for the whole gym | BrandingScreen, GymTimings, Challenges, AutoRemindersSection | True |
| 9 | 233 C-42 logic-1-3-02 | logic/gymExport.ts:28 `when` and `exportFileBase` use UTC | True |

## D1. A tab that stands open across an update (item 1)

**New file logic/panelUpdate.ts.**
- `scriptOf(html: string): string | null`: the address of the first `<script ... type="module" ... src="/assets/<name>.js">`. The two attributes can stand in any order. Null when there is none. PURE.
- `ownScript(doc)`: `doc.querySelector('script[type="module"][src^="/assets/"]')?.getAttribute('src') ?? null`. On a dev server it is null.
- `CHECK_GAP_MS = 60 * 60_000`, `LOOK_MS = 15 * 60_000`.
- `checkForUpdate(force = false): Promise<'newer' | 'same' | 'unknown'>`. Steps: (1) own script null: 'unknown', no request. (2) Not forced and less than CHECK_GAP_MS since the last real answer (or since the page opened): give the last answer, no request. (3) `fetch('/', { cache: 'no-store' })`. Not ok, not `text/html`, no script found, or an error: 'unknown'; the last answer and its time stay. (4) Same address as our own: 'same'. Another address: ask it with `fetch(src, { method: 'HEAD', cache: 'no-store' })`. Only an ok answer with a JavaScript type is 'newer'; anything else is 'unknown' (R1). Save a real answer and its time, tell the listeners.
- Two calls at the same moment share one request.
- `useUpdateWaits(): boolean` with `useSyncExternalStore`: true when the last real answer is 'newer'.
- `startUpdateCheck(): () => void` = `startVisiblePoll(async () => { await checkForUpdate(); }, LOOK_MS)`. A look inside the hour costs nothing, so a page that just opened makes no request.
- `resetUpdateForTests()`.

Source of truth: the script name in the page that our site serves now. After a rollback the names differ too, so the line shows; that is right. A deploy that changes only the server or only colours gives the same name: no line. `public/sw.js` lets this request through to the network (it answers only page openings and files).

**New file ui/UpdateLine.tsx.**
- `UpdateLine()`: starts the check in an effect and stops it when it goes. Nothing while `useUpdateWaits()` is false. Else a `<div role="status" className="no-print" data-testid="update-line">` with the look of `bar` in move/MoveBanner.tsx: export `bar` there and use `{ ...bar, zIndex: 'auto' }`, so an open form covers the line (the move bar has 60, a form 50) (R2). It listens for `input` on the document, also while no line shows, and remembers the address (hash) where something was typed; a picked file, a search and a box in a pop-up form are not counted (R3). W1, and `<ReloadButton />`.
- `ReloadButton()`: kit `Button`, `variant="ghost"`, W2. On a tap: (1) when `formHasWork()` is true, or something was typed at this address, `window.confirm(t(W3))`; "Cancel" stops. (2) The button is grey and reads W4 while `checkForUpdate(true)` runs. (3) 'unknown': W5 under the button (`role="alert"`), no reload, the button works again and the next tap asks the server again. (4) 'newer' or 'same': `window.location.reload()`.
- **ui/unsavedWork.ts** (code review 1 and 6): `useUnsavedWork(on, runs)` counts the screens that hold work, also work done by taps only: Gym timings (changed, or a first draft never saved), Branding (changed), Import (reading, review, running). "Reload" then asks W3. While an import is saved, the button is grey. What was typed is forgotten after a sign-in and after the save of Gym timings and Branding.
- Each question to our site has 10 seconds; then the answer is 'unknown' and W5 shows (code review 2).
- `formHasWork()`: export it from ui/alertTaps.ts as `formIsOpen() || wordsWait()` (the PIN question is a form too, so `formIsOpen` sees it), and use it in `closesAForm`, which still lets the PIN question pass first. Boxes on the page itself (Settings, Gym timings, an import under review) are seen by the `input` listener.

**Where.** CrmApp.tsx `CrmApp`, right after `<MoveBanner />`. Not in demo/DemoApp.tsx. So it shows on the sign-in page and on every page. It has no cross: it goes with the reload.

**A part that does not load.** New in logic/panelUpdate.ts: `class PartNotLoadedError extends Error` and `loadPart<T>(load: () => Promise<T>)`, which turns every failure of `load` into it. Used in the three places: `loadPart(() => import('xlsx'))` and so on. The `import()` stays written inside the arrow, so the build still finds it.
- ui/GymDataActions.tsx `download`: `PartNotLoadedError` gives W6 and `<ReloadButton />` under it, and calls `void checkForUpdate(true)`. Other errors keep "Could not make the file. Try again."
- ui/screens/ImportMembers.tsx `readFile`: the same with W7. New state `partFailed`, set to false at the start of `readFile`; the button stands inside the same `ErrorBanner`. Other errors keep "We couldn't read that file. ...".
- A browser can remember that a part failed until the page is loaded again. So the button is there also when there is no update.

**The assistant.** useConversation.ts `ask`: when `cards.length === 0`, `void checkForUpdate(true)`. The words stay; the line at the top shows when there is an update.

**What an old tab does:** it has none of this. It works as today until it is loaded once.

## D2. Gym timings (item 2)

`TimingsEditor`, first card. `unsaved = changed || !saved.hours` (move `changed` above the return as it is).
| State | Words |
| --- | --- |
| Saved, nothing changed | "Right now members see: **{line}**", `line` from `openStatus(saved.hours, Date.now()).line` |
| Changed or never saved, times are right | W8 with `preview` |
| Changed, times are wrong | "Fix the times below to see what members will see." (as today) |
| Save failed | W8 stays, with the error at the top (as today) |
| Changed back to the saved times | The first row again |
| Desk (read only) | As today; it already reads the saved times |

## D3. Names of pages (item 3)

| File | Today | New |
| --- | --- | --- |
| shop/ShopScreen.tsx:162 | "Members order from the Shop tab in the MettleUp app after joining with gym code {code}." | "Members order in the MettleUp app (Gym tab, then Shop) after joining with gym code {code}." |
| shop/AutoRemindersSection.tsx:106 | "... (Settings → Staff & sign-in)." | "... (Settings → Sign-in & data)." |
| shop/OffersSection.tsx:132 | the same | the same |
| branches/BranchesCard.tsx:182 | "To add its front-desk staff, pick the new branch at the top of the screen, then go to Settings → Staff & sign-in." | "To add its front-desk staff, pick the new branch at the top of the screen, then go to Settings → Sign-in & data and tap “Staff & sign-in codes”." |

## D4. Active and new members (item 4)

- logic/weekSummary.ts: `newMembers: newMembers(s.members, { from, to }).length` with `newMembers` from ./ownerNumbers. This also repairs the assistant's week answer, which reads `weekNumbers`. ownerNumbers imports nothing from weekSummary, so there is no circle.
- Your growth keeps its rule. A past month must not change because somebody is archived today. Only the words change, in logic/businessGrowth.ts `metricHint`: W9 for 'active', W10 for 'joined'.
- Not changed: `inTile`, `branchSummary`, `activeOn`, `countedTerms`, `monthRow`.

## D5. Growth Excel (item 5)

Lane manager, 24 Dec 2026: nothing is taken away. Every column and every number stays, in the same place. One more column at the end, "Final": "Yes" when `row.settled` (the page's own rule: 15 days after the month ended), else "Not yet". So a sheet that somebody built on this file still works.

## D6. No credits and Help (item 6)

- deploy/panel/helpPages.js:74, owner line, new: "Your gym has no AI credits left, so this answer is from the help pages. To get more, write to us here how many credits you want." Staff and member lines stay.
- logic/feedback.ts `FEEDBACK_WORDS`: `getCredits` stays 'Open AI Assistant'; new `askCredits: 'Ask for credits'`; new `creditsStart: 'Please add AI credits to our gym. How many we want: '`; new `creditsAsked: 'We have your message about AI credits.'`. New pure `asksForCredits(text)`: `/\bai[\s-]*credit|\bcredits\b|\d\s*credit\b|क्रेडिट/i` after "credit card", "on credit", "PT credits", "क्रेडिट कार्ड" and "क्रेडिट पर" are taken out (R4, code review 4).
- ui/screens/Feedback.tsx: keep `asksForCredits(text)` of the sent message in `note`. In the owner's `no_credits` box: the message asked for credits: the line `creditsAsked`, and no "Ask for credits"; the server's sentence "To get more, write to us here ..." is left out then (code review 5). Else the first button is "Ask for credits". "Open AI Assistant" stays under it in both cases (lane manager: nothing is taken away). The tap on "Ask for credits": `setNote(null)`, `setText(t(FEEDBACK_WORDS.creditsStart))`, and the message box gets the focus (the kit's TextField has no ref: put a `<div ref={box}>` around it and call `box.current?.querySelector('textarea')?.focus()`). Nothing is sent by the tap; he adds the number and taps "Send".
- States: staff see no button (as today). The daily limit reached or the AI paused: no button (as today). Offline: Help is not open.
- **Old tab, new server:** it shows the new line with the old button "Open AI Assistant". It still opens the assistant.
- **New tab, old server** (between the two parts of a deploy): the panel and the server go out in one deploy, so only for seconds.

## D7. All branches (item 7)

- AllBranches.tsx: `const { offline, waiting } = useOffline(); const blocked = offline || waiting > 0;`, the rule of BranchSwitch. In `open`, after the line for the current branch: `if (blocked) return;`. Every "Open" that leads to another branch is grey while `blocked`; a member of the branch that is open now still opens. Under the page header, while `!offline && waiting > 0`: `<p role="status">` with `WAIT_FIRST_WORDS`. Offline there is no such line (R6): the page itself says that it needs the internet. When all is sent the buttons work again by themselves.
- BranchesCard.tsx, "Open {name}" of a new branch: the same `blocked` on the button. The line stands under it only when `!offline && waiting > 0`; offline the button says "Needs internet" as today (R6).
- `waiting` does not count what the server refused, so a refused payment never locks the branches. That is the rule of the list at the top.
- branches/logic.ts `acrossBranches`: for 'expired', sort by `view.current.endsOn`, newest first, then by name. 'ending' and 'owing' stay.
- `searchAcross` stays. AllBranches.tsx: `SEARCH_MAX = 50`; ask `searchAcross` for `SEARCH_MAX + 1`, draw the first 50, and show W11 only when there are 51 (R9).

The list at the top does not say the same sentence again on this page (code review 7).

## D8. How many have joined in the app (item 8)

The words are the pure `appReachWords(count, get)` in logic/appReachWords.ts, so the test loads no screen. New ui/AppReachLine.tsx, `AppReachLine({ get = false }: { get?: boolean })`. It reads `useAppMembers()` (exists; one read, then one each minute while the page is in view).
| `members` | Words |
| --- | --- |
| null: loading, no answer, gym not online, demo with no shop | Nothing. Never "Nobody" by mistake |
| 0 | W12 |
| 1 | W13 |
| 2 to 999 | W14 |
| 1,000 (the most one read gives) | W14 with "1,000 or more" |
With `get`, the second sentence is W15 in place of "They can see this."

Places: brand/BrandingScreen.tsx `BrandingForm`, right after its `ErrorBanner` line; GymTimings.tsx, both places that show `MEMBERS_SEE_TIMINGS`, under it; Challenges.tsx `ChallengesScreen`: once, above the first `ChallengeCard` and only when there is one, never inside `ChallengeCard` (R7); AutoRemindersSection.tsx, under the paragraph that ends "Members can turn them off in the app.", with `get`. Look: `margin: 4px 0 0`, 13 px, `color.inkSecondary`. No button: a button would leave a form that is not saved. The words name the page.

## D9. Times in the data file (item 9)

logic/gymExport.ts: `when(ms)` = `new Date(ms + IST_OFFSET_MS).toISOString()` cut as today; `exportFileBase` takes the day from `dateISOFromEpoch(now.getTime())`. Both exist in ./dates. The full copy (JSON) stays in raw numbers. Sheet About, row 'Money': "In rupees. Dates are year-month-day. Times are India time."

## D9b. A script that is gone (item 10)

Seen live on 24 Dec 2026: our site answers a missing file under /assets/ with the normal page, status 200, and the rule "keep it for a year". A browser that asked while a name was gone keeps the wrong answer. When that name comes back, its panel stays empty.

Only one line changes, in apps/dashboard/public/_headers for `/assets/*`: `Cache-Control: no-cache` in place of the year-long rule, with a comment that says why. The browser still keeps the file, and asks each time if it is the same (a short "not changed" answer). No change of wrangler.jsonc or worker.js. The font files follow the same rule now. The test that holds the old rule (test/legal/selfHostFonts.test.ts) holds the new one.

Not repaired by this: the missing file still gets the page and the status 200. The panel names that case itself (`loadPart`, and the HEAD question of D1).

The service worker (public/sw.js) never keeps an answer of the type text/html for a file (code review 3). While the script of a new page is not there yet, it also leaves the older files in place.

## D10. Words

| No | English | Hinglish |
| --- | --- | --- |
| W1 | MettleUp was updated. Save what you are doing, then reload this page. | MettleUp ka naya version aa gaya hai. Pehle apna kaam save karo, phir yeh page reload karo. |
| W2 | Reload | Reload karo |
| W3 | Something on this page is not saved. Reload now? It will be lost. | Is page par kuch save nahi hua hai. Abhi reload karein? Woh chala jayega. |
| W4 | Loading… (exists) | (exists) |
| W5 | The page could not be reloaded. Check the internet and try again. | Page reload nahi ho paya. Internet check karke phir try karo. |
| W6 | The file was not made, because a part of this page did not load. Check the internet, reload this page, then try again. | File nahi bani, kyunki is page ka ek hissa load nahi hua. Internet check karo, page reload karo, phir try karo. |
| W7 | This is not about your file. A part of this page did not load. Check the internet, reload this page, then pick the file again. | Aapki file ki wajah se nahi hua. Is page ka ek hissa load nahi hua. Internet check karo, page reload karo, phir file dobara chuno. |
| W8 | Not saved yet. After you save, members see: {line} | English only (R8) |
| W9 | Members with a running plan on the last day of the month (this month: today). Plans shorter than 7 days are not counted. Members you archived later are counted, and so are pass members with a running plan. So the number on Today can be different. | English only (R8) |
| W10 | Members who joined in the month, including those you archived later. | English only (R8) |
| W11 | Showing the first 50. Type more of the name or number. | Pehle 50 dikh rahe hain. Naam ya number thoda aur likho. |
| W12 | Nobody has joined your gym in the MettleUp app yet, so nobody sees this now. Open “Invite members” (on a phone, under More). | Abhi tak koi MettleUp app mein aapke gym se nahi juda, isliye yeh kisi ko nahi dikhta. “Invite members” kholo (phone par More mein). |
| W13 | 1 member has joined your gym in the MettleUp app. They can see this. | 1 member MettleUp app mein aapke gym se juda hai. Unhe yeh dikh sakta hai. |
| W14 | {n} members have joined your gym in the MettleUp app. They can see this. | {n} members MettleUp app mein aapke gym se jude hain. Unhe yeh dikh sakta hai. |
| W15 | (second sentence) They get these if reminders are on in their app. | Agar unki app mein reminders on hain, toh unhe yeh milte hain. |

- W9: the 7 comes from `MIN_TERM_DAYS`. Your growth and Gym timings are English pages today and stay so: W8, W9 and W10 stand without `t()` and have no Hinglish line (R8). In W8 the line stands in `<strong>`.
- W13 and W14 with W15 are two keys each: first sentence and second sentence, joined with a space. So the keys are: the two first sentences, "They can see this.", W15.
- D6 on the Help page: "Ask for credits" = "Credits maango"; "Please add AI credits to our gym. How many we want: " = "Hamare gym mein AI credits jod do. Kitne chahiye: "; "We have your message about AI credits." = "AI credits ke baare mein aapka message mil gaya hai."
- The help answer from the server stays in English, as today.
- The words go through the member-words skill before the build ends. A change there is written here first.

**Admin news** (logic/whatsNew.ts, ADMIN_NEWS_PENDING, id 'pending-desk-small-truths'):
1. "When MettleUp is updated while you have it open, a line at the top now says so, with a Reload button."
2. "Gym timings: before you save, the page now says “Not saved yet”, so you know what members really see."
3. "“Download all your gym’s data”: the times in the Excel file are now India time. Before, they were 5 and a half hours behind."

**Help** (deploy/panel/helpArticles.js): two short articles of their own, hidden until the deploy that ships this, so the articles that are live today do not change. 'admin-app-was-updated': "When we update MettleUp while the admin app is open, a line at the top says so. Save your work, then tap the button in that line." 'gym-timings-not-saved-yet': "Until you save changed gym timings, members still see the old times."

## D11. Read once more as a critic

| Item | What could break | Answer |
| --- | --- | --- |
| 1 | A Wi-Fi sign-in page or an error page answers for "/" and the line shows by mistake | No script from /assets in it: 'unknown', no line |
| 1 | The line shows again right after a reload | The page is always checked again with the server (`Cache-Control: no-cache`), so the new page has the new name. If a server place still gives the old page, the names are equal or the line shows once more; a second tap repairs it. It never loops by itself |
| 1 | The reload loses money that waits to be sent | It is kept in the browser's store and is sent after the load, as after any reload. In the tests |
| 1 | The print pages show the bar | `no-print`; the print rule hides all but the sheet |
| 1 | More requests on the free plan | At most one an hour for each tab in view; tested by counting |
| 1 | The second page of the build (receipt.html) changes the script's name to another pattern | `scriptOf` looks at the kind of script, not at "index-"; a test uses both patterns |
| 2 | Who reads the old words | e2e/timings.spec.mjs lines 30 and 39; in the tasks |
| 4 | The number in the summary drops and nobody knows why | Owner summary, "You will notice" |
| 5 | Somebody adds up the column "Members lost" | An empty cell counts as 0; the column "Still within 15 days" says why |
| 6 | The owner types new words while the reply is open, and the tap wipes them | The reply and its button go at the first key (as today), so the tap can only meet an empty box |
| 7 | A payment that can never be sent locks all branches | Refused items are not in `waiting` |
| 7 | An item that waits for the clock ("clockAhead") stays in `waiting` | The list at the top is locked in that state too, and the bar at the top says what to do. One rule for both |
| 8 | A second read each minute | Only while one of four rarely opened pages is in view |
| 8 | "Nobody has joined" while the list failed to load | null shows nothing; a negative test |
| 9 | Our own import reads this file | It reads the sheet Members, which has days and no clock times; aiImport test runs again |
