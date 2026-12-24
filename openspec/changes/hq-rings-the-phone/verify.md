# Verify: hq-rings-the-phone (R-1238)

Fresh verifier (did not build it), 24 Dec 2026, 07:50 to 07:55 India time, on commit a1c6e3f30. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51485305965, commit 02765c2a0. Only docs/qa/fix-me.json differs from a1c6e3f30. All jobs are green. One browser test needed a second try (R861-2, not part of this change).
- **phones** = deploy/hq/alarmPhones.test.mjs (push companies and mail are made up, the encryption is real).
- **browser** = apps/dashboard/e2e/hq-system-uat.spec.mjs (the real HQ page; the browser's push part is made up). Pictures hq-system-r1238-2, -3, -4 and -6 were looked at.
- **own run** = a small script of the verifier, run on 24 Dec 2026 against the real code. It is not in the repo.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | HQ is closed and somebody waits | needsMail.test "R-1238: the phone rings beside the email"; phones "HQ closed: the pop-up shows the alarm" | PASS |
| 2 | The email is refused | phones "the email is refused"; outageAlarm.test "R-1238: an outage rings the phone" | PASS |
| 3 | Both fail | phones "both fail" | PASS |
| 4 | A device that is gone | phones "a device that removed HQ (410)"; own run: the other device took the alarm | PASS |
| 5 | Still works: no device | phones "still works: no device saved, no store, or no key" | PASS |
| 6 | Alerts turned on | phones "a new device is saved and rings at once"; browser "one tap turns alerts on"; picture 2 | PASS |
| 7 | Alerts were on before | browser "one tap ..." (opened again, no tap); phones "the same one again writes and rings nothing"; picture 3 | PASS |
| 8 | The browser cannot do it | browser "the push company refuses" and its two sisters; phones "a new device that cannot ring"; picture 4 | PASS |
| 9 | Something that is no browser address | phones "only a real browser subscription"; signOutAll.test "R-1238" (answer 400, nothing saved) | PASS |
| 10 | A fourth device | phones "the newest 3 stay" | PASS |
| 11 | Signed out of all devices | signOutAll.test "R-1238"; phones "forgets every device" and "a lost phone" | PASS |
| 12 | The normal sign-out | browser "the normal Sign out" (the browser ends its address); phones "410" (that address then leaves the list) | PASS |
| 13 | Two devices at the same time | phones "two devices that join at the same time" | PASS |
| 14 | A tap | phones "a tap opens Needs you"; browser "a tap on an alert". See finds 1 | PASS |
| 15 | Something is down | outageAlarm.test "HQ shows what is down"; browser "our website is down" (System and Needs you; one banner for all pages); picture 6. See finds 2 | PASS |
| 16 | A second alarm | phones "HQ closed": the order to sound again is set. Only a real device can sound | LIVE LATER |
| 17 | A guess by night | whatsappAlarm.test "R-1238" at 00:35: one email, no ring | PASS |
| 18 | An alert that cannot be read | phones "HQ closed": "MettleUp HQ: needs you" | PASS |
| 19 | System says the truth | browser "one tap ..." reads the start of the sentence; the picture of System shows it whole | PASS |

## Live later

| Look | What it proves |
|---|---|
| Task 2.1: HQ closed, two TEST alerts on his phone | A real push company takes our alerts (rows 1 and 6) |
| The second TEST alert, the first one unread | Row 16. The two TEST alerts have different names, so they may stand side by side; then send the same alarm twice |

## Finds

1. Low. apps/hq/public/app.js:1456: a tap on an alert does not open "Needs you" when a field on the open page was changed and saved already, or when the search box of Gyms has a word in it. The page takes that for a half-typed reply. He sees HQ come to the front on the old page. The red number is there. Found by reading the code. Smallest fix: skip the search box, and forget saved fields.
2. Low. apps/hq/public/logic.js:760: the outage line in "Needs you" leads to "Needs you" itself. The page says "Tap one to open it", and the tap does nothing. Smallest fix: lead to "#system", where the card "Errors and outages" is.

## Counts

19 scenarios: 18 PASS, 0 NOT PROVEN, 1 LIVE LATER (16).
