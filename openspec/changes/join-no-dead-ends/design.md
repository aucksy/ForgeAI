# Design

Read at 9d3bb1607 plus R-1140 and R-1296. Paths are under apps/mobile/src/. The same code runs on Android and iPhone.

## Impact map

| Touched part | Also used by | Check |
|---|---|---|
| D1 sign-in page (SignFirst, WelcomeScreen) | gym link sign-in, phone number sign-in, restore from backup | still works: gym link sign-in opens the join page at once; phone number sign-in opens a found gym straight away; restore from backup opens the app |
| D2 setup line and name | Verify later, returning member | still works: Verify later never joins; a returning member keeps her name |
| D3 "Not your gym?" | held join | still works: the held join, its check and the code go |
| D4 start of the verify | join on its way | still works: a join on its way is never stopped |
| D5 offline line | refusal words | still works: refusal words stay |
| D6 gym server answers | retry rules, check-in, gym messages | still works: the retry rules read the same kind; check-in says offline when the phone is offline; gym messages keep the last list |
| D7 proof and wait of Find my gym | Connect your gym, verify pop-up, sign-out, erase, Leave gym | still works: Connect your gym and the verify pop-up find her gym; after sign-out, erase or Leave gym nothing of the first person stays |
| D7 new storage key | phone backup list | still works: phone backup list test |
| D8 waiting page and words | join verify page, number sign-in, wrong number | still works: join verify page and number sign-in show "Start again"; after a wrong number the code stays |
| D8 limit words | phone backup in Settings | still works: phone backup in Settings has the same words without the front desk |
| D8 scanner words | check-in scanner | still works: the check-in scanner keeps its words |
| D9 icon offer | notification question | still works: the notification question comes on a main page |

Panel, HQ, watch and website: not touched. No server call has a new name or field.

## Who sees what

| State | Sees |
|---|---|
| New, no gym link, good internet | "Signing you in", then the setup questions, with no jump back |
| New, slow internet | the same, longer; "Try again" when the copy did not come |
| Returning, was in a gym | "Welcome back" with her gym or the number form |
| Returning, no gym | the app or the setup questions, as before |
| Offline | the offline start, as before; the red line goes when the internet is back |
| In a gym already | no change on the join pages; check-in words true for a slow server |
| Under 18 | the same pages; the sharing rules do not change |
| Signed in as another person | the refusal of R-1296; no kept number of the first person shows |

## Other side

| Act of the member | Panel shows | How fast |
|---|---|---|
| Verify with WhatsApp, join, "Add me to the list" | as before: nothing new is sent | as before |
| Number shared by two members | nothing new; the member is told to ask the desk | she tells the desk |

## D1. The sign-in page waits (F370)
`onboarding/signFirst.ts` `accountCounts({account, passed, running, gymCode})` = passed, or account and (gymCode or not running). `SignFirst.tsx` calls `onRunning(true)` when the sign-in starts and `onRunning(false)` when it ends with no account or opens the app; "Try again" keeps it true. `WelcomeScreen.tsx` ends it at onDone and onPhone, and the steps wait while another view (phone number, gym, backup) is in front. After 15 seconds with a known account the page says that it looks for the saved workouts; each call ends by itself after 20 seconds. An error after the account is known is "Try again" with "Continue without waiting" (`signedIn` in the answer), also offline. The page lets go when it goes away. An app that was closed before the workouts came opens on "Try again" (`owedCopyWay`; Google and Apple accounts). The setup steps start only through `stepsNow`, so a gym code that came meanwhile wins, and a late answer never starts them a second time.

**Weak signal (hunt 3, L1 and L2).** "Try again" on the slow card starts the 15 s again while the first sign-in runs (`countAgain`). `endsSignIn` in cloud/address.ts ends the sign-in request (Google, Apple, WhatsApp) after 30 s and the save of Apple's name after 10 s, also when only the text of the answer hangs; no other request changes. Apple gives the name one time, so `appleSignIn.ts` keeps it before the request. The late answer reads the draft of that moment, so a typed name stays; `onDone` starts no setup step. A 429 on `/auth/v1/` was not done by the server, so `routedFetch` asks it one time more at the own address of Supabase (10 s at most); no other request is sent twice.

## D2. True setup line and the typed name (J1)
`phoneSignIn.ts` `finishSetupNote`: null with no gym. `joinQuiet.ts` `laterFirstName`: held, typed, start name. The start name falls back to the account's name.

## D3. "Not your gym?" (J3)
It opens the view `gym` in each build. New button "Continue without a gym" there, only when she is signed in: it clears any code, also a lookup that still runs. Back opens her gym's join page again, with her typed name. In welcome-back mode the button opens the app from her saved profile, with no gym and no line about one.

## D4. A second gym (J5)
`joinQuiet.ts` `otherGymWaits`: waiting or taken, held for another code, nothing joined. `startJoinVerify` then drops the first check, keeps the typed number and starts its own.

## D5. The offline line (B13)
`shop/offlineLine.ts` knows the offline lines of the join pages; `shop/useBackOnline.ts` clears one when the internet is back. Used by the join form, the number sign-in, the verify page, the switch-gym page (it asks again) and Find my gym.

## D6. The true reason (F475)
`gymApi.ts` marks an error `answered` when a server did reply; only word functions read it. `apiFindGyms`, `apiPhoneSignIn` and `startCheck` give SLOW for a slow or stopped answer. The kind that the retry rules read never changes. The number check before a search says OFFLINE or SLOW by the phone's own network state. A 503 with TRY_AGAIN is "That did not work". After a refused search the words name the button of the form: "Verify with WhatsApp".

## D7. One WhatsApp is enough (K1, J2)
`findGymApi.ts` `afterFailedSearch` keeps a good proof in memory; `proofForSearch` gives it to the next tap for the same number. It goes on BAD_PROOF, TOO_MANY and a taken number. `shop/findGymCheck.ts` keeps the running check (id, number, first name, account; never the proof) in `forgeai-find-gym-check`, until it ends.

The same on "Welcome back" (`gymFirstApi.startBackFind`, `onBackProof`) and on the phone number page (`WelcomePhone.tsx`): `afterFailedSearch` keeps the proof, `proofForSearch` uses it at the next tap. `joinAtStart.ts` opens "Find your gym" again when its saved check still runs.

## D8. An ended code (row 8) and the words (K2, K3, J4)
`shop/checkEnded.ts`: expired or too many = no code and no "Open WhatsApp". Words of K2, K3 and J4 are in `findGym.ts` and `verifiedNote.ts`.

## D9. The icon offer (K5)
`iconOfferMayShow(segments)` = the first part is `(tabs)`. The gym link is still noted on every page.
