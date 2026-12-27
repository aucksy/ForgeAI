# Verify: invite-iphone-words (R-1193)

CI run 51482600999 on commit 6d5ab1c87, all jobs green, 24 Dec 2026; pictures r1013-hint-english and r1013-hint-hinglish read. PASS = the named test was green in that run, and I read what it asserts.

| Scenario | Proof: test file and test name | Verdict |
|---|---|---|
| English | `apps/dashboard/e2e/r866-uat.spec.mjs` (the whole text, word by word): TestFlight for an iPhone, and no "coming soon" | PASS |
| Hinglish | the same file, the same text in Hinglish | PASS |
| Android stays the same | the same text: "on Android the link gets it from Google Play, and your gym opens by itself after install" | PASS |

Count: 3 PASS, 0 FAIL, 0 NOT PROVEN.

## Live

27 Dec 2026, about 01:31 IST, read only, gym panel 531c6731 of 26 Dec 2026, 22:21 IST (commit d76034db1): "Invite members" of the test gym was read in English: "On an iPhone the link opens TestFlight, Apple’s free app for apps that are not in the App Store yet. They install MettleUp there, then tap your link again." No "coming soon" on the page text.
