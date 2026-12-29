# Fresh review of the plan (29 Dec 2026, 21:03 IST)

A fresh critic (goldfish-critic) read the plan, the code and the database files. Nothing was run. It found 3 points that block, 7 big and
11 small. Each was checked in the code, or in Google's and Apple's own pages, on the same evening. One was refused in part.

| # | Find | Answer |
|---|---|---|
| 1 | "I already paid" with a waiting payment brings the buy buttons back | Right (playBilling.ts `restore`). Design D4 page table, tasks 3.4 and 3.7, new scenario |
| 2 | iPhone: B pays and Plus goes to A, because Apple keeps one number for a plan that starts again | Right in our code. Design D3 "The exception for Apple", tasks 2.1 and 2.2, two scenarios |
| 3 | 0229 before 0228 breaks "Delete my account" | Right as a danger; 0228 is live since 29 Dec, 20:19. The file stops when 0228 is missing; both files warn (task 2.1), new scenario |
| 4 | Server away and store empty: the page sells to a person who may have paid | Right. New rule "The page never sells while it does not know"; design D1 and D4, tasks 3.2 and 3.7 |
| 5 | "Asks again within some minutes" is not true after a purchase | Right. `onUnknownOwned`, planSync.ts is in the lock, task 3.3 |
| 6 | After an unclear payment the buy buttons stay | Right. State 'unclear' in design D4, task 3.7 |
| 7 | Google drops the old code when the purchase is confirmed | Right: Google's page says so (read 29 Dec). Save first, then confirm, on the server and on the phone; tasks 2.4, 3.2 and 3.5 |
| 8 | "Write to us" cannot be helped, and a hand move turns back | Right. A help code in the message, the steps of a move in design D4, rule 3 before rule 4 in D3 |
| 9 | Android does not say that Google goes on after "Delete my account" | Right. Design D9, tasks 3.6 and 4.7. It is a new line: on the list for "payments live" |
| 10 | r899-apple-buy.test.ts line 94 expects 4 texts | Right. Named in task 4.9 |
| 11 | A record known only from the phone can stay for 35 or 180 days | Right. 7 days, design D1, new scenario |
| 12 | The file list was too small; the type check would read Deno code | Right. Lock list and task 4.4 |
| 13 | Notice answers not decided | Right. Design D7 has every case; `verify_jwt` off is in the handoff |
| 14 | Two first checks at the same moment | Right. The one statement is in design D6. No race script: one `insert … on conflict` cannot be cut in two |
| 15 | Apple path says "owned" with no save | Right. Task 2.4, new scenario |
| 16 | "I already paid" shows nothing while it works | Right. Task 3.7; the time in the table is now 25 seconds |
| 17 | The payment window can open late | Right. 1 second at most, task 3.4 |
| 18 | "A phone with no store" does not exist on Android | Right. The scenario is new; after 5 repeats one ask an hour, task 3.3 |
| 19 | Data map not complete | Right. Task 5.1 names the 2 addresses |
| 20 | His yes is older than the plan | His yes starts the work, and buying stays off. The new words are on his list for "payments live". The card's open question is answered (one purchase = one account, order of 29 Dec) |
| 21 | The limit for people who are not signed in does harm | Right. Taken out, design D6 says why |

# Promise check (29 Dec 2026, 21:22 IST)

A second fresh reader (goldfish-promises) held the repaired plan against the terms, the notices, the app's words and each money path.

