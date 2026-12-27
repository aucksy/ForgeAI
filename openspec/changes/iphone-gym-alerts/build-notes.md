# Build notes: iphone-gym-alerts (F444), 24 Dec 2026, after the code review

Not committed. Nothing here is proven on a phone or in CI; the runs below are small local runs, one file at a time.

## Repaired in this pass
- `test/shop/pushTokenIphone.test.ts`: a stray backslash in a `describe` title (in the commit already) kept the whole
  file from loading; one test also left answers behind that reached the next test.
- Leaving the gym with no internet (iPhone): the iPhone stops taking pop-ups at once, as for the switch.
  `pushToken.ts` `stopIphonePopups`, `gymActions.ts` `leaveGym`, `test/shop/leaveIphone.test.ts` (new); design R20, one
  scenario in the spec.
- The notice's line on iPhone pop-ups is now the sentence of design D10 (English); the Hindi line already said the same.
- The data agreement's "Last updated" line names the change and has the day of the notice (25 Dec 2026). Its Version stays
  2026-12-12: a new Version asks each owner to accept again, and decision B says no. The day moves with 5.8.
- `ios-f444-gym-push.yaml`: after "Allow", the row that asks (R16) must be gone.

## Where the date "12 January 2027" stands (a later deploy moves it in each: 5.7)
- `apps/mobile/src/shop/termsReask.ts`, `apps/mobile/test/shop/termsReask.test.ts`
- `docs/legal/privacy.body.html`, `docs/legal/privacy-hi.body.html`, `docs/legal/data-agreement.body.html` (2 places)
- `apps/dashboard/public/privacy.html`, `apps/dashboard/public/data-agreement.html` (built by `scripts/legal_pages.py`)
- `apps/dashboard/src/crm/logic/whatsNew.ts`, `deploy/panel/helpArticles.js` (2 articles)
- this change: `design.md`, `tasks.md`, `build-notes.md`

## Local runs, 24 Dec 2026
The app files ran in a small stand-in for vitest, not vitest itself; CI has the last word.
- App, all green: termsReask 16, joinAgreement 12, termsSheetOnce 35, termsAskIphone 3, pushTokenIphone 14,
  pushTokenAfterTerms 7, r1103NotifyAsk 8, pushPlan 14, noticeAlertWords 8, leaveIphone 3, c6LeavePending 5,
  gymNoticeAsk 23, r1136Alerts 29, feedbackIphone 2, feedback 6, feedbackOnce 3, feedbackMemberKey 2.
- `deploy/hq`: apns 19, push 31, pushWait 9, failedAlerts 13, hq 61, all green (hq with a stand-in for the AI package,
  which is not installed here). `deploy/panel`: helpPages 7, helpArticles 15 green (same stand-in); help 10 of 23: the
  other 13 need the AI package.
- Dashboard: legalPages 9, a62DeviceProof 2, newDots 23, accessWords 9, requestParts 2 green; whatsNew 32 of 33 (the red
  one needs a real screen file). offlineMoneyParts: only its help-page case ran green; 3 cases need real screen files.
  After that whatsNew run its date check also got `termsReask.ts`: read, not run.
- NOT RUN to an end, because other pushes had the laptop: flow_scroll_lint and flow_fault_lint of the 3 ios-f444 flows,
  `PointAllowed` in `test_tap_lint.py`, `test_baseline_matches_the_folder_today` in `test_r874_test_guards.py`. The tap rule
  was read: no new tap by words on a control with a test id.

## Small things left (P3)
- `scripts/ci/tap_lint.py` still allows a tap at "50%, 8%" in `ios-f444-gym-push-page.yaml`, but that flow taps nothing by
  place. The allowance, its test and the count in `test_r874_test_guards.py` can go together.
- When Google refuses a kept pass and then does not answer the request for a new one, the alarm says "refused".
- iPhones sent to together with the first refused token lose that one pop-up (design R17); the app shows the message.
