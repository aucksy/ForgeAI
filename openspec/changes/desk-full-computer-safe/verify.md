# Proof

Fresh reader, 26 Dec 2026, commit cff2acab2, cloud run 51897008050

The run itself was on commit 9899e8631. It differs from cff2acab2 only in the workflow file .github/workflows/one-browser-test.yml, so the tested code is the same. Browser tests are in apps/dashboard/e2e, unit tests in apps/dashboard/test/crm, database tests in supabase/tests. "db" below is supabase/tests/0211_branch_half_price.sql (RESULT PASS, 34 checks). Main files: full-desk-computer.spec.mjs (a real Chromium with its data on the disk), offlinePayments.test.ts, r947DeviceFull.test.ts.

| Scenario | Proof | Result |
| --- | --- | --- |
| money with no internet on a full computer | Browser "a full computer with no internet: the payment is kept, and it reaches the gym once". Log: 0 bytes left, kept after 186 ms, copy gone, "payment" waits. Picture r1316-kept-on-a-full-computer: "Offline: 1 waiting to send." The server has 2,000 one time (signed in as the owner, not the front desk) | PASS |
| the browser refuses the write itself | Unit "both ways a browser says full: the copy gives way and the payment is on the device" | PASS |
| even that is not enough | Unit "even that is not enough: the desk is told, and the offline copy is back": the exact words, nothing kept, the copy opens again | PARTLY: the open form with these words was not seen on a page |
| a check-in on a full computer | Unit "a new member pushes the copy out too; a check-in does not…": the exact words, the copy stays, no wait | PASS (not seen on a page) |
| another failure | Unit "the browser blocks its storage: the same words as before, and the copy is not touched" | PASS |
| still works: a computer with room | Unit "still works: with room, the payment waits and the copy stays". offline3 "J34d" and gym-full: the money is sent once | PASS |
| the new copy does not fit | Browser "the new offline copy does not fit: the copy of before stays, and the panel opens with no internet". Picture r1316-opens-from-the-copy-of-before: Asha, ₹4,000. Unit "the offline line names the day" | PARTLY: the picture is of the same day ("10:00 am"); the day in the bar is proven only for the small function |
| room again | Browser test 1: with room again the newest copy is saved after the payment went | PARTLY: not played after a copy that did not fit |
| still works: one gym on a device | Unit "a new sign-in key still leaves only one gym on the device" | PASS |

## Not proven

- The open form with "Nothing was saved: this device is out of space…" on a real page.
- The bar on the next day, on a real page, with "24 Oct, 7:42 pm".
- After a copy that did not fit: room again, a change in the gym, and the newest copy saved.
- The test on a real small disk passed, but the disk was not really in the way: Chrome kept the payment and the offline copy also stayed. It does not prove how the panel acts when a real disk refuses.
- Closed after this reading, proven by the next cloud run (its number is in the card): the open form with the words "Nothing was saved", and the copy that comes back with room.
