# Design

Code read at d97beaea7 (`D:/Apps/ForgeAI/wt-admin-joina`), 23 Dec 2026, and compared with origin/main e49857354 the same night: the panel, both Workers and the database files are the same, so every line number holds. Migration 0175 and its "joined" alert are live since 23 Dec, 23:20 IST. "Proven" = read in the code. "Suspected" = the code allows it, nobody saw it. "Browser rule" = how Chrome works as I know it; not in our code and not tested by me. "Chrome source" = read in Chromium's own code on 23 Dec 2026. Nothing was run. Panel paths are under `apps/dashboard/src/crm/`. The builder makes no decision.

## 1. Causes

| # | Suspected cause (brief) | Result | Evidence |
|---|---|---|---|
| 1a | `navigate()` fails, it is only logged, and the open page stays | **Proven as a path.** Suspected as what happened on his phone | `apps/dashboard/public/sw.js` 201-222: the `catch` logs, then `return`. The page that stays is mostly Today, the start page |
| 1b | Browser rule: `navigate()` refuses a page that this worker does not control | Possible, but rare | `sw.js` 27-34: the worker claims all pages when it starts. Only a page after a hard reload is free |
| 1c | The first window wins, also a browser tab | **Proven, and wider.** Any window of our address counts, also a member page `/j/CODE` or `/m/CODE` | `sw.js` 209: only the address of the site is compared |
| 1d | An old worker lives on the phone for days | **Proven for before 22 Dec, 20:55.** Until then every request alert opened "/" (Today) | commit 7f9251b12 changed `pushNotice`. Browser rule: a new worker comes when the panel is opened |
| 1e | An old page with a new worker (not in the brief) | **Proven.** The panel never reloads itself. A page from before 22 Dec does not know `/request/<id>` and draws Today | the old `CrmApp.tsx` 516: `default: return <TodayScreen />`; the only `location.reload` is in `auth/AuthProvider.tsx` 119 |
| 1f | A summary opens "/" | **Proven, and right.** Two or more updates open Today. Until 23 Dec, 23:20 (0175) a join came in that summary, so this may be what he saw. It stays, and the owner summary says so | `0076_panel_web_push.sql` `hq_panel_digest_claim`: route `/`, tag `mettleup-digest` |
| 1g | A slow phone (not in the brief) | **Proven.** After 3 s without fresh records the row shows, no form opens, and the ask is over | `ui/RequestLander.tsx` 28 (`FRESH_MS = 3_000`), landing effect, `sureRef` |
| 2 | Two ways, two times | **Proven, and there is a bigger cause.** The open panel rings for EVERY new alert in 60 s. The phone gets news that is not urgent only at the summary (11:00). So up to 24 hours apart | `ui/NeedsYou.tsx` `ringAlerts(fresh)`; `logic/gymAlerts.ts` 124 `freshAlerts`: no look at `urgent` |
| 2b | One computer can show the same alert two times | **Suspected.** The page makes `new Notification`, the worker makes `showNotification`, with one tag. Browser rule: Chrome keeps the two kinds apart, so the tag does not join them | `ui/NeedsYou.tsx` `notify` |
| 3 | Two alerts for one new person | **Proven.** 0175 waits 40 s; the person needs minutes. `online_join` is not in the rule | `0175` 740-752 `_alert_joined_wanted` |
| 3b | The open panel would ring at once although the push waits (not in the brief) | **Proven.** `owner_alert_list` gives the row from its first second | `0098` 428-480: no rule on `member_joined` |
| 3c | A person who installs again before the alert went gives NO alert | **Proven** (known limit of D8). With a longer wait it would happen more often | `0151` 225 deletes the new row; the old entry has left, so `_alert_joined_wanted` is false |
| 4 | A dead sign-in loses the request | **Refuted for a sign-in with a PIN**, while the page lives | Sign-in does not reload the page (`adopt` only sets state). With no sign-in Today is not drawn, so the address stays. With a sign-in that dies later the ask stays in memory (`ui/openRequest.ts`), and Today asks again when it is drawn |
| 4a | A sign-in with the address of an alert open loses the request | **Proven by the cloud run 51419730508** (the row above was half wrong) | `SignInForms.tsx` 72 and four places in `ForgotPin.tsx` set the address to "/" before Today is drawn. Repaired: `homeAfterSignIn()` in `src/crm/ui/openRequest.ts` keeps the address of a request |
| 4b | After a sign-in with a one-time code only the row shows (critic B5) | **Proven.** The question "Set your own PIN" or "Choose a new PIN?" is a sheet, so it counts as an open form, and a tap in it counts as a tap of the desk | `CrmApp.tsx` 162 `PinPrompt`; `ui/openRequest.ts` 66 `formIsOpen`; `ui/RequestLander.tsx` 95 `mark`, 171-172 `waited` |

**Count for the owner summary, ways that end on Today or without the form:** 1a, 1c, 1e, 4b are closed by slice 1; 1g by slice 1b; 1d and 1f stay.

What tells the server "skipped"? **Nothing.** `onLater` in `apps/mobile/src/shop/VerifyMembership.tsx` only moves on inside the app. The branch `lab/join-start` sends nothing new either. But the server knows two useful things today: the proven number (`member_pending_phones`), and that the person opened the "Become a member" form (`join_tickets`, one row per tap, 15 minutes valid, 0147 lines 73 and 249).

