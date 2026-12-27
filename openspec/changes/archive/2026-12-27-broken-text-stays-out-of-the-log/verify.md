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
| 2 | A broken answer of another server | Better, not whole. The voice service and the column match now log "SyntaxError: the answer was not JSON" (deploy/panel/brokenBody.test.mjs, "the log words of the AI helpers"). Gym server, run here: a broken good answer gives "not JSON (23 characters)"; a broken 502 gives "answered 502, code none", with no letter of it, but also without "not JSON". Missing: a voice answer with an error status still puts its first 200 letters into the log (assist.js:849; voice.js:144 and :149 too), and no test gives a broken answer to the gym server call or to the voice call | NOT PROVEN |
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

## Third look (24 Dec 2026, a fresh verifier, on commit 0bdc680be)

- Row 2 stays NOT PROVEN. Finds 1, 2 and 3 are repaired in the code for an answer that is not JSON. To close the row: log only the status in the three voice lines, add "not JSON" to the 502 line of deploy/hq/db.js, and add two tests (rpc and handleAssistVoice, each with a broken 200 and a broken 502).

## Closed, 27 Dec 2026

Row 2 is PASS now. R-1249 (plan server-small-repairs) repaired the rest: each error answer of the voice service, of the AI
and of the gym server is logged by its status and a short code. Tests in deploy/panel/brokenBody.test.mjs: "R-1249: Claude
or the gym server refuses a request ...", "still works: R-1249: the gym server answers 502 with a page that is not JSON
...", "D-92: no server file logs the reader's own message ...", green in run 51793409350 on c29d09e51. The sentence of the
spec says now that an error answer is named by its status. Live with HQ and the gym panel of 26 Dec 2026 (d76034db1).
