# Verify

Read by a fresh reader on 25 Dec 2026 against cloud run 51737540212 (commit f7b614c53). The same tests, and the tests that were new then, ran green in cloud run 51793409350 on c29d09e51, the commit that landed. PASS = the named test ran green in that run. PARTLY = the part that is written there was not tried. WAITS = not built, it waits for an answer.

Short names: `2a` = apps/dashboard/e2e/desk-small-2a.spec.mjs, `2b` = apps/dashboard/e2e/desk-small-2b.spec.mjs, `2c`, `2d` = apps/dashboard/e2e/desk-small-2c.spec.mjs and -2d.spec.mjs, `2e` = apps/dashboard/e2e/desk-small-2e.spec.mjs (test titles start with "R-1207 phone:" and "R-1207 computer:"). Unit tests are under apps/dashboard/test/crm/ . Nothing was run; the tests were only read.

Counts: NOT TESTABLE 1, PARTLY 14, PASS 95.

## specs/desk-small-2/spec.md

### "Bring them back" keeps what was typed

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a new person who is archived | `2a`, "(b) closed, declined or cancelled after "Bring them back"..." (third part, + Add member) and "(a) a request of an archived member..." | PASS |
| typed details reach that person | `2a`, "(a) a request of an archived member: "Bring them back" keeps the form, and the address is saved"; `deskSmall2a.test.ts`, "sends only what was typed and is not saved" (name, number, joining date are never sent) | PASS |
| empty boxes change nothing | `deskSmall2a.test.ts`, "never empties a saved detail" | PASS |
| old notes stay | `deskSmall2a.test.ts`, "adds the notes under the old ones, once" | PASS |
| "Yes, this is" a person on the list | `2a`, "R-1207 phone: "Yes, this is" a person on the list: the address is saved on that person" | PASS (new test, ran green in 51793409350) |
| the desk stops after "Bring them back" | `2a`, "(b) closed, declined or cancelled..." | PASS |
| the desk declines the request after "Bring them back" | `2a`, "(b) closed, declined or cancelled..." | PASS |
| Edit member with the number of an archived person | `2a`, "(c) Edit member with the number of an archived member..." | PASS |
| the details are not saved | `2a`, "(d) the details are refused: the form says so, and he keeps his place on the list" | PASS (the run uses "No plan now", not a sold plan) |
| only a second try was needed | `deskSmall2a.test.ts`, "tries once more after a failure" | PARTLY: "nothing is said" is not checked on the form |
| a joining date, a pass or the branches tick for a person on the list | `2a`, "(h) another joining date is not saved here..."; `deskSmall2a.test.ts`, "another joining date, a pass or the branches tick: left out" | PASS |
| a gender that nobody at the desk chose | `deskSmall2a.test.ts`, "a gender that the request filled in never replaces the saved one; one the desk picked does" | PASS |
| no internet while bringing back | `2a`, "R-1207 phone: no internet at "Bring them back": the reason shows, and the question and the typed words stay" (new; ran green in 51793409350) | PASS |

### An emergency landline is kept as typed

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a Delhi landline | `2a`, "the emergency number: a landline is saved as typed, a wrong one says what to type"; `members.test.ts`, "R-1207: the emergency number "%s" is saved as %s" | PASS |
| a Bengaluru landline | `members.test.ts`, "R-1207: the emergency number "%s" is saved as %s" (080 2345 6789) | PASS |
| a panel tab from before this version | none | NOT TESTABLE: it is about the old panel code, which no test in this code can run |
| a mobile number with a 0 in front | `members.test.ts`, "R-1207: the emergency number "%s" is saved as %s" (098765 43210) | PASS |
| a number that is not whole | `2a`, "the emergency number: ..." (English and Hinglish); `members.test.ts`, "...is refused, with what to type" | PASS |

### Neighbours keep working

| Scenario | Proof | Verdict |
| --- | --- | --- |
| still works: a request paid online is approved after "Bring them back" | `2a`, "(g) a request paid online: "Bring them back", an address, Approve: one plan, one receipt, the address" | PASS |
| still works: an enquiry of an archived person is closed in one tap | `2a`, "(f) still works: an enquiry that the desk typed is joined in one tap" | PARTLY: the words "Bring back and mark joined" on the button are not checked (it is found by its id) |
| still works: the second press sells one plan and makes nobody new | `r1189-desk-side.spec.mjs`, "F593 phone, owner: the plan fails once; the second press saves the plan and also the photo"; `deskSmall2a.test.ts`, "adds the notes under the old ones, once" | PASS |
| still works: a photo that was not saved is said with "Close" | `desk-side-parts.spec.mjs`, "R-1189 part: phone and computer, owner: who asked is seen at once over the payment; the plan fails once and then the photo..." | PASS (the word "Close" is not read; the button is found by its id) |
| still works: saving with nothing changed sends nothing | `members.test.ts`, "R-1207: a saved landline and nothing changed: nothing is sent"; `member-edit-own-fields.spec.mjs`, "a save sends only what this person changed" | PASS |
| still works: a mobile reads "+91 98765 43211" | `members.test.ts`, the formatPhone check (line 92); `members.test.ts`, "normalises an emergency number to E.164" | PARTLY: the emergency line of the member page is only read with a landline (`2a`), never with a mobile |