## 2. The two journeys today and after

Taps are counted from the alert to the save, on a clean request, without typing.

### Journey A: "Become a member"
| Step | Today | After slices 1 and 2 |
|---|---|---|
| Member joins the gym in the app | Desk: alert "joined" after 40-110 s | Nothing yet |
| Member sends the form | Alert: phone 0-70 s, open panel 0-60 s. Row on an open Today page in 15 s | The same. It is the only alert, and the only row in the bell |
| Desk taps the alert | Opens the person's form. A slow phone: only the row. An old page: only Today | Opens the person's form in every case that we can reach (a slow phone: from slice 1b) |
| Form, pay at the desk | Starts at the number: 4 x Next, 1 x save | Starts at the payment: 1 x Next, 1 x save |
| Form, paid online | Starts at the number: 3 x Next, 1 x approve | Starts at the plan, which shows the plan, the price, "Received now" and "Still due" or "Paid in full": 1 x Next, 1 x approve |
| Saved | "Saved" screen: "Send receipt on WhatsApp", "Open Asha's page", "Open receipt", "Add another member" | The same, plus "Next request: Asha (3 asked today)" when somebody asked today (1b) |
| Next person | Back to Today, scroll to the card, tap "Make member" | 1 tap (1b) |
| Member | Android: note "Welcome! You are a member now..." in 0-70 s. iPhone: at the next opening of the app | No change |

### Journey B: "Ask the desk to add me"
| Step | Today | After slices 1 and 2 |
|---|---|---|
| Member joins, number not on the list, taps "Ask the desk to add me" | Two alerts: "joined", then "asked your gym to add them" | One alert, for the request |
| Desk taps the alert | Clean request: the form "Add member". Not clean (old record, or same name): the row with a ring | The same, also on a slow phone or an old page |
| Form | Starts at the number (known and verified) | Starts at the plan. Starts at the name when the app sent no name. The first step says who asked |
| "Update number on this record" (owner only) | The row disappears, no word | "Asha can now use the app as your member. We changed the number on the record." (1b) |
| "Close as not a member" | The row disappears, no word | "You closed Asha's request. They see it in their MettleUp app." (1b) |
| Saved, next person | As journey A | As journey A |
| Member | Android note in 0-70 s; the app reads at opening or at "Refresh" | No change |

### By state (both journeys, both roles, phone and computer the same unless it is said)
| State | What happens |
|---|---|
| One waits | The form opens |
| Several wait | The tapped one opens. After the save, the button offers the newest request of this day (1b). Older ones stay on Today |
| Already on the list | No request. One alert "Their phone number is on your member list." in 40-110 s. A tap opens the person in "Members using the app" |
| Same name, other number | The row with a ring and both choices. No form by itself (F478 rule). The front desk sees "Open record", the owner sees "Update number on this record" |
| Old record (plan ended more than 12 months ago) | The row with "Open record" (as now) |
| No name | The alert says "A member". The form starts at the name |
| Paid online | The plan step, plan and payment locked, with "Received now" and "Still due" |
| Paid in the test mode of a payment company | The same start. "Received now" shows ₹0 and "Still due" the full price. This is why the form may not start later: `approveQuestion` (`logic/joinPay.ts` 59-65) asks nothing for such a payment |
| The person says they paid by UPI | The same start, with "They say they paid {amount} by UPI. Check that it shows...". Approve still asks "Can you see {amount}...?" first |
| Online payment still open | The row with the ring, no form (R-542) |
| Free trial that runs | The row with the ring, no form |
| Free trial that ended | The form starts at the plan (no plan was picked) |
| The plan they picked is not sold any more | The form starts at the plan |
| The gym sells no plans | The form starts at "Check and save" |
| Request taken back or finished | The card "Ravi's request is already finished."; with no name, "This request is already finished." |
| Two desks at the same time | Both get the alert. The first save wins; the other form says that it was handled (as now, `onlyIfOpen`). The "Next request" button reads fresh records at the tap, so it never opens a finished one |
| No internet | The card "You have no internet..." with "Try again" (as now). Saving waits for internet |
| Panel closed | The alert opens the panel at the request |
| Panel open on another page | It moves to the request. With a form open on that page it asks first (D3) |
| Panel open on Today with a form open, alert of another request | The form stays. The row shows when it closes (as now) |
| Panel open on Today with a form open, alert with a page of its own (shop order, complaint, a person who joined) | It asks first (D3) |
| Signed out, or the sign-in died | The sign-in page, then the request (cause 4) |
| Signed in with a one-time code | The PIN question first; when it closes, the request's form opens (D3b) |
| Old page in the browser | The page loads new, then the request opens (D1) |
| Old service worker | It acts as before, until the panel is opened one time. Known limit |

## 3. "Not refined": the list

Order = how often a normal gym meets it. This order is my judgement: no gym's numbers were counted.

