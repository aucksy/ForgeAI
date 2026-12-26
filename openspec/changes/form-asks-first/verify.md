# Proof

Fresh reader, 26 Dec 2026, commit cff2acab2, cloud run 51897008050

The run itself was on commit 9899e8631. It differs from cff2acab2 only in the workflow file .github/workflows/one-browser-test.yml, so the tested code is the same. Browser tests are in apps/dashboard/e2e, unit tests in apps/dashboard/test/crm, database tests in supabase/tests. "db" below is supabase/tests/0211_branch_half_price.sql (RESULT PASS, 34 checks). Main file: form-asks-first.spec.mjs.

| Scenario | Proof | Result |
| --- | --- | --- |
| the cross, Escape and Cancel (the reported case) | "R-1314 phone / computer: Add member with a typed number and name…": all three ways, the exact question, the form is locked. Picture form-asks-phone-add-member: name "Asha Verma", the question, "Close form", "Keep typing" | PASS |
| keep typing | Same test: "Keep typing" gives the same step, words and keyboard; Escape gives the same words | PARTLY: the cross at the question was not tapped; the keyboard after Escape was not checked |
| nothing typed | Same test: an empty Add member closes at once. "…taps alone do not ask": "Full" in Renew, an empty Collect payment, an empty enquiry | PARTLY: taps on a plan, another day and a way to pay were not tried |
| a request filled the form | desk-small-2a "(b) closed, declined or cancelled after Bring them back": a join request closes at once with the cross | PARTLY: a form filled from an enquiry was not closed in a test |
| a save that may still go through | "…no answer: a sale with nothing received and a new enquiry may still land". Unit gymFull "no answer: a new member may still land". Picture form-asks-phone-may-still-land | PARTLY: for a member only the data part is proven, not the form on the screen |
| a payment that got no answer | desk-day-fixes "no answer from the server": a renewal with 1,500, the cross closes it at once, and the money arrives. offline3 "J34d": Collect payment, Cancel closes it, sent once | PASS |
| the plan is missing | "…the member is saved and the plan is refused". Picture form-asks-phone-plan-missing: "Dev Mehta is saved. The plan is not. Close this form?" | PASS |
| the amount went out | None. desk-money-true sends to the app and closes at once, but no amount was typed there | PARTLY: the case with a typed amount has no test |
| still works: other pop-ups | gym-full: the plan form with typed words closes with one Escape, and the page is used after it. money "J5": the freeze box closes with Cancel | PASS (two pop-ups tried) |
| the plan is switched off (the reported case) | Unit launchFixes "a plan the gym switched off…": "Plan ending" and "Plan ended", in English, Hindi and both: no ₹, no pay link, still "renew" | PASS |
| still works: a plan on sale | Same test: a plan on sale keeps its pay link. "still works: a plan that is not in the list keeps the price it was sold at" | PASS |

## Not proven

- Collect payment with a typed amount that was sent to the member's app: no test closes it.
- At the question: a tap on the cross, and where the keyboard goes after Escape.
- A tap on a plan, on another day, or on a way to pay, and then the cross.
- A form filled from an enquiry, closed with nothing typed.
- Add member after a save with no answer, on the screen.
- Closed after this reading, proven by the next cloud run (its number is in the card): the amount that went to the app, the cross at the question, a plan and a way to pay as taps.
- A written limit: the Back button of an Android phone does not ask.