### The assistant offers one payment for each unpaid plan

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a member owes on two plans | `assistant/answer.test.ts`, "R-1207: a member who owes on two plans gets one payment button for each"; `2b`, "R-1207 assistant, ...: two plans owed, two payment buttons, each pays its own plan" | PASS |
| the button of the second plan | `2b`, same test (amount, For, saved on Silver) | PASS |
| two terms of one plan | `assistant/answer.test.ts`, same test ("Two terms of one plan") | PASS |
| that plan has been paid already | `2b`, same test; `assistant/planExecute.test.ts`, "R-1207: a payment button pays its own plan" | PASS |
| the owner names the plan himself | `2b`, same test; `assistant/planExecute.test.ts`, "R-1207: a plan named in his own words" | PASS |
| still works: the owner names no plan, or two | `assistant/planExecute.test.ts`, "R-1207: a plan named in his own words" | PASS |
| still works: an archived member who owes | `assistant/answer.test.ts`, "R-1207: an archived member who owes is under "Fees due", and the line opens that member's page" (new, ran green in 51793409350; it checks the member id on the line, the tap itself is assistant/ui/Cards.tsx line 366) | PASS |
| still works: one plan | `assistant/answer.test.ts`, "R-1207: a member who owes on two plans..." (one plan) and "R-1186: one member with booked money..." | PASS |
| still works: money for a plan that has not started | `assistant/answer.test.ts`, "R-1186: one member with booked money..." (exactly one payment request, for the due plan) | PASS |
| still works: front desk, trainer and demo gym | `assistant-uat.spec.mjs`, "AI Assistant: hidden without 0071; ...; never for the desk" | PARTLY: trainer and demo gym are not checked |

### An imported plan brings an archived member back

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a plan that runs | `2a`, "an import brings back the archived member with a new plan, and names the one who stays archived"; `importBranches.test.ts`, "(a) comes back once" | PASS |
| a plan that has ended | `2a`, same test (Sita); `importTerms.test.ts`, "R-1207: says which archived members got a new plan that still runs" | PASS |
| somebody who was archived on purpose | `2a`, same test (Dev); `importBranches.test.ts`, "(f) a plan from before the day he was archived does not bring him back"; `importMembers.test.ts`, "R-1207: says that an archived member comes back when the file brings a new plan" | PASS |
| blank details are filled in by the same import | `importBranches.test.ts`, "(g) "Fill in their blank details" first: he still comes back" | PASS |
| a gym with branches | `2a`, "R-1207 phone: two branches: one member back in each, each line starts with its branch" | PARTLY: people LEFT archived in more than one branch (their line with the branch in front) is not checked |
| only a second try was needed | `importBranches.test.ts`, "(h) one save fails once: the second round brings that member back" | PASS |
| the same file again | `2a`, "an import brings back..." (last part) | PASS |
| the person could not be brought back | `2a`, "the import's save of the member is refused: the plan is saved, and the page says what to tap"; `importBranches.test.ts`, "(b)" and "(c)" | PASS |
| front desk or trainer | `importBranches.test.ts`, "(d) a staff import saves no plan and brings nobody back"; `importMembers.test.ts`, "R-1207: says that an archived member comes back..." (no day given = no promise) | PARTLY: that the screen gives no day for staff (ImportMembers.tsx line 978) is not checked, so "the row does not promise it" is not proven on the page |
| still works: undo | `undoImport.test.ts`, "removes them all, and the change sent online is deletions only of imported rows"; `deskSmall2c.test.ts`, "takes the plan and the receipt away, and the person stays on the Members list with no plan" (new; ran green in 51793409350) | PASS |

### A message names a plan only with that plan's own last day

| Scenario | Proof | Verdict |
| --- | --- | --- |
| welcome with a next plan booked | `whatsapp.test.ts`, "R-1207: the welcome says the last day of the plan it names" and "R-1207: two real plans, back to back" | PASS |
| plan ending with a short plan behind it | `whatsapp.test.ts`, "R-1207: the welcome says the last day of the plan it names" | PASS |
| still works: haven't seen you | `whatsapp.test.ts`, both R-1207 tests | PASS |

