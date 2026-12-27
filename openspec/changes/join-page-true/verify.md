# Verify: join-page-true (R-1325)

Who and when: a fresh agent that built none of this, 27 Dec 2026, 00:20 to 00:30 IST. Live commit: d76034db1 (gym panel and websites, 26 Dec 2026, 22:21 IST).
In it: 8201534a3, ee99d47f7, e8a870fd2, 31ce0fd6b and d76034db1 itself, all code of this plan. The card also names e5ac31b43: that is a later join with other work, it is NOT live, and it adds only one more test to this plan.
Runs: 51978057883 on d76034db1, all test jobs green. Row 5 also uses 51901782148 on e5ac31b43 (`phoneInbound.js` is the same file in both commits).
PASS = I read what the test asserts, and I saw its pass line in the log. The page tests use a pretend server; the server tests use the real server code. I opened no picture.

Short names: **page** = `apps/dashboard/e2e/selfjoin-uat.spec.mjs`; **server** = `deploy/panel/phoneInbound.test.mjs`; **words** = `apps/dashboard/test/crm/accessWords.test.ts`; **site** = `apps/dashboard/e2e/gyms-site-uat.spec.mjs`.

| # | Scenario (exact title) | Proof | Result |
|---|---|---|---|
| 1 | the good answer is slow | page, "R-1325 ... a slow answer and a lost answer do not stop a verified person ...": one good answer takes 4 seconds, the tick comes, no red line, also after the late answer. The tick comes from the next, quick answer. No test has only slow answers. | PASS |
| 2 | the good answer gets lost | server, "verified: ... then ONE proof, the same one for 2 minutes"; page, the same test as row 1 (first answer never comes) | PASS |
| 3 | an answer never comes | page, the same test: the page asks again and that answer counts. `r658-life-uat.spec.mjs`, "L4 left open 10 minutes: one ask every 2.5 seconds ..." | PASS |
| 4 | two questions at the same moment | server, "R-1325: two questions at the same moment get one and the same proof" | PASS |
| 5 | a stranger with the same number | server, "two starts for one number: ..." (live commit), and "R-1325 negative: the proof comes again only to the one who holds the id ..." (run 51901782148) | PASS |
| 6 | more than 2 minutes later | server, "verified: ...": no proof, and the box is empty | PASS |
| 7 | back from WhatsApp after the 10 minutes | The page half is green: page, "R-1325 ... back from WhatsApp after the 10 minutes ..." and "... the phone loaded the page again ...". In both, the pretend server always gives the proof. Missing: a server test that asks after the end of the code and gets the proof. | NOT PROVEN |
| 8 | nobody comes back | server, "R-1325: a verified number that nobody comes back for is emptied ...": 10 + 5 + at most 10 minutes. `phoneInboundTimer.test.mjs`: the 10-minute timer runs this job | PASS |
| 9 | WhatsApp is in front | page, "R-1325 ... back from WhatsApp after the 10 minutes ...": no question in 9 seconds, one question at once when back | PASS |
| 10 | too many tries for one number | page, "R-1325 ... too many tries ..." (both languages, exact words); server, "each address has its own tries" (the 4th try is refused, also for joining). See "Words of the spec". | PASS |
| 11 | the verification has ended | page, "R-1325 ... when the proof has ended ...": Next and Back, the words, the new verification | PASS |
| 12 | no plan and no free trial | page, "R-1325 ... a gym with no plan and no free trial ..." | PASS |
| 13 | the link preview of such a gym | `deploy/panel/switches.test.mjs`, "R-1113 slice 0: ..." (it holds the preview line for a gym with nothing to pick) | PASS |
| 14 | only a free trial | page, the same test as row 12, last part: the form is there | PASS |
| 15 | still works: the 3 steps | page, "R-513 page ...", 4 looks: phone and computer, English and Hindi, one form sent | PASS |
| 16 | still works: pay online, free trial, photo, many plans | `joinpay-uat` "R-528 page ..." (5), `jointrial-uat` "F210 page ..." (6), `r950-join-uat` "the photo ...", `r999-plans-uat` "R997-2 ..." (3) | PASS |
| 17 | still works: number verified in the member app | `r950-join-uat`, "from the app: number verified and locked ..." | PASS |
| 18 | still works: message from the wrong number, a message with no code | page, "... a message from the wrong number ..." and "R-1325 ... a message without the code ..."; server, "wrong number ..." and "a changed message ..." | PASS |
| 19 | still works: paused gym, wrong code, already a member, already sent | page, "... a paused gym, and a wrong code", "... already a member here ...", "... a reload half-way ..." (sent, then loaded again) | PASS |
| 20 | still works: Forgot PIN, new gym, member app | `whatsapp-verify-uat` (5 tests); server, "R-458: purpose "member" ..."; member app: `findGymAsk`, `keptProof`, `r974OneCheckPerTap`, `r972VerifyGaps`, `r1057SignIn` (logic tests, no phone screen in this run) | PASS |
| 21 | where the data is kept | words, "the owner page: the main copy is in India ..." (English and Hindi); site, "G5 ... owner-data" | PASS |
| 22 | a member reads about the saved workouts | words, "the member page: saved in the account, and no Google Drive"; site, "G5 ... member-tick" | PASS |
| 23 | a visitor on an iPhone | words, "the member page: an iPhone visitor gets TestFlight ..."; site, "G6 ..." (link, both languages; an Android phone does not see the note) | PASS |
| 24 | a new phone | site, "G5 ... member-saved"; words, "the member page: ..." | PASS |
| 25 | still works: the website in both languages | site, "G5 ..." (3) and "G6 ...": Hindi lines, no sideways scroll at 360 | PASS |
| 26 | still works: the demo form | `landing-lead.spec.mjs`, L1 to L6: sent, thanked, and in the HQ list | PASS |

Count: 25 PASS, 1 NOT PROVEN.

## Live

27 Dec 2026, 00:24 IST, public pages, read only:
- Join page of the test gym: it opens, and it holds the new "Wait an hour" words in English and Hindi, and "Please verify your number with WhatsApp again." Its link preview names the free trial, as this gym has one.
- mettleup.fit: the TestFlight words stand there two times, "Saved in your MettleUp account" and "Sign in again on a new phone" are there, and Google Drive is not named.
- The owner page: Mumbai, many countries, 7 days, in English and Hindi.
- The privacy notice opens and has the 30 minutes.

These reads show the words, not the behaviour. Nobody did a real WhatsApp verification.

## Not proven / not seen

- Row 7: closed by the plan verify-late-answer (R-1329): its server test "back after 16 minutes, and the 10-minute job ran just before: the proof comes". It is not on main yet. What was missing: the message comes in time, the question comes after the 10 minutes and before 15, the proof comes. I tried exactly this one time on the laptop with the live server code (code end + 4 min 59 s): the proof came. That is a good sign, but it is no cloud test.
- Row 1: a line where every answer takes 4 seconds is not tested.
- A live gym with no plan and no free trial was not looked at.

## Words of the spec

Row 10 says "a 4th verification of one number within an hour". The limit counts a number together with the internet address (R-1188). From another network the 4th try is taken. The sentence was true only on one network. It is repaired in the spec (27 Dec 2026).
