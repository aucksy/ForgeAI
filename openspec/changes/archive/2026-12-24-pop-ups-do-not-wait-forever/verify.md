# Verify: pop-ups-do-not-wait-forever (F562, R-1232)

Fresh verifier (did not build it), 24 Dec 2026, 05:00 to 05:11 India time, on commit 298ce97c1. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51460357725, commit b65e07d1b. Since then only a comment (invite.ts), one news line tag (whatsNew.ts) and notes changed; nothing in deploy/hq, apps/hq, supabase or scripts. Red in it: one test in "panel" (R-1013, words of a comment) and one in "check" (the phone tag of a news line). Nothing else is red. The tag test is green here now; the words of the comment were read against the test (it cannot run here, a package is missing).
- **wait** = deploy/hq/pushWait.test.mjs. It checks that the limit asked for is the real one, but waits only 30 ms.
- **own run** = a small test file of the verifier, run here on 24 Dec 2026 against the real code with made-up servers. It is not in the repo.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | One address never answers | wait "a gym message", "a member note", "a browser that never answers". In full: deploy/hq/pushWait.test.mjs; green in run 51501110120 | PASS |
| 2 | Six addresses hang | wait "Cloudflare lets only 6 calls wait". In full: deploy/hq/pushWait.test.mjs; green in run 51501110120 | PASS |
| 3 | Two desk browsers hang | wait "desk alerts: two browsers that hang" (both wait at the same time). In full: deploy/hq/pushWait.test.mjs; green in run 51501110120 | PASS |
| 4 | Slow phones | wait "slow phones" (no new ask after 20 seconds, "left" is true); own run: 4 slow phones, 2 in the first minute, the other 2 in the next. In full: deploy/hq/pushWait.test.mjs; green in run 51501110120 | PASS |
| 5 | Still works: member notes, offers, fee requests | push.test "sends one message per phone, deletes dead addresses" (with an offer) and "each member note goes to that member's phones"; payFeed.test "feeds the fee requests, then still sends the phone pop-ups". In full: deploy/hq/push.test.mjs, deploy/hq/payFeed.test.mjs; green in run 51501110120 | PASS |
| 6 | Still works: desk pop-ups in the browser | panelPush.test "a gone address dropped". In full: deploy/hq/panelPush.test.mjs; green in run 51501110120 | PASS |
| 7 | Still works: outage and WhatsApp alarms | outageAlarm.test "it runs in the minutes that end in 8 only" and "a part that never answers is bad after its time limit"; whatsappAlarm.test "the every-minute run". In full: deploy/hq/outageAlarm.test.mjs, deploy/hq/whatsappAlarm.test.mjs; green in run 51501110120 | PASS |

## Finds

1. Low. Row 4: no test in the repo runs the next minute, so "the next minute sends the rest" holds only by the own run.

## Counts

7 scenarios: 7 PASS, 0 NOT PROVEN, 0 LIVE LATER.

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- HQ version 569e347d (24 Dec 2026, 11:59 IST), from 3358059ff

## Full test names (24 Dec 2026, Websites chat)

- "In full" in a row writes out the short name of the list at the top; the judgement of the fresh verifier is not changed. Run 51501110120 is the full green run of 3358059ff, the build that is live. In its log I found each of these test files, or for deploy/hq and scripts the titles of their tests.