| Rank | Where the desk thinks, searches, scrolls or waits | Evidence | Repair | Slice |
|---|---|---|---|---|
| 1 | The filled-in form starts at step 1 of 5. Every request | `ui/forms/MemberFormSheet.tsx` 238: `useState<StepKey>('number')` | D4: it starts at the first step that needs the desk | 1 |
| 2 | Two alerts for one new person. Every new person who then asks | cause 3 | D8 to D12 | 2 |
| 3 | After a save, the next waiting person: go back, scroll, find. Every busy hour | `ui/JoinedNote.tsx` `SavedScreen`: no such button | D5: "Next request" | 1b |
| 4 | A phone on slow internet: the row, but no form | cause 1g | D6: 8 seconds for a request to join | 1b |
| 5 | Phone and computer tell the same news hours apart | cause 2 | D13: his choice | 3 |
| 6 | The tap opens only Today | causes 1a, 1c, 1e | D1, D2 | 1 |
| 7 | "Update number" and "Close" give no result | `ui/DeskAskCard.tsx` `run`: only closes the pop-up | D7: one line | 1b |
| 8 | The alert "joined, not on your list" does not say what to do | `0175` `_alert_joined_line` | D11: "Tap to add them." | 2 |
| 9 | A computer can show one alert two times | cause 2b | D2b: one way to show it, on a computer | 1b |
| 10 | A tap on an alert takes away a half-typed form | `ui/openRequest.ts` 53 `openPanelRoute`: goes at once | D3: it asks first | 1 |

**Pictures first (his yes, not in the tasks)**
- The person's photo on "Check and save". After D4 the desk passes the name step, where the photo stands. The photo is saved as now, but the desk sees it only behind "Change". Plan it together with F584.
- The row of a person with the same name: two buttons and a warning in one place (noted by the picture review of 23 Dec, point 6).

**Later (rare)**
- Old record: "Open record" opens the member page, and the desk must find "Sell a plan".
- Two people with the same first name: the join alert opens the list and marks nobody.
- The phone closes the panel while the desk signs in with a WhatsApp code: the request is lost, Today opens. Alerts do not go to a dead sign-in (0076), so only an old alert can do this.
- The app tells the server "skipped", so that the alert comes at once (Mobile chat, needs an app version).
- The seven pictures-review points that wait in `join-screens-later.md`.

## 4. Decisions, slice 1

### D1. The tap always arrives (`public/sw.js`)
`url` = `new URL('/#' + route, self.location.origin).href`, as now. The click goes through one function `openPanel(route)`:
1. **Pick the window.** `clients.matchAll({ type: 'window', includeUncontrolled: true })`. `panelWindow(list)` keeps windows with our origin and a panel path: `/` or `/index.html`, and no `demo=1` in the query. It takes the one with `focused`, else the one with `visibilityState === 'visible'`, else the first. None: `clients.openWindow(url)`. End.
2. **Ask the page, WITHOUT focus.** `postMessage({ type: 'mettleup-open', v: 1, route, at: Date.now() }, [port])`. Wait for `{ ok: true }` on the port, at most `ASK_MS = 700`. Then close the port.
3. **It answered:** `focus()`. End.
4. **No answer, but the page holds the lock `mettleup-alert-taps-v1`** (`navigator.locks`, held by `alertTaps.ts` while the page lives; the worker finds it by the id of the window): the page is of this version and only busy: a browser question is open on it, it sleeps, or the computer is slow. `focus()` it. The message waits in the page, and it takes it within 60 seconds. It is never loaded new, so nothing typed is lost (code review B1, 24 Dec 2026). End.
   **No answer and no lock** (an old page, or a browser without locks): `navigate(new URL('/?open=' + Date.now() + '#' + route, self.location.origin).href)`. The new query makes a full load, so the newest page comes. It gives a window: `focus()` that window. End. It gives nothing for `LOAD_MS = 1000` and does not fail: `focus()` the window of step 1; the load ends in front of the desk. End.
5. **`navigate` throws or gives null:** log, then `clients.openWindow(url)`. The right to open a window is still unused here. End.
6. **`openWindow` throws:** log, then `focus()` the window of step 1. The message of step 2 is still in that page's queue, so a page of this version takes the route when it wakes.

Any `focus()` in step 3 or 4 that throws: log, then `openWindow(url)`; that throws too: log. The click ends in every case (`e.waitUntil`).

**Why no focus before step 3.** Chrome source: a tap on an alert gives the worker ONE right for 10 seconds (`wait_until_observer.cc`: `kWindowInteractionTimeout = 10`). `focus()` and `openWindow()` both need it and both use it up (`service_worker_window_client.cc` `focus`, `service_worker_clients.cc` `openWindow`: "Not allowed to open a window."). `navigate()` needs no right. The first version of this plan had the focus first, so a new window after a failed move was refused, and the desk stayed on Today.
**Why the limit in step 4.** On slow internet a load can take longer than 10 seconds. Then the right is gone, no focus works, and the tap seems to do nothing. The two waits together are 1.7 seconds.
**Why `includeUncontrolled` stays.** A page after a hard reload can still answer the message. If it is also old, `navigate` refuses it, and step 5 opens a new window.
**Why a message first.** No reload, and nothing typed is lost.
**Why `v`.** A later change that adds a new kind of address raises the number. A page answers only when `v` is not above the number it knows, so an old page loads new by itself.
**Why `at`.** A page that slept for an hour must not jump to an old alert. It takes no message older than 60 seconds.