### The UPI note names the member and the plan

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a payment for a plan | `pay.test.ts`, "R-1207: the note is the first name and the plan, only with letters that UPI apps keep" and "R-1207: neither desk form guesses the next receipt number"; `2e`, "R-1207 sale, ...: a discount above the price, a lower total, and Hinglish" (the drawn QR has "Asha, Gold") | PASS (the QR of Collect payment itself is only checked in the code text) |
| a name in Hindi letters | `pay.test.ts`, "R-1207: the note is the first name and the plan..." | PASS |
| still works: the amount and the payee | `pay.test.ts`, "the QR carries the UPI ID, the payee, the exact amount and who pays for what"; `2e`, same test | PASS |

### The desk is told when the alert sound cannot play

| Scenario | Proof | Verdict |
| --- | --- | --- |
| nobody touched the page after a reload | `2b`, "R-1207 alert sound, ...: after a reload the page says that it could not ring, until somebody taps" (it now checks the pop-up too, ran green in 51793409350) | PASS |
| a tap | `2b`, same test; `alertSound.test.ts`, "(b, c) no tap yet..." and "(d)" (a key is listened to) | PASS (the key press itself is never sent) |
| still works: one request, one ring | `2b`, same test; `alertSound.test.ts`, "(h) a tap before the first request..."; `desk-side-parts.spec.mjs`, "a new request makes one sound and one pop-up..." | PASS |
| still works: alerts turned off on this device | `desk-alerts-reach-someone.spec.mjs`, "off while the admin app is open: a complaint makes no notice, and the bell counts it"; `2b`, "R-1207 alert sound, phone: alerts turned off on this device: no ring, no pop-up and no line" (new; ran green in 51793409350) | PASS |

### A receipt goes out only with a sure number

| Scenario | Proof | Verdict |
| --- | --- | --- |
| the save got no answer | `2b`, "R-1207 receipt, ...: not confirmed yet, so no "Send on WhatsApp"; it comes back when the save is confirmed"; `offline3.spec.mjs`, "J34d ..." | PASS |
| the save is confirmed | `2b`, same test; `offline3.spec.mjs`, "J34d ..." | PASS |
| still works: a receipt kept on this device | `f484-receipt-link.spec.mjs`, "no internet: no button on the receipt, plain text on the Saved step, and the link once it is sent" | PASS |
| Hinglish | `hinglish.test.ts`, "every t('...') in the app has its Hinglish"; `2a` "(e)", "Hinglish: the import says who is back..."; `2b` (three tests); `deskSmall2e.test.ts`, "two lines that are kept outside the screens have their Hinglish" (new; ran green in 51793409350) | PASS |

### A page that sends you to MettleUp gives you the way

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a feature that is not switched on | `2d`, "R-1207 line 9: Pay MettleUp shows the e-mail link and the button when paying is not ready" | PASS |
| the front desk | `entry-uat.spec.mjs`, "R-1207: the front desk on Entry machines, not ready: the e-mail link and the button to Help and feedback" | PARTLY: Trainers is not checked (`trainers-uat.spec.mjs`, "F105: ..." reads only the words of "not ready", as owner, never the link or the button), and nobody is signed in as a trainer. The code has both (Trainers.tsx lines 222 to 223) |
| no internet | `2d`, "R-1207 line 9: no branches on the server and no internet: the box Branches still shows both ways" | PASS |
| the AI Assistant is paused | `deskSmall2d.test.ts`, "the paused line is the same in the panel and on its server, and names a page that exists"; `deploy/panel/assistCredits.test.mjs` line 83 (the server sends it); `deskSmall2d.test.ts`, "the server says "paused": the answer to the owner is that line, whatever words the server sent" (new, ran green in 51793409350; it checks the line that the panel gets to show, not the screen) | PASS |
| Hinglish | `2d`, "R-1207 line 9: Pay MettleUp shows..." (button "Help aur feedback kholo") | PASS |

### Help says how people really join and pay

| Scenario | Proof | Verdict |
| --- | --- | --- |
| how new people pay | `deploy/panel/helpArticles.test.mjs`, "R-1207: help says how people really join and pay, with part payment, branches and the message limits" | PARTLY: "nothing about paying online" is checked only for the old words "pay online on the page". Another sentence about paying online in the article "join-online-admin" would not fail. The text is right today |
| facts that were missing | `deploy/panel/helpArticles.test.mjs`, same test; "all article text together is under 46500 characters" | PASS |

