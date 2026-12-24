# Verify: hq-rings-the-app (R-1245)

Fresh verifier, 24 Dec 2026, on commit 0bdc680be. Each named test was opened and read. Nothing of this plan is live yet. In all tests Google, the push companies and the email are stand-ins: they prove what HQ sends, never what a phone shows.

Short names for the proof:

- **CI** = CI run 51563104224 on commit e0d8e6ed2, 24 Dec 2026, green (panel, check, database, mobile, journeys 3 of 3). Run 51563104266 is the land robot's own run of the same commit; it holds no tests. The names of the tests below were looked up in the log of 51563104224.
- **app** = deploy/hq/appPhone.test.mjs: the real doors of HQ, the real sender, the panel's real tables.
- **browsers** = deploy/hq/alarmPhones.test.mjs, with HQ's real service worker.
- **card** = apps/dashboard/e2e/hq-system-uat.spec.mjs, tests "R-1245" and "R-1238": the card in a real browser, light and dark; HQ's server is a stand-in.


## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | an alarm with a phone added | Server part proven: app "the phone is added" (email and app, title "MettleUp HQ", one short sentence) and "the worst alarm" (browsers and app in one alarm). File: deploy/hq/appPhone.test.mjs. Missing: his real phone shows it | LIVE LATER |
| 2 | no phone added | browsers "an alarm goes to the email and to each saved device"; app: with no phone nothing is asked of the app. Files: deploy/hq/alarmPhones.test.mjs, deploy/hq/appPhone.test.mjs | PASS |
| 3 | only the phone app takes the alarm | app "only the phone app takes the alarm": told, so it does not come again; browsers "the email is refused": the kept email goes at a later check. Files: deploy/hq/appPhone.test.mjs, deploy/hq/alarmPhones.test.mjs | PASS |
| 4 | a tap on the alert | Server part proven: the message holds no page to open (app, and deploy/hq/push.test.mjs "R-1245"). Missing: a tap on his real phone, with the app closed, in the background and in front | LIVE LATER |
| 5 | a guess by night on the phone | deploy/hq/whatsappAlarm.test.mjs "by night ... is an email only" (00:35 rings nothing, by day it rings); app "a quiet alarm rings no phone app". The hours 10 pm to 8 am are the shared rule of deploy/hq/needsMail.test.mjs "at night none" | PASS |
| 6 | the phone is added | app "the phone is added": saved only after his yes, the message is done and its address is empty; card "he adds his phone". Files: deploy/hq/appPhone.test.mjs, apps/dashboard/e2e/hq-system-uat.spec.mjs | PASS |
| 7 | no message yet | card "he adds his phone": the words and "Look again"; app "the list": 11 minutes old is not in it. Files: apps/dashboard/e2e/hq-system-uat.spec.mjs, deploy/hq/appPhone.test.mjs | PASS |
| 8 | a member writes at the same time | app "a member writes at the same time": still open, with its address; deploy/hq/hq.test.mjs "Feedback shows the AI answer": a reply goes to the address of its message. File: deploy/hq/appPhone.test.mjs | PASS |
| 9 | the page is loaded again before his answer | app: after the test nothing is saved and the message is open with its address, so the list still has it; card "his Yes was saved but the answer was lost": a second tap shows "on". Files: deploy/hq/appPhone.test.mjs, apps/dashboard/e2e/hq-system-uat.spec.mjs | PASS |
| 10 | a phone that sent no address | card "the phone sent no address"; app "no address, an old message": nothing is saved. Files: apps/dashboard/e2e/hq-system-uat.spec.mjs, deploy/hq/appPhone.test.mjs | PASS |
| 11 | the test did not go out | card "Google does not take the test": no question, "Try again in a minute"; app: "retry", nothing saved. Files: apps/dashboard/e2e/hq-system-uat.spec.mjs, deploy/hq/appPhone.test.mjs | PASS |
| 12 | the test did not show | card "the test did not show": no yes is sent, the phone setting is named, the test goes again. File: apps/dashboard/e2e/hq-system-uat.spec.mjs | PASS |
| 13 | the app was deleted | app "the app was deleted": dead, and nothing is sent there again; card "the app was deleted": the words and "Add my phone" as in the state with no phone (read). Files: deploy/hq/appPhone.test.mjs, apps/dashboard/e2e/hq-system-uat.spec.mjs | PASS |
| 14 | a browser that took nothing for a long time | apps/hq/test/logic.test.mjs "Alerts are on only when an alert was taken in the last 7 days" (6 days yes, 8 days no); card "nobody knows if this browser is reached": "Send me a test" is there. File: apps/dashboard/e2e/hq-system-uat.spec.mjs | PASS |
| 15 | a test by hand | Server part proven: app "Send me a test" (the browser in his hand first, each way counted, no email) and apps/hq/test/logic.test.mjs (never "rang"); card. Files: deploy/hq/appPhone.test.mjs, apps/dashboard/e2e/hq-system-uat.spec.mjs. Missing: the test shows on his real phone | LIVE LATER |
| 16 | signed out of all devices, the phone app too | app "Take this phone off and Sign out of all devices": no alarm after it, also when an alarm writes late or the store gives an old copy. File: deploy/hq/appPhone.test.mjs | PASS |
| 17 | a phone that was set up again and again | browsers "3 old addresses of one phone are newer than the laptop". File: deploy/hq/alarmPhones.test.mjs | PASS |
| 18 | a browser with a new address | card "a browser with a new address tells HQ its old one"; browsers "a browser with a new address": the old one leaves. Files: apps/dashboard/e2e/hq-system-uat.spec.mjs, deploy/hq/alarmPhones.test.mjs | PASS |
| 19 | each alarm has short words | deploy/hq/outageAlarm.test.mjs (every mix of the 5 parts), deploy/hq/needsMail.test.mjs (every mix of lines), deploy/hq/whatsappAlarm.test.mjs (each fault): 120 letters at most; browsers "the alert: always the same title". File: deploy/hq/alarmPhones.test.mjs | PASS |
| 20 | still works: alarm emails keep their words | The whole subject and text are compared: deploy/hq/outageAlarm.test.mjs "the words", deploy/hq/needsMail.test.mjs "a gym asks for help", deploy/hq/whatsappAlarm.test.mjs "the words of each fault"; app: the email keeps its own words | PASS |
| 21 | still works: pop-ups of that minute | The calls of an alarm are taken off the pop-ups: deploy/hq/outageAlarm.test.mjs, deploy/hq/needsMail.test.mjs, deploy/hq/whatsappAlarm.test.mjs "R-1245: the pop-ups of this minute"; app "the worst alarm" uses exactly 8 calls; deploy/hq/push.test.mjs "stays inside the free plan" says that some are left for the next minute. Worst minute by these numbers: 48 of 50 (counted by me; no test runs one whole worst minute) | PASS |
| 22 | still works: a help question and its reply | deploy/hq/hq.test.mjs "Feedback shows the AI answer ... pops up once" and deploy/hq/push.test.mjs "a help reply pop-up opens Help and feedback" | PASS |
| 23 | still works: sign out everywhere | deploy/hq/signOutAll.test.mjs, all tests: every sign-in ends, also "R-1238 ... the tap forgets it" | PASS |
| 24 | still works: a gym message on the phone | No file of the member app changed. deploy/hq/push.test.mjs "a message is data-only": the same words and the inbox as page; apps/mobile/test/shop/noticePush.test.ts and apps/mobile/test/shop/pushPlan.test.ts | PASS |
| 25 | a seventh browser | browsers "a new device is saved ... the newest 6 stay": the one used longest ago leaves. File: deploy/hq/alarmPhones.test.mjs | PASS |
| 26 | a tap in the browser | browsers "a tap opens Needs you: in the open window, or in a new one"; card "R-1238: a tap on an alert". Files: deploy/hq/alarmPhones.test.mjs, apps/dashboard/e2e/hq-system-uat.spec.mjs | PASS |

23 PASS, 0 NOT PROVEN, 3 LIVE LATER.

## Live later (his real phone, task 2.1)

| Row | Look |
|---|---|
| 1 | An alarm shows on the phone, with a ring, under the title "MettleUp HQ" |
| 4 | A tap opens the app and no page, with the app closed, in the background and in front |
| 15 | "Send me a test" from the laptop shows on the phone |
