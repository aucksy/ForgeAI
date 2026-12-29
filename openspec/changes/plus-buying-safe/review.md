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