### D2. The page's side (`ui/alertTaps.ts`, new)
- `listenForAlertTaps()`, called once in `src/main.tsx` before React draws, not for the demo address. It listens to `navigator.serviceWorker` `message` and calls `startMessages()`.
- For `type === 'mettleup-open'` with `v <= 1`, a route that `safeAlertRoute(route)` accepts (the two patterns of `sw.js`), and `Date.now() - at <= TAP_MS` (60,000): answer `{ ok: true }` on the port at once, also when the page is hidden, then `openFromAlert(route)`. Anything else: no answer and no move.
- When the address has `?open=`, `history.replaceState` takes the query away and keeps the part after `#`.

It works on the sign-in page too: `/request/<id>` becomes the ask in memory, and Today opens it after the sign-in.

### D2b. One pop-up on a computer (`ui/NeedsYou.tsx` `notify`, slice 1b)
Only on a computer: `platformOf(navigator.userAgent, navigator.maxTouchPoints, Math.min(screen.width, screen.height)) === 'computer'` (`install.ts` 95, the same call as in `useInstall`). There, with an active service worker: `registration.showNotification(title, { body, tag, icon, badge, data: { route } })`, with the icon and badge of `sw.js`. Without one, or when it throws: `new Notification`, as now. So the page and the push use one kind of notice with one tag, and the second one replaces the first with no new sound. The tap on it goes through D1.
On a phone and a tablet nothing changes: `new Notification`, as now. Browser rule: Chrome on Android refuses that call, so only the push shows. A change there would add a second pop-up (critic B2).
The sound of the open page stays as it is.

### D3. A form is open (`ui/alertTaps.ts` `openFromAlert(route)`)
1. A question is needed when `formIsOpen()` is true or words stand in a text box that the desk typed in on the page itself, for example a reply in "Questions" (code review B4, 24 Dec 2026), `pinPromptIsOpen()` (D3b) is false, the alert's page is not the page that is open already, and NOT (the page is Today, `pathFromHash(window.location.hash) === '/'`, and the route is `/` or `/request/<id>`). On Today these two routes leave the form where it is. Every other route, for example `/shop` or `/members/app/find/Vikram`, leaves Today and closes the form.
2. No question needed: `openPanelRoute(route)` at once, also when the page is still hidden.
3. Question needed and the page is visible: `window.confirm` with the words of section 6. "Cancel": nothing moves, and the bell keeps the alert. "OK": `openPanelRoute(route)`.
4. Question needed and the page is hidden: keep the route (a newer one replaces it) and do step 1 again at `visibilitychange` when the page is visible. After 60 seconds the kept route is dropped. Browser rule: a question on a hidden page is answered "Cancel" by the browser itself.

The pop-up of the open page (`ui/NeedsYou.tsx` 148 `notify`, `onclick`) calls `openFromAlert(route)` in place of `openPanelRoute(route)`, so a tap on it asks too. The bell's own buttons stay as they are.
The panel already uses `window.confirm` in "Approve", so this is no new look.
**Said openly (critic C2):** `formIsOpen()` sees every sheet, also one where nothing can be typed, for example a receipt question. The question then says "form" although there is none. The cost is one more tap, and nothing is lost. The bell's list is no sheet, so it never causes the question.

### D3b. The PIN question is not the desk's own work (`auth/PinForms.tsx`, `ui/openRequest.ts`, `ui/RequestLander.tsx`)
- `PinPrompt` (`auth/PinForms.tsx` 164) puts its `SetPinSheet` (183) in `<div data-pin-prompt style={{ display: 'contents' }}>`. The same sheet opened from "Staff & sign-in" gets no mark.
- `ui/openRequest.ts`: new `pinPromptIsOpen()` = `document.querySelector('[data-pin-prompt] [aria-modal="true"]') !== null`.
- `ui/RequestLander.tsx` 171-172: while `formIsOpen()`, `waited` becomes true only when `pinPromptIsOpen()` is false. The landing waits for the sheet to close, as now.
- `ui/RequestLander.tsx` 95: `mark` does nothing when the event's target is inside `[data-pin-prompt]`.

So the request's form opens after "Not now", "Keep my old PIN" or "Save my PIN".

### D4. The form's first step (`ui/forms/MemberSteps.tsx`, new pure `firstStep`)
```
firstStep({ request, verified, numberOk, nameOk, onList, locked, sells, planPicked }): StepKey
```
| First match | Step |
|---|---|
| not a request, or the number is not verified, or the number is not valid, or somebody on the list has it | `number` |
| no real name (empty, not valid, or "App member", the word that 0167 writes for no name) | `name` |
| paid online (`locked`) | `plan` |
| the gym sells no plans | `check` |
| no plan picked, or the picked plan is not sold | `plan` |
| else | `payment` |

- `request` = `oneForm.mode` is `request` or `enquiry`, and `oneForm.phoneChecked` is true. An enquiry typed by the desk has no verified number, so it starts at the number as now.
- `onList` = `numberOnList(...)` gives anything but `none`. So the question "Is it the same person?" is never passed.
- **Why a paid request starts at the plan (critic A1, a serious find).** The plan, the amount, "Received now" and "Still due" stand only on the plan step (`MemberFormSheet.tsx` 870-873, `locked.summary` = `PaidSummary`). "Check and save" says only "Plan and payment as they paid online" (706-707), and on a phone the bill does not show there (`!compact && bill`). A payment in test mode gives no question before Approve (`logic/joinPay.ts` 59-65). With a start at "Check and save" the desk would approve money it never saw.
- `reached` starts at the index of that step, so the steps before it show as done, with their text and "Change".
- The left button of the footer says "Cancel" on the step that opened first, as it does on the number step now (`MemberFormSheet.tsx` 784-792: `prev && step !== firstShown`). "Back" there would lead to the name, and the desk expects to leave the form. A request's form keeps "Decline".
- `saveMemberJourney` and `save()` do not change: the save still reads every box and opens the step with a fault.
- Photo from the join page: it is loaded and saved as now, because the load does not depend on the step (`MemberFormSheet.tsx` 177-193; task 3.2 proves it in the browser).

