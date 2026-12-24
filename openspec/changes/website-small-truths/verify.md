# Verify: website-small-truths (R-1248)

Fresh verifier, 24 Dec 2026, on commit 0bdc680be. Each named test was opened and read. **No cloud run of this plan exists yet**: PASS here means that the test proves the scenario when it is green. If the run is red on one of these tests, its row is no PASS. Nothing is live yet.

Short names for the proof:

- **words** = apps/dashboard/test/crm/accessWords.test.ts, test "R-1248". CI: run number follows.
- **L1 to L6** = apps/dashboard/e2e/landing-lead.spec.mjs: the real page in a browser, the real Worker code, HQ's own read. CI: run number follows.
- **help** = deploy/panel/helpArticles.test.mjs. CI: run number follows.


## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | a person reads what MettleUp is in the terms | words: the new sentence about the watch app and section 3a, in the source and in the public page, the old line is gone; "a free workout log for your phone" read in the text. apps/dashboard/test/crm/accessWords.test.ts. CI: run number follows | PASS |
| 2 | a link to the gym website is sent in a chat | words: "Pro adds your shop." in the page; it stands in the preview line og:description (read). apps/dashboard/test/crm/accessWords.test.ts. CI: run number follows | PASS |
| 3 | an owner scans a pamphlet and asks for a demo | L6: ?from=paper-en and ?from=paper-hi reach HQ; the words "from the English pamphlet" and "from the Hinglish pamphlet": apps/hq/test/logic.test.mjs; the page Leads prints them (read). apps/dashboard/e2e/landing-lead.spec.mjs. CI: run number follows | PASS |
| 4 | a word that nobody knows | L6: an unknown word is saved with no source; HQ shows nothing for it: apps/hq/test/logic.test.mjs, deploy/panel/leads.test.mjs. apps/dashboard/e2e/landing-lead.spec.mjs. CI: run number follows | PASS |
| 5 | still works: the demo form, R-1248 | L1 to L5: the form without a pamphlet; L6: a browser that keeps nothing still sends, and a member's link stays named. apps/dashboard/e2e/landing-lead.spec.mjs. CI: run number follows | PASS |
| 6 | a member asks about a screen of the app 0.86.0 | help: "the 7 articles that were hidden are in the live help": each is there with its button words; I found these words in the code of the app and of the panel. deploy/panel/helpArticles.test.mjs. CI: run number follows | PASS |
| 7 | an app version comes out and its article is still hidden | help: "no article stays hidden": app 0.86.0 and a live database part each give one fault that names the article; a later version or part gives none. deploy/panel/helpArticles.test.mjs. CI: run number follows | PASS |
| 8 | a feature is switched off | help: the same test: a reason with "off: " gives no fault, and one real hidden article has such a reason. deploy/panel/helpArticles.test.mjs. CI: run number follows | PASS |
| 9 | still works: the help answers, R-1248 | help: "each text is at most 120 words" and "all article text together is under 46500 characters". deploy/panel/helpArticles.test.mjs. CI: run number follows | PASS |
| 10 | still works: the reply helper of HQ, R-1248 | deploy/hq/english.test.mjs: both instructions are under 9,500 letters and hold the 5 named rules. CI: run number follows | PASS |

10 PASS, 0 NOT PROVEN, 0 LIVE LATER.

## Open

- Write the run number beside the tests when the cloud run is green.
- After the deploy: read the live terms, the live preview line and one live help article (task 2.1).
