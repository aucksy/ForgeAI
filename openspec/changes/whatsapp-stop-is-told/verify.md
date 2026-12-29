# Verify: whatsapp-stop-is-told (F551, R-1223)

Fresh verifier, 24 Dec 2026, 05:10 IST, on commit 298ce97c1. Each named test was opened and read. Not live. The alarm is also held back by a switch (find 2).

Short names for the proof:

- **CI** = run 51460357725, on commit b65e07d1b; no code of this plan changed after it. Its two red jobs are not from this plan (see records-stay-guarded/verify.md).
- **status** = deploy/panel/whatsappStatus.test.mjs: real start, real signed webhook, real SQLite; Meta is a stand-in. Green (CI 613 and on).
- **alarm** = deploy/hq/whatsappAlarm.test.mjs: panel, store and mail box are stand-ins. Green (CI 386 to 415).
- **watch** = scripts/watch/watch.test.mjs, green (CI 655 to 658).
- **hq page** = apps/hq/test/logic.test.mjs (31 to 33), hq.test.mjs (190), e2e hq-backup-uat "F551 HQ" (two tests). Picture hq-backup-13 was looked at.
- **inbound** = deploy/panel/phoneInbound.test.mjs, green (F551: 494, 495).

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | People try and no message comes | The rule is proven: status "silent: 5 people" (4 people or 9 minutes are not enough), alarm "bad, second time: one email" (subject, last message, what to do). That a real email arrives needs Cloudflare. Live look: tasks 2.1 and 2.3, "TEST: WhatsApp stopped" in his Inbox, not in spam | LIVE LATER |
| 2 | One bad check only | alarm "bad, first time": bad, good, bad sends nothing | PASS |
| 3 | It stays broken | alarm "still broken after 24 hours: one reminder, then one a day" | PASS |
| 4 | It works again | alarm 'after "silent"' (about 53 hours, from the last message) and "another fault: gone 2 times in a row" | PASS |
| 5 | It works again, but the replies are still broken | alarm '"works again" while the replies are still broken' | PASS |
| 6 | The key for the replies is good again | alarm "the replies are back as soon as Meta takes the key"; HQ's `replies` is null after it | PASS |
| 7 | Nobody tries after the alarm | alarm 'after "silent": a quiet gym is not "works again"' | PASS |
| 8 | Replies stopped first, then everything | alarm "replies stopped first, then everything" | PASS |
| 9 | The database does not answer | status "the database does not answer" (table gone: `database`); alarm "the words of each fault" | PASS |
| 10 | Test robots | The rule is proven: status "the robots of our phone tests" (100 numbers, no alarm). But the phone tests do NOT use the list: .github/workflows/ios.yml:1768 and :2512 still make random numbers, also on origin/main. Missing: task 1.6b, and one iPhone and one Android try-out | NOT PROVEN |
| 11 | A real person owns a number of the reserved list | status "a real person who owns a number of the reserved list still verifies" | PASS |
| 12 | Tries from before the reserved list | status "tries before COUNT_FROM": 2026-12-24T00:30Z is 06:00 India time | PASS |
| 13 | Broken, good and broken again on one day | alarm "broken, good and broken again on one day"; the state for HQ is `setup` | PASS |
| 14 | A different fault on the same day | alarm "after a stopped/works-again pair, a different fault" | PASS |
| 15 | HQ and the email name the same time | alarm "silent: HQ and both emails use the time of the last message" | PASS |
| 16 | Two people do not send their message | status "one person who tries many times is one person; 2 people who never send" | PASS |
| 17 | A message from a wrong number | status "messages come, but from a wrong number, without the code, too late or as a picture" | PASS |
| 18 | A lost setting | status "a lost setting" (4 settings); alarm "the words of each fault". Without the key for replies it is "replies stopped", as the design says | PASS |
| 19 | Switched off on purpose | status and alarm "switched off on purpose"; HQ grey line, e2e | PASS |
| 20 | The email does not go | alarm "the send fails" (tried again at the next check, HQ state is red); watch "WhatsApp stopped: one issue" asks the panel, not HQ | PASS |
| 21 | Meta or our panel does not answer | alarm "no answer, or a strange answer" (11 kinds) and "faults that only Meta can clear" | PASS |
| 22 | A stranger reads the status address | status "all is well" (the whole answer is compared: no person, number or count), "a stranger who opens it many times", "what the rows say is kept 60 seconds" | PASS |
| 23 | Still works: verify with WhatsApp | inbound F551: verified also when the "heard" row cannot be written; all other inbound tests green | PASS |
| 24 | Still works: the pop-ups of the same minute | alarm "the pop-ups of that minute are really sent, before the alarm, also when the alarm hangs or fails" | PASS |
| 25 | Still works: the read log's red line | logic.test "the read log line stays as before"; picture hq-backup-13 shows both | PASS |
| 26 | Still works: the outage watch | watch "never an alarm when ... not deployed yet" (404) | PASS |
| 27 | The status address answers with a server error | watch "answers 500 or more": issue with its own words after all tries; one bad try is no alarm | PASS |

PASS 25, NOT PROVEN 1, LIVE LATER 1.

## Finds

1. False alarm after the panel deploy. The switch `WHATSAPP_ALARM: "off"` (deploy/hq/wrangler.jsonc:76) holds back only HQ. GitHub's watch (scripts/watch/outage.mjs:68) reads the panel's address with no switch. The iPhone tests still start tries with random numbers (.github/workflows/ios.yml:1768 and :2512) and never send, and from 24 Dec, 06:00 those count as people. 5 of them with no real message between open the issue "Outage: Verify with WhatsApp not answering". The plan's own live count of 23 Dec had rows of 10 to 19 such tries. So 1.6b must land before the panel deploy, or the watch needs the same hold. Task 2.2 (panel first, before 1.6b) does not say so. Suspected from the code, not seen.
2. The alarm is off after the HQ deploy too, on purpose (deploy/hq/wrangler.jsonc:76). Until that line goes out, no email and no red line comes. tasks.md 2.6 says "HQ deploy" and does not name this step.
3. Small. No test compares the words "3 tries" (row 27) with a count for a full outage; the good case after one bad try is counted (n = 2).

## Task 2.5, first live count (27 Dec 2026, 00:43 IST; numbers only, no person)

- 188 tries are kept (since 24 Dec, 03:21 IST). 161 are our test phones with their own numbers, so they are left out.
- 27 are not marked. 25 of them came before 24 Dec, 12:00 IST: our test phones still used random numbers then.
- Since 24 Dec, 12:00 IST: 2 tries by 2 people (26 Dec, in the hours of 20:00 and 23:00), none with a message.
- The longest row of real people with no message is 2. It is less than 3, so SILENT_PEOPLE stays 5 and COUNT_FROM stays
  28 Dec 2026, 06:00 IST. No false alarm is expected.
- Next count: 29 Dec 2026.

## Task 2.5, second live count (29 Dec 2026, 08:54 IST; numbers only, no person)

- 84 tries are kept. 81 are our test phones with their own numbers, so they are left out.
- Since `COUNT_FROM` (28 Dec 2026, 06:00 IST): 1 try by 1 person, without a message.
- The longest row of real people with no message is 1. It is less than 3, so SILENT_PEOPLE stays 5.
- The status address at the same time: `down: null`, `sure: true`; the newest message came on 28 Dec, 16:26 IST.
- This is the count of a quiet time with few people. A busy day can have a longer row; the alarm needs 5.