**The line of who asked (critic C1).** Today `oneForm.intro` is drawn only on the number step (`MemberFormSheet.tsx` 816-818), so after this change nobody would read "They have not paid yet." It moves out of the number block and stands above the heading of the first step that opened, on that step only, and not while the question "Is it the same person?" shows. The "Ask the desk" form has no such line today, and its title is only "Add member": opened at the plan on a phone, it would not say who it is for. So it gets one (words in section 6): `ui/screens/Enquiries.tsx` 1223 gives `intro` when `deskAskOf(enquiry)` is not null. A request form also keeps the name in its title ("Riya’s membership request").

### D5. The next person (slice 1b; `logic/nextRequest.ts`, new pure; `ui/NextRequestButton.tsx`, new)
`nextRequest(enquiries, today): { kind: 'online-join' | 'desk-ask'; id: string; first: string; waiting: number } | null`. The people are those of `joinsToReviewIds` and `openDeskAskIds` (the same rule as "Needs you") whose `selfJoin.at` or `deskAsk.at` is on this day: `dateISOFromEpoch(at) === today` (`logic/dates.ts` 74). The NEWEST is first; two equal: the smaller id. `waiting` = how many of this day wait, with this one.
Why the newest, and only this day (critic B3): a request stays open until the person comes in and pays, so the oldest one is often a person who never came. The rows on Today stand newest first too (`logic/selfJoin.ts` 125).
The button is a ghost button directly under "Send receipt on WhatsApp" on the "Saved" screen, and under the note of a member who was saved with no plan. The tap: `navigate('/')`, then `askRow(kind, id)`. `askRow` reads fresh records first (R-1124), so a person whom another desk finished shows "This request is already finished."
Nobody asked today: no button, also when older requests wait. Owner and front desk see the same.

### D6. A slow phone (slice 1b; `ui/RequestLander.tsx`)
Two waits: `FRESH_MS` stays 3,000 for check-in numbers and for pause and renew requests; new `JOIN_MS = 8_000` for a request to join and a desk request.
- New state `early: AskedRequest | null`. The timer at `FRESH_MS` does `setEarly(asked)`. The timer that sets `settled` with `sure: false` runs at `JOIN_MS`.
- `mayLand` = `offline`, or `settled` is this ask, or (`early === asked` and `inLists.current`). `inLists` (line 83) is already true only for the four names of a check-in number and a plan request.

So a check-in number for a person at the door shows after 3 s, as now (critic B1). "Opening the request…" already shows after 0.6 s. After 8 s without fresh records: the row with the ring, no form (as now after 3 s). After 10 s: "We could not load your requests..." (as now). Why not open the form on old records: another desk may have finished the person (code review A2 of 22 Dec). With no internet nothing waits.
A touch in the wait still stops the form from opening, as now: the desk is then doing something else.

### D7. The result line (slice 1b; `ui/DeskAskCard.tsx`)
After "Change number" and after "Close request" the existing notice line shows the words of section 6. When no row is left, the card stays with only its title and this line. It goes away at the next tap in the card, or when the desk leaves Today. The effect that clears it when `noRows` turns true is removed for this line only; the error text still clears.

## 5. Decisions, slice 2 (database 0189, `supabase/migrations/0189_one_alert_for_a_new_person.sql`)

### D8. The rule
The row in `gym_alerts` is made at the join, as now. Three questions decide what the desk sees:

| Question | Function | Answer |
|---|---|---|
| Is it time? | `_alert_joined_due(a gym_alerts)` | see the times |
| Did the desk hear of this person in another alert? | `_alert_joined_heard(a gym_alerts)` | yes: no "joined" alert, and its row goes |
| Is the person still in the gym? | the first part of `_alert_joined_wanted` | no: no alert |

**Times** (T = the join). `_alert_joined_due` is true when at least 40 seconds passed AND one of these is true:
1. the proven number is on the member list (`_r950_on_list`, for `phone_checked_at` or for the pending number);
2. 5 minutes passed, and the person has no `join_tickets` row that is newer than the join and younger than 15 minutes;
3. 30 minutes passed.

| Case | The alert goes | With the run each minute |
|---|---|---|
| Number on the list | T + 40 s | T + 40 s to T + 1 min 50 s |
| Not on the list, or no number yet, nothing asked | T + 5 min | up to T + 6 min 10 s |
| Tapped "Become a member" at X, before the alert went, form not sent | the later of T + 5 min and X + 15 min, at most T + 30 min | up to T + 31 min 10 s |
| Sent a request before that | never; the request's alert goes in 0-70 s | - |
| 10 or more joins in one hour (0175) | up to 10 min more | - |