| # | Find | Answer |
|---|---|---|
| 1 | "Erase all data", "Delete my account" says nothing about a running plan, on both phones | Right. Design D9: both places. delete-account.html goes to Websites |
| 2 | The question can name the wrong store | Right. The server names the store, the record keeps it; design D1 and D9 |
| 3 | After a failed save the phone still confirms, and the old code is lost | Right. `acknowledgeOwned(all)`: without a good answer only purchases older than 1 day |
| 4 | A payment that waits on another phone does not hide the buttons | Right. `plus_account_waits`, design D4, new scenario |
| 5 | iPhone: a moved plan can go back; a payment with no code stays with the account before | Right. `moved_at`, and the account that asks; design D3, two scenarios |
| 6 | Terms and notices say "the account that first used it" | Right. Handoff to Websites; data map in task 5.1 |
| 7 | After "Delete my account" a notice brings a row back | Right. Nothing is saved then; new scenario |
| 8 | The new row for each account is not in the notices and store forms | Right. In the handoffs |
| 9 | A hand move cannot be checked; the account before is not told | Right. Order number and day only; the member is told before; "Other side" has the row |
| 10 | A too long token reads as "owns nothing" | Right. `unreadAsks` counts as trouble |
| 11 | Two older agreements change and were not listed | Right. L12 in the lock table; go-live step |
| 12 | Gift for life while a paid plan runs | Right. On the list for "payments live" |
| 13 | The help article does not know buying | Right. Handoff to Websites for go-live |
| 14 | The page can stay on an old state | Right. The page listens to each check |
| 15 | Four places where the plan did not agree with itself | Right. Repaired |

# Code review (29 Dec 2026, 22:05 IST)

A third fresh reader held the code against the design and the spec. 9 finds, all right, each repaired with a test.

| # | Find | Answer |
|---|---|---|
| 1 | iPhone, Ask to Buy: Apple's list does not name the waiting purchase, so the buttons came back | `askedAt`, 24 hours; tests in r870-buy and r870-page (the real list stays empty there) |
| 2 | A kept plan that is over said "owned", and the page showed the buttons | It is "unknown"; the page sells only at 'none' |
| 3 | iPhone: a late renewal with no code went to whoever asked | Apple's own word (`p_buys`); test 6renews in 0229 |
| 4 | iPhone: a new purchase stayed with the account before (notice first, or a moved row) | The same rule; tests 6bought, 6boughtasks, 6movedbuys |
| 5 | With nobody signed in the phone waited a day before it confirmed | It confirms at once |
| 6 | The buttons stayed after a background check with no answer | They go |
| 7 | One good and one failed purchase: the phone confirmed both | The answer says `trouble`; only old ones |
| 8 | A purchase after the last repeat was not asked again | A purchase starts the repeats anew |
| 9 | False notices could make the server ask Google for its keys each time | At most one time a minute |

The reader found right: the rights and search paths, the check of the notices, save before confirm, both native parts (by reading), and
no change for members while buying is off.

# Check of each scenario (29 Dec 2026, 22:44 IST)

A fourth fresh reader went through all scenarios. 7 finds, all right.

| # | Find | Answer |
|---|---|---|
| 1 | iPhone: Apple's extra days after the first month looked like a new purchase, so a member could lose Plus | The moment of the purchase is compared; tests 6grace, 6graceasks, 6gracemoved, 6gracemark |
| 2 | A purchase text that is too long was left out, and the page then sold | The store's answer is "no answer"; test in r870-check |
| 3 | A notice of a deleted account's purchase with no code still saves a row | It names nobody. The spec says now "paid with its code" |
| 4 | The waiting line also shows on the iPhone | The spec names it |
| 5 | Any late news of Apple ended the wait for a parent | Only "bought" ends it; test in r870-buy |
| 6 | Android confirmed a late purchase before our server knew it | The check that follows confirms; test reads the native part |
| 7 | iPhone, extra days without Apple's key: Plus closed too early | The kept row counts; test in r870-server |

Found while repairing: a refund of an older month closed the plan that runs. Repaired; tests 6oldrefund, 6refund.

The same reader checked these repairs (29 Dec 2026, 22:55 IST): right, with 5 cases they missed. All 5 repaired.

| # | Case | Answer |
|---|---|---|
| 1 | A phone's copy signed after the notice took the extra days away | It changes nothing; test 6extra |
| 2 | Extra days on the row of another account, or of nobody, read as "owns nothing" | "Another account" or "unclear"; test in r870-server |
| 3 | A refund that arrives before the next payment made that payment look old | The row keeps its moment; tests 6lastrefund, 6latepay |
| 4 | A transaction without Apple's word counted as bought | Only PURCHASE counts |
| 5 | No test for the kept row a few days later without Apple's key | The test uses an ended transaction now; the broken line is caught |
