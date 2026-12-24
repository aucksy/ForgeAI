# Verify: broken-text-stays-out-of-the-log (D-92, R-1230)

Fresh verifier, 24 Dec 2026, 05:20 IST, on commit 298ce97c1. Each named test was opened and read. Nothing of this plan is live yet.

Short names for the proof:

- **CI** = run 51460357725, job "panel", on commit b65e07d1b. No file of this plan changed after it.
- **broken** = deploy/panel/brokenBody.test.mjs, 5 tests green (numbers 123 to 127 in the log).
- **run here** = the real functions called on this laptop with a stand-in answer that is not JSON: `Asha 9876500001 ...`. No network.

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | A visitor's broken form | broken: the demo form, friend form, gym page question and page chat get a broken text; each answers 400, the log says "not JSON (29 characters)", no letter of the text is in the log or the answer | PASS |
| 2 | A broken answer of another server | Not true in three places, run here. (a) Gym server: `[hq-db] hq_gyms answered 502 Asha 9876500001 <broken`. (b) Voice of the AI Assistant: `[assist] groq speech to text failed SyntaxError: Unexpected token 'A', "Asha 9876500001 paid" is not valid JSON`. (c) AI column match: `[ai-match] gemini failed, trying the next: SyntaxError: ... "Asha 98765"... is not valid JSON`. The nine repaired lines are right (read); no test gives a broken answer of the gym server or the voice service | NOT PROVEN (it fails) |
| 3 | Still works: a good form | leads.test "source: saved into the real leads table", friend.test "a good send reaches the gym server once", gymPage.test "the question form: sent once checked", pageChat.test "a question the page can answer"; all green | PASS |

2 PASS, 1 NOT PROVEN, 0 LIVE LATER.

## Finds

1. **A part of what a person said can still stand in the server log.** deploy/panel/assist.js:848 reads the answer of the voice service with `res.json()`, and line 903 logs the reader's own message through `scrub`. When the answer is not JSON, its first letters go into the log, and that answer is about the owner's spoken words. An answer that is only cut off gives no letters ("Unterminated string"). Rare, and not new, but it is the fault that this plan says it closed.
2. deploy/panel/aiMatch.js:539 and :633, logged at :696 through `safeMessage`: the same for the AI's answer about a member sheet.
3. deploy/hq/db.js:61: when the gym server answers an error that is not JSON, up to 300 letters of it go into the log.
4. **The test that should stop a tenth place cannot see these.** broken, last test, looks only at lines that hold the words "not JSON". A line that logs the reader's message without these words passes. "All 9 are repaired, and a test stops a tenth" (proposal.md) is not true.
5. The same kind, with less private text (read, not run): deploy/hq/api.js:174, deploy/hq/outside.js:39, deploy/panel/gymPageServe.js:141, deploy/panel/whatsNewFeed.js:47.

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- gym panel version faa8c9e3 (24 Dec 2026, 11:49 IST), the live files are the same as the tested build of 3358059ff
- HQ version 569e347d (24 Dec 2026, 11:59 IST), from 3358059ff