Why 5 minutes, and not 10 (critic B7): these minutes only cover the verification in WhatsApp, one card and one tap. A person who fills the form is covered by question 2 above (the form's own 15 minutes). And a person who is stuck at the counter is not silent for 10 minutes. I did not measure this. The numbers stand only in `_alert_joined_due`. After 2 weeks live, count the minutes between a join and its request (times only, no names) and change the number if needed.
Why a wait for "no number yet" too: that person is perhaps in WhatsApp at this moment. For the same reason a person under 18 waits 5 minutes, although they cannot ask in the app.
**Said openly (critic C3):** the bell shows when the person joined, so a new "joined" row says "5 min ago" when it appears. This is right and stays: the desk sees how long the person has been there. The help article says that the alert waits about 5 minutes.

### D9. "Heard" (`_alert_joined_heard`, `_alert_request_people`)
`_alert_request_people(a gym_alerts) returns setof uuid` gives the app members that a request alert is about, all in the same gym and with `left_at is null`:
| Kind | The person |
|---|---|
| `desk_ask` | `deskAsk.appMember` of the enquiry in `ref_id`, and each member with the same proven number AND the same first name |
| `phone_link` | `gym_phone_links.app_member` |
| `online_join` | the member of the newest used `join_tickets` row for the enquiry's number in the 30 minutes before the alert (their app sent this form; two persons can share one number), and each member with the same proven number AND the same first name |

The proven number = `member_pending_phones.phone`, else `gym_members.checkin_phone` when `phone_checked_at` is set (`_alert_joined_phone(uuid)`).
`_alert_joined_heard(a)` = there is an alert of these three kinds about this person that is newer than the join, or is at most 24 hours older and still open (`handled_at is null`). The second part is for a person who sent the web form first and installed the app after it. Never by a name alone, and never by a number alone: a mother and her child can share one number, and the child's alert must still go. First names are compared with `_alert_first_name`, in small letters; "A member" is equal to nobody.

### D10. One row in the bell
- New trigger `gym_alerts_request_says_it`, after insert on `gym_alerts`, for these three kinds: it deletes the rows with tag `joined:<person>` of `_alert_request_people(new)`. Sent or not, because the request says the same and more. `lock_timeout` 1 s, `exception when others` is a warning: a member's tap never fails because of an alert.
- `owner_alert_list` (copy of 0098) and `owner_alerts` (copy of 0095) get one more condition: a row with tag `joined:%` that is not sent and is younger than 30 minutes is left out, until it is due and not heard. So the open panel, the bell, "Latest from your members" and the push speak at the same time. An old page needs no update, because the server leaves the row out.
- `_alert_member_joined`, the words functions and the busy-hour rule of 0175 stay.

`hq_panel_push_instant` (copy of 0179, which is the text of 0175 with one new title): both conditions `created_at <= now() - interval '40 seconds'` become `public._alert_joined_due(...)`. A row that is heard is deleted; a person who has left is marked `none`, as now. `_alert_joined_wanted` becomes: the member is in the gym, and not `_alert_joined_heard`. `hq_panel_digest_claim` does not change: the summary never takes a "joined" row.

### D11. The words
`_alert_joined_line`, only the "not on the list" case, gets the end "Tap to add them." The start stays: the panel finds the person by it. The tap opens "Members using the app" at the person, whose card says "Not in your member list yet. Tap to add them." (as now). The number is not shown there: the person did not send it, and our privacy notice says that the gym sees it only after "Ask the desk".

### D12. The person who installs again
`_member_join_into` (copy of 0151): its last delete is replaced. When the old entry's row is not sent yet: delete the NEW entry's row, then give the old row to the new entry (`tag`, `ref_id`). The old time stays, so the wait does not start again. When the old row was sent, or is not there: delete the new row, as now. This closes the known limit of D8.

### Proof that the desk always hears
| What can go wrong | Why the desk still hears |
|---|---|
| The app is closed, deleted, or the phone is off after the join | The row was made in the same step as the join. Only the clock is needed |
| The public app of today | It needs to send nothing new |
| The form is opened and left | 30 minutes is the end of every wait |
| The number never comes | Case 2: 5 minutes |
| The person asks, then takes it back | The request's alert went, or stands in the bell's History |
| The request's alert could not be made | There is no such alert, so the person is not "heard", and the join alert goes |
| The HQ Worker stops | The bell and the open panel follow the clock, not the Worker. The push goes when it is back, up to 6 hours |
| The person installs again in the wait | D12 |
| The person leaves the gym before the alert | No alert, on purpose (as now) |
| The join's own row could not be made | As now: a warning in the server's log. The person stands in "Members using the app". Known limit |

### D13. Slice 3: the quiet computer (only after his yes)
`ringAlerts` gets only the alerts that the phone gets at once too: `urgent`, or every alert when the gym chose "Instantly" (`getAlertSettings`, read one time at the start and after a change in Settings; not read yet = as now). The bell, its number and the Today page still show all news. Nothing in slices 1 and 2 needs this.

### What a desk with both sees (request made at 10:00:20)
| Where | When |
|---|---|
| Row on an open Today page | by 10:00:35 |
| Phone, app closed | about 10:01:05 (the run at 10:01:00) |
| Computer, panel open and in view | between 10:00:20 and 10:01:20 (its own look each minute), or by push about 10:01:05. After D2b: one pop-up |
| Computer, panel hidden or closed | about 10:01:05 |

So phone and computer can differ by up to about a minute. This stays.

## 6. Every word that a person reads

| Where | Words |
|---|---|
| First step of "Ask the desk" (slice 1) | {name} asked your gym to add them as a member. Their number is verified with WhatsApp. |
| The same, no name | This person asked your gym to add them as a member. Their number is verified with WhatsApp. |
| Button, one asked today (1b) | Next request: {first} |
| Button, more asked today (1b) | Next request: {first} ({n} asked today) |
| Button, no name (1b) | Next request |
| After "Change number" (1b) | {first} can now use the app as your member. We changed the number on the record. |
| After "Close request" (1b) | You closed {first}'s request. They see it in their MettleUp app. |
| A form is open and the tap would close it (slice 1) | A form is open on this page. Open the alert now? What you typed in the form will be lost. |
| Alert, not on the list (slice 2) | {name} joined your gym in the MettleUp app. Their phone number is not on your member list. Tap to add them. |
| Settings, owner (slice 2) | These never wait for the summary: complaints, new shop orders, a member at the check-in poster, anyone who joins in the app, a friend who wants to join, and a pause or renew request when the plan is about to end. |
| Settings, front desk (slice 2) | These never wait for the summary: new shop orders, a member at the check-in poster, anyone who joins in the app, a friend who wants to join, a pause or renew request if the plan ends soon, and "Gym admin" complaints. |

The question says "the alert" and not "the request", because it also comes for a shop order or a complaint. {name} is the first name; a request with the name "App member" counts as no name.
The two settings lines have 212 and 216 letters; the test allows 220. Each panel sentence gets its Hinglish twin.

**Alerts and their buttons after this change**
| Alert | Words | Button in the bell | A tap opens |
|---|---|---|---|
| Become a member | as now | See request | the form at its first open step; paid online: at the plan with the amounts |
| Ask the desk | as now | See request | the form at the plan, or the row |
| Joined, on the list | as now | none (news) | the person in "Members using the app" |
| Joined, not on the list | new end | none (news) | the same; a tap there opens the add form |
| Check-in number, pause or renew | as now | as now | their row |

**Help article `alerts-when-someone-joins` (slice 2, replaces the third and fourth sentence and what follows):** "When someone joins your gym in the MettleUp app, you get one alert, also if you chose "Once a day". If their phone number is on your member list, it comes within about 2 minutes. If it is not, the alert waits about 5 minutes, because they may still send you a request. Then you get only the alert for that request. If many people join in one hour, the alerts come together every 10 minutes." The article then has 119 words (limit 120) and is 97 letters longer (free room about 330). "10 minutes" in its last sentence is the busy-hour rule of 0175 and stays. The cut: "Tap an alert to open the person in Members." Slices 1 and 1b change no help text: the articles about join requests say "one form opens with their details", "Check the filled-in details" and "Pick their plan and save" (`helpArticles.js` 250, 276, 261), and that stays true.

**What's new for gyms**
- Slice 1: "When you open a request to join, the form now starts at the step that needs you."
- Slice 1: "A tap on an alert about a request now opens that request, also when the admin app was open for days."
- Slice 1b: "After you save a new member, a button opens the next request to join of the day."
- Slice 2: "For a new person in the app you now get one alert, not two. If they ask you to add them, you get only that alert."

## 7. Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| `sw.js` click | check-in numbers, pause and renew, shop orders, complaints, paid online | still works: every other alert opens its own page | test/crm/webPush.test.ts, one case per route: `/` (check-in numbers, pause and renew, paid online), `/shop` (shop orders), `/member-messages/complaint` (complaints) |
| `sw.js` click, tag `mettleup-test-` | test alert | still works: the test alert | e2e/test-alert-uat.spec.mjs |
| `sw.js` click, tag `mettleup-digest` | summaries | still works: a summary opens Today | test/crm/webPush.test.ts, the summaries' route `/` |
| `sw.js` | opening with no internet | still works: the panel opens with no internet | e2e/offline.spec.mjs |
| `notify` in NeedsYou | all alerts in an open panel | still works: an open panel rings one time for a new alert | e2e/alerts-uat.spec.mjs (its screen is a phone's, so it proves that phones keep `new Notification`) |
| `PinPrompt` mark | the PIN question after a code sign-in; "Set my PIN" in Staff & sign-in | still works: the PIN question | e2e/pin.spec.mjs (also "Set my PIN" in Staff & sign-in, line 116), e2e/r448-uat.spec.mjs |
| `MemberFormSheet` first step | "New member", an enquiry typed by the desk, "Add another member", a person from "Members using the app" | still works: a new member by hand starts at the number | e2e/r978-uat.spec.mjs (also an enquiry typed by the desk, and "Add another member"), e2e/app-only-members-uat.spec.mjs (a person from "Members using the app") |
| `MemberFormSheet` in a request | approve a paid join, a test-mode payment, decline, trial | still works: approve, decline and trial | e2e/joinpay-uat.spec.mjs (also a test-mode payment), e2e/jointrial-uat.spec.mjs, e2e/selfjoin-uat.spec.mjs |
| "Saved" screen | sell, renew, receipt | still works: the Saved screen's own buttons | e2e/f455-receipt.spec.mjs (sell, receipt), e2e/money.spec.mjs (renew) |
| `RequestLander` time | bell, "Needs you", check-in numbers, plan requests | still works: See request from the bell and from Needs you | e2e/r1124-see-request.spec.mjs (also "Confirm number" for check-in numbers, line 237), e2e/join-answer-bell.spec.mjs |
| `DeskAskCard` notice | "Someone else already handled this request." | still works: a request that another desk handled | e2e/r1082-desk-ask.spec.mjs |
| `main.tsx` | the demo gym | still works: the demo gym | e2e/demo.spec.mjs |
| `hq_panel_push_instant` | complaints, orders, friend, check-in number, test alert | still works: other alerts go at once | supabase/tests/0076 (complaints, orders, friend, check-in number), 0095 (test alert), 0098 |
| `owner_alert_list` | bell number, History, read and removed marks | still works: the bell's list, number and History | supabase/tests/0098 (also the read and removed marks) |
| `gym_alerts` trigger | plan requests, shop orders, payments, questions | still works: other alerts touch no join row | supabase/tests/0189 (new in slice 2), part "others": plan requests, shop orders, payments, questions |
| `_member_join_into` | reinstall keeps orders, visits, offers | still works: a reinstall joins the two entries | supabase/tests/0151 (orders, workout days); supabase/tests/0189 (new in slice 2) adds visits and offers, which no test names today |
| busy hour of 0175 | many joins in one hour | still works: a busy hour comes together | supabase/tests/0076 |
| words of the join alert | bell finds the person by the start | still works: the bell opens the person who joined | test/crm/alertInbox.test.ts, test/crm/webPush.test.ts |
| test reset (0175) | "Start as a new member" removes the alerts too | still works: a reset takes the join alert | supabase/tests/0132, 0165 |

The builder runs `python D:/Brain/tools/openspec/impact_scan.py` on the files that were really changed, before the push, and adds each new neighbour here and in the specs.

## 8. Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner | one alert per new person; the form at the step that needs them; "Next request" | add, approve, decline, close, update the number |
| Front desk, trainer | the same, with "Open record" in place of "Update number on this record" | add, approve, decline, close |
| Member | no change | no change |
| HQ | no change | no change |

## 9. Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| A person asks the desk, or sends the form | owner, desk, trainer | one row in the bell, the row on Today | push; open panel | phone 70 s, open panel 60 s |
| A person joins, number on the list | the same | one row in the bell | the same | 110 s |
| A person joins and does nothing more | the same | one row in the bell | the same | 370 s (5 minutes and the next run) |
| The desk adds the person | member | their membership in the app | Android note; iPhone at the next opening | 70 s; 10 s after opening |
| The desk closes the request | member | "could not find your membership" with the next step | the same | 70 s; 10 s after opening |
| One desk finishes a request | the other desk | the row goes; an open form says that it was handled | the panel's own look | 15 s |

## 10. Truth, refresh, phones

Requests: the gym's records (enquiries). Alerts: the server's list. Every tap reads fresh. The panel is one web page, the same on Android, iPhone and a computer. An iPhone shows alerts only for the installed panel (as now). Browser rule, not tested: on an iPhone the message of D1 step 2 works in an installed panel; if it does not answer, steps 4 to 6 follow.

## 11. Way back

- Slices 1 and 1b: deploy the panel version from before. The worker of that version comes at the next opening. No data changes.
- Slice 2: the undo note in 0189 drops the trigger and the new helpers and runs again ONLY these functions: `_alert_joined_line`, `_alert_joined_wanted`, `hq_panel_push_instant` from 0175, `owner_alert_list` from 0098, `owner_alerts` from 0095, `_member_join_into` from 0151. Never whole files. Join rows that were deleted do not come back; the request's row stands in their place.
- Order for slice 2: the database first, then the panel in the same hour. In between only the help and settings words are old.

## 12. Known limits

- The first alert after a deploy can still meet the old worker, when the panel was not opened since.
- An old page with a half-typed form: it cannot ask, and it loads new. This happens only once after the deploy.
- A phone puts a page to sleep after some minutes in the background (browser rule). A sleeping page cannot answer in 700 ms, so it loads new and opens the request. Something half typed in it is lost without a question. Today this happens too, except for a form on Today. A longer wait would use up the time for the tap.
- When the browser refuses both the move and a new window, and the page is old, the desk stays on the page that was open. The bell holds the alert.
- A summary of several updates opens Today (cause 1f).
- Somebody whose web form of the last 24 hours is still open, and who installs the app at the counter, gives no "joined" alert (D9, critic C4). Their request stands on Today and in the bell since they sent it.
- A person who asks later than about 5 minutes gives a second alert, when the form was not open before that. That one is a real job, and the "joined" row then leaves the bell.
- A person whom the desk made a member from the web form, and who installs the app after that, gives one more alert: "on your member list".
- A web form with another number or another first name than in the app cannot be matched. Then both alerts go. That is the safe side.
- A person who installs again and does not prove a number has two entries, so two "joined" alerts can go (as now).
- A pop-up can come again when the first one was closed or tapped in the same minute, before the push arrived.
- Real taps on a phone's notification cannot be made in the cloud tests. The cloud runs the real worker and the real page, but calls the worker's function itself (task 3.2). The live proof (task 3.5) needs the next real alert on the test gym.
