# Verify: hq-signs-out-everywhere (F561, F554, R-1231)

Fresh verifier (did not build it), 24 Dec 2026, 05:00 to 05:11 India time, on commit 298ce97c1. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51460357725, commit b65e07d1b. Since then only a comment (invite.ts), one news line tag (whatsNew.ts) and notes changed; nothing in deploy/hq, apps/hq, supabase or scripts. Red in it: one test in "panel" (R-1013, words of a comment) and one in "check" (the phone tag of a news line). Nothing else is red. The tag test is green here now; the words of the comment were read against the test (it cannot run here, a package is missing).
- **out** = deploy/hq/signOutAll.test.mjs. **reads** = deploy/hq/needsReads.test.mjs.
- **screen** = apps/dashboard/e2e/hq-system-uat.spec.mjs, "R-1231 HQ: Sign out of all devices"; picture hq-system-4-sign-out-phone looked at.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | A lost phone | out "a lost phone": both devices get 401, the page goes to the sign-in; screen: question, cancel, yes, signed-out page. "After about a minute" depends on Cloudflare's store and no test can show it. Live look: tap on one device, a second signed-in browser is out within 2 minutes (task 2.1) | LIVE LATER (the time; the rest is proven) |
| 2 | The lost phone is still signed in to Google | screen: "First remove it from your Google account", with the link to Google's device page; picture | PASS |
| 3 | The owner signs in again | out "a lost phone", last part: a sign-in 5 seconds later works, and still 30 days later | PASS |
| 4 | The store cannot be written | out "it could not be saved" (503, the sign-in still works); screen: "You are not signed out: HQ could not save it. Try again in a minute." | PASS |
| 5 | The store cannot be read | out "the store cannot be read" (the last known tap counts, one log line) | PASS |
| 6 | Still works: HQ sign-in, 30 days | out "still works: HQ sign-in, 30 days" (no tap, no store, a strange value) | PASS |
| 7 | Still works: "Needs you" numbers | reads: the same rows as the rule in words on every mix of values; the count uses the index of the status; web.js uses the same words for the count and the list | PASS |

## Finds

None.

## Counts

7 scenarios: 6 PASS, 0 NOT PROVEN, 1 LIVE LATER (1).
