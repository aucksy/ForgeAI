# Design: exact words in the agreement, the terms and the notice (R-1252)

Source of the words: `docs/legal/data-agreement.body.html`, `terms.body.html`, `privacy.body.html`, `privacy-hi.body.html`. `scripts/legal_pages.py` writes `apps/dashboard/public/data-agreement.html`, `terms.html` and `privacy.html` from them. `docs/legal/data-flows.json` is the list of where data goes.

Source of truth for the version: `TERMS_VERSION` in `apps/dashboard/src/crm/auth/terms.ts`. The server's list is `_terms_versions()`. What a gym accepted is in `gym_terms_acceptance`. The admin app reads it when it opens (`TermsGate.tsx`) and waits at most 4 seconds.

## Decisions
1. **One version, 2026-12-24, for the terms and the agreement.** The server refuses a date later than today in India, so the date is the day the words were written, also when they go live later.
2. **Database file 0200.** It adds the date to the server's list. It must be live before the panel; else owners cannot accept. The deploy check of R-1242 (`scripts/ci/card_check.py`) refuses the panel until `docs/release/live-db.json` names 0200. So this change lands when 0200 can go live soon after. 0199 stays free for the parked part of R-1250.
3. **The words name the work on our servers and its four reasons**, and say that it is not in the list in the admin app. No list is promised.
4. **The window is described as it is today:** it is opened in Help and feedback; the reasons are the five that HQ offers; the alert is live (0179). "The main other steps" are listed, because some small steps have no line of their own.
5. **The download names its records** (`apps/dashboard/src/crm/logic/gymExport.ts`). A test ties the names to the file. If it fails, we send these within 7 days, as before. The rest comes on request within 30 days, after a call to the gym's number. The hand routine is `docs/launch/send-a-gym-its-records.md`. The button says "Download main records", and the second file is named "(for other software)".
6. **Members are not asked again.** The date "Last updated: 21 Dec 2026" of the notice is the version that members tick (`TERMS_AGREED_VERSION`). It stays. A dated line, 24 December 2026, lists the smaller changes, and section 13 says what the two dates mean. The member app needs no release. **Since the watch notice of 25 December 2026** (F378) the top date is 25 December and the tick stays 21 December: `docs/legal/no-tick-needed.json` allows that for the exact words. The dated line is now one line of 27 December 2026 for R-1244 and R-1252, and that file holds the new fingerprints.
7. **The existing sentence about reading the backup copy stays** in the notice, word for word.
8. **The short notice that gyms copy for their members stays.** A change of only that notice asks nobody to accept again.
9. **A person under 18.** The app deletes the account and what it shares with the gym (`gym_member_under18_delete`, 0167). It sends the gym no alert, so the notice says that. When we learn it in another way, we delete by hand and tell the gym. The gym needs the consent of a parent or lawful guardian, in a way that it can prove.
10. **After a gym is deleted** we keep what section 9 names. Its line about payments to MettleUp needs R-1254, so R-1254 goes live first or together.
11. **Switched-off features are not named** as things that MettleUp does.
12. **Android and iPhone:** no difference; these are web pages. Pop-ups from a gym reach Android only, so the agreement says "Android phones".
13. **One constant for the version.** `TERMS_VERSION` in `terms.ts`; the tests and the browser tests read it from there. The first text of `updatedTermsWords`, beside it, is the sentence of the card; a later version gets the general words until it is written. The pages and the server's list cannot read the constant; tests go red when they differ. tasks.md, part 3, lists each place.
14. **The card "MettleUp access" of the admin app (R-1250, `ForgeAccessCard.tsx`)** needs the same words about what the support pages show without a window: "sees only the owners' names and numbers and your gym's totals". That edit belongs to R-1250.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| The version date | a new gym is created with the tick | still works: a new gym is created with the tick | `apps/dashboard/e2e/terms.spec.mjs` J70 |
| The version date | the desk signs in and is never asked | still works: the desk signs in and is never asked | `apps/dashboard/e2e/terms.spec.mjs` J71b |
| The version date | an offline desk opens | still works: an offline desk opens | `apps/dashboard/e2e/terms.spec.mjs` J73 |
| The list of versions on the server | an older admin app accepts its own version | still works: an older admin app accepts its own version | `supabase/tests/0157_terms_version.sql`, `supabase/tests/0200_terms_version.sql` |
| The privacy notice | the member app does not ask for a new tick | still works: the member app does not ask for a new tick | `apps/mobile/test/shop/termsReask.test.ts` |
| The legal pages | each legal page opens from its link | still works: each legal page opens from its link | `apps/dashboard/test/crm/legalPages.test.ts`, `apps/dashboard/e2e/gyms-site-uat.spec.mjs` G4 |
| The help article about Settings | the help box answers about Settings | still works: the help box answers about Settings | `deploy/panel/helpArticles.test.mjs` |
| The download button and its second file name | an owner downloads the records | still works: an owner downloads the records | `apps/dashboard/e2e/gymdata.spec.mjs` J31a, `apps/dashboard/test/crm/gymExport.test.ts` |
| The delete sheet in Settings | an owner asks us to delete the gym | still works: an owner asks us to delete the gym | `apps/dashboard/e2e/gymdata.spec.mjs` J31b |

## Who sees what

| Who | Sees |
|---|---|
| Owner who accepted an earlier version | the card "Before you go on" once, with what the new version is about; then the admin app as before |
| Owner of a new gym | the same tick box at "Create my gym"; the new version is kept |
| Second owner, or another branch of the same business | nothing more, after one owner accepted |
| Owner without internet | the admin app opens; the card comes the next time it opens with internet |
| Desk staff, trainer | no card; their work goes on, also before the owner accepted |
| Demo gym, gym in one browser only | no card |
| Member | no question in the app; the notice has the new words for gyms |
| HQ | no new screen |

## Other side

| One side | The other side | How told, how fast |
|---|---|---|
| MettleUp puts the new version live | every owner is asked once | the card, the next time the owner opens the admin app; and one line in "What's new" |
| An owner accepts | the gym's record holds the version, the name and the time | at once; Settings, "Sign-in & data" shows the date and version |
| An owner asks for records that the download does not hold | MettleUp calls the gym's number, then sends them | within 30 days, to the address that the owner confirms on the call |
| A member confirms in the app that they are under 18 | the gym is not told by the app; the notice says so | none |
| An owner asks for a call | HQ shows it first in "Needs you" | as today |
