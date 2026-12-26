# Proof

Fresh reader, 26 Dec 2026, commit cff2acab2, cloud run 51897008050

The run itself was on commit 9899e8631. It differs from cff2acab2 only in the workflow file .github/workflows/one-browser-test.yml, so the tested code is the same. Browser tests are in apps/dashboard/e2e, unit tests in apps/dashboard/test/crm, database tests in supabase/tests. "db" below is supabase/tests/0211_branch_half_price.sql (RESULT PASS, 34 checks). Main files: desk-alerts-reach-someone.spec.mjs and pushKeepAlive.test.ts. The browser tests use a pretend push service, not a real one.

| Scenario | Proof | Result |
| --- | --- | --- |
| shared computer (the reported case) | "alerts start again, the question says so…" (phone-dark 4.7 s, computer-light 5.5 s for the whole test, so under 10 seconds): one device, same gym, a new person. Picture desk-alerts-phone-dark-next-person-on: "Alerts are on for this device." Unit "(g)" and "the browser asks first": no question from the browser | PASS |
| two gyms on one computer | Unit "two gyms in turn on one device". Browser "the next person is of another gym: alerts are off for them" | PARTLY: only one gym was started again; the turn back to the other gym, and that nothing of the other gym comes, were not played |
| the start is refused | "the gym server is busy when the next person signs in": Today says "Alerts are off for this device.", and the button works. Unit "the server refuses once" | PASS |
| no internet at sign-in time | Unit "no internet at that moment": no failure is counted, no line, and the next check saves | PARTLY: "when it comes to the front" is checked only by reading the code text; no page was played without internet |
| turned off stays off | "turned off, then the next person signs in: alerts stay off…": nothing saved, Settings says off | PASS |
| still works: the same person keeps alerts | Unit "(b) marker, the same address on the server": kept. Browser "alerts start again…": after a new load the alerts are still on before the sign-out | PASS |
| still works: another branch on the same device | "this device gets the alerts of the other branch" (4 looks): the only device is still of branch A | PASS |
| alerts are on for this device | "alerts start again, the question says so…". Picture desk-alerts-phone-dark-starts-again: the exact sentence | PASS |
| no alerts on this device | "alerts are not on for this device: the sign-out question does not promise them". Unit "the sign-out question says so only when it is true" | PASS |
| still works: something waits to be sent | offline3, the sign-out test with one check-in that waits: the sentence shows, "Sign out" cannot be tapped | PARTLY: alerts were not on in that test, so "says only that" is not proven, and it was a check-in, not a payment |

## Not proven

- Two gyms in turn on one computer, there and back, with a check that no alert of the other gym comes.
- The new try when the page comes to the front after a sign-in with no internet.
- A payment that waits while alerts are on: the question must not have the sentence about alerts.
- The build changed after the plan: "off" is now kept for each person, and a colleague's "on" does not remove it. Only the small list has a test for this ("off" is for the person); no test signs that person in again on the page. The plan must say it.
- From reading the code, not from a test: if one person turned alerts off here and a colleague turned them on later, the sign-out question says nothing about alerts, but they do start again for the next person.
- Closed after this reading, proven by the next cloud run (its number is in the card): a payment waits while alerts are on. The plan now says that "off" is kept for each person.