### "Fully paid" is said only when it is true

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a cancelled plan with money open | `2e`, "R-1207 fully paid, ...: only for a plan that stands, with no cancelled plan open" (member page); `2e`, "R-1207 phone: another desk cancels the plan while Collect payment is open: ..." (new; ran green in 51793409350) | PASS |
| nobody owes money | `2e`, same test | PASS |
| everything is paid | `2e`, same test (Paid Person) | PASS |
| a member who never bought a plan | `2e`, same test (mem-none, mem-cancelled) | PASS |

### Branding names the branch

| Scenario | Proof | Verdict |
| --- | --- | --- |
| two branches | `2d`, "R-1207 line 13: Branding names the branch it changes; a gym with one branch has no such line" | PASS |
| one branch | `2d`, same test | PASS |

### Profit says when GST is in it

| Scenario | Proof | Verdict |
| --- | --- | --- |
| GST money in the month | `2d`, "R-1207 line 14: Profit says when GST is in it, also after a loss; ..."; `expenses.test.ts`, "changes no sum" | PASS |
| an old receipt | `expenses.test.ts`, "an old record without the field uses the number the gym has today" | PASS (the rule only; no such receipt on the real page) |
| the AI Assistant | `assistant/answer.test.ts`, "R-1207: the profit says that GST is in it, for its own days, and it stands last" | PASS |
| no GST | `2d`, same test (before the number, and the old receipt after it); `expenses.test.ts`, "one such receipt among others is enough, and none is no GST" | PASS |
| the setting | `2d`, same test (owner, English and Hinglish) | PARTLY: the front desk is not checked, nor the line for a gym with branches ("If this branch is registered for GST, ...") |

### Fees are called fees

| Scenario | Proof | Verdict |
| --- | --- | --- |
| Your growth and the Monday summary | `2d`, "R-1207 line 15: Your growth calls its first number "Fees collected""; `deskSmall2d.test.ts`, "on Your growth and in its Excel file, where every column keeps its place"; `launchFixes.test.ts`, "counts only last week and says it in plain lines" | PASS |
| the AI Assistant | `assistant/answer.test.ts`, "R-1207: fees are called fees, and the sums stay" and "R-1207: the profit counts the shop, as the Expenses page does" (label "Collected") | PASS |

### A thank-you is not given twice without a question

| Scenario | Proof | Verdict |
| --- | --- | --- |
| days were given by hand | `2c`, "days given by hand after the friend joined: the question; "Yes, it is done" adds no day"; `referrals.test.ts`, "asks about "%s", with its date" (gift, own words, free words as the assistant saves them) | PASS |
| two friends | `2c`, "two friends: after "No" for the first, the second still gets the question, without a day"; `referrals.test.ts`, "two friends: "No" for the first leaves the question for the second, without a date" | PASS |
| two friends, and yes for the first | `referrals.test.ts`, "two friends: "Yes" for the first uses the days up; a second gift is still asked about" | PASS |
| two desks at the same time | `2c`, "two desks tap "Give 7 free days" at once: 7 days in all, and both say the same day"; `cloud.test.ts`, "R-1207: two desks thank a member for one friend at once: the free days are added one time" | PASS |
| two desks with two answers | `2c`, "one desk says "Yes, it is done", then the other "No, give 7 free days": no day is added"; `local.test.ts`, "another desk said "Yes, it is done": no day is added" | PASS |
| two friends with one name | `local.test.ts`, "two friends with one name: each counts"; `referrals.test.ts`, "given already: the mark counts, not the name; ..." | PASS |
| the mark is not shown | `2c`, ""No, give 7 free days" adds them one time; the mark is not on the page, the receipt or in the Excel file"; `gymExport.test.ts`, "R-1207: a friend’s free days keep the name, without the mark of the panel"; `referrals.test.ts`, "the notes people see lose this mark and nothing else" | PASS |
| yes | `2c`, "days given by hand after the friend joined: ..." | PASS |
| no | `2c`, ""No, give 7 free days" adds them one time; ..."; `local.test.ts`, "one friend two times: the days are added once" | PASS |
| nothing to ask | `referrals.test.ts`, "one hour before the friend joined still counts (a slow clock); earlier does not", "does not ask about "%s"" and "does not ask for a cancelled plan, ... or days with no day known" | PASS ("before 23 Dec 2026" is checked as days with no saved day) |
| Hinglish | `2c`, "the whole sheet in Hinglish" (the question with a day, both answers); `hinglish.test.ts`, "every t('...') in the app has its Hinglish" | PARTLY: the question with no day ("... also got ...") and "{by} got {n} free days. Their plan now ends on {day}." are not checked in Hinglish. The code picks them inside t(... ? ... : ...), which `hinglish.test.ts` does not see. Both have a Hinglish text today |
| no internet | `apps/dashboard/e2e/desk-small-2c.spec.mjs`, "no internet: both answers wait, "Not now" works, and no day is added" | PASS |

### Removing a receipt from this device warns about the member's paper

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a receipt that was refused | `offlineMoneySaid.test.ts`, "the question before a removal" | PASS (the words only; on the real screen this question is tapped but not read) |
| a new member with money | `offlineMoneySaid.test.ts`, same test; `offline-money-said.spec.mjs`, "R-1183 a refused new member with money: in no total, sign out works, and a removal takes all of it" | PASS |
| nothing with money | `offlineMoneySaid.test.ts`, same test | PASS |

### Plan pages say how many members are in the app

| Scenario | Proof | Verdict |
| --- | --- | --- |
| members in the app | `2c`, "Diet plans and Workout plans say how many members have joined in the app"; `deskSmall2c.test.ts`, "says the count and nothing more" | PARTLY: front desk and trainer are not checked, nor the place "straight above the line that says when members see a plan" |
| nobody in the app | `2c`, same test; `deskSmall2c.test.ts`, "says when nobody has joined, and nothing while the list is not known" | PASS |
| the number is not known | `deskSmall2c.test.ts`, same test (not known = no words) | PARTLY: not checked on Diet plans and Workout plans (`desk-small-truths.spec.mjs` checks a list that fails only on four other pages), and "no internet" is checked nowhere. Read in the code, not run: if the internet drops while the page is open, the last number stays on the page (shop/AppMembers.tsx lines 39 to 44) |
| one member's page | `2c`, same test (last part) | PASS |

### The ready message "Couple and family" is not offered

| Scenario | Proof | Verdict |
| --- | --- | --- |
| the list of offers | `messages.spec.mjs`, "the message "Couple and family" is not offered"; `messageTemplates.test.ts`, "the message "Couple and family" is hidden until a sale can give the discount" | PASS |
| an old address | `messages.spec.mjs`, same test | PASS |
| a message that is already planned | `messages.spec.mjs`, same test (it is listed with its day, and can be cancelled); `messageTemplates.test.ts`, "a planned message is given to the server as finished words with its time, ..." (new; ran green in 51793409350); `supabase/tests/0025_workout_offer.sql`, "12 timed hidden" and "12 timed shows" (a planned offer shows to the member when its time comes) | PARTLY: no test reads the words of a planned message on the member's side when its time comes. That needs one line in the database test, a file outside this job |

### The assistant's profit is the profit of the Expenses page

| Scenario | Proof | Verdict |
| --- | --- | --- |
| Profit of a month with a shop | `assistant/answer.test.ts`, "R-1207: the profit counts the shop, as the Expenses page does" (₹12,700 = ₹9,700 + ₹3,000); `2e`, "R-1207 profit, ...: the assistant and the Expenses page say one profit, with the shop" | PASS |
| the shop orders are not there yet | `2e`, same test; `assistant/answer.test.ts`, same test | PASS |
| a shop with very many orders | `2e`, same test (card and tile); `expenses.test.ts`, "shopOrdersCut: a full list of 300 that starts after the first asked day" | PASS |
| still works: a gym with no shop | `assistant/answer.test.ts`, same test ("No shop: as before") | PASS |

### A sale shows a total and a UPI QR only for numbers that can be saved

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a discount above the plan price | `2e`, "R-1207 sale, ...: a discount above the price, a lower total, and Hinglish" (₹500 and 150%); `selling.test.ts`, "discountTooHigh: more than the price, or over 100%" | PASS |
| a lower discount after that | `2e`, same test (the drawn QR is for ₹550) | PASS |
| more received than the total | `2e`, same test (a discount typed after it) | PASS |
| the front desk lowers the joining fee of a new member | `2e`, "R-1207 sale, ...: the front desk and the joining fee of a new member" | PASS |
| every form that sells a plan | `2e`, "R-1207 sale, ...: the same words in Add member, in Renew and in the form of a request" | PARTLY: Hinglish is checked only in Sell. In the other three forms only the discount rule is checked, not the joining fee or "Amount received is more than the total." (all four use the same part of the code) |
| still works: a free plan and a higher price | `owner-sell.spec.mjs`, "J24 owner sells at a discount, free, and above the list price (asked first)"; `selling.test.ts`, "validateSale says the same three texts as before" | PASS |
