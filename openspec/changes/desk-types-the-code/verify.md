# Verify: desk-types-the-code (R-1403), server, database and gym panel

- Date: 28 Dec 2026, 20:58 IST. Commit read: 88b4e31ed.
- Who: a fresh reader who built nothing of this. Part 4 (the member app) is on another branch and is not judged here.
- Cloud runs, as named by the main chat (the reader could not open them): 52278926273 (whole run on 515fccd51, all jobs green but the list test 0179), 52283634564 (all database tests on 3789549d2, green), quick checks 52275045054 and 52277736147.
- Run by the reader: `node --test deploy/panel/deskCode.test.mjs` on 88b4e31ed, 25 of 25 green, on the laptop.
- **[L]** = proven only by 2d37b20d6 (silence counts from 3 networks): laptop only, the landing run repeats it.
- Pictures: folder `build2`, the real built panel with made-up answers of the server. Each picture named here was opened.

Short names: **desk** = `deploy/panel/deskCode.test.mjs`; **watch** = `deploy/panel/whatsappStatus.test.mjs`; **inbound** = `deploy/panel/phoneInbound.test.mjs`; **db** = `supabase/tests/0227_desk_code.sql` (label of the line); **browser** = `apps/dashboard/e2e/desk-code-uat.spec.mjs`; **unit** = `apps/dashboard/test/crm/deskCode.test.ts`.

Result of the reader: 42 scenarios. PASS 19, PARTLY 9, FAIL 0, WAITS FOR LIVE 4, NOT IN THIS LANDING 10.

**[R]** = repaired after the reader by the builder (28 Dec 2026, evening), not read again by the reader. Database lines: run 52329287527 (red without 0227, then 96 of 96, and every other database test green). With these: PASS 23, PARTLY 5, WAITS FOR LIVE 4, NOT IN THIS LANDING 10.

## Scenarios

| Scenario | Result | Evidence |
|---|---|---|
| **A new member verifies with one WhatsApp message** | | |
| still works: a member verifies with WhatsApp | WAITS FOR LIVE | Server: inbound "R-458: purpose "member"..." gives the member's proof. No card: browser "closed, open, each answer..." (no card while closed). Missing: the app goes on within 5 seconds |
| still works: verify later | NOT IN THIS LANDING | A screen of the app |
| still works: another number, a changed message, five wrong messages | PASS | inbound "wrong number: ... 5 wrong = too many", "a changed message from the typed number...", "reply (owner 8 Nov 2026)...", "R-1373 reply...": the state and the answer in WhatsApp. These tests are unchanged, and no R-1403 commit touches the app |
| **The door is closed until WhatsApp is really down** | | |
| as built | PASS | desk "off: no word in the switches...", "off, and WhatsApp is really down...", "as built the setting is off"; browser: no card while closed |
| WhatsApp stops | PASS [R] | The three causes: desk "auto: open when Meta says...", "auto: open when 5 people waited 10 minutes..." [L], "auto: silence on 1 or 2 networks..." [L], "auto: open when Meta refuses our key...". The panel: browser "it opens on "Refresh" and when Today opens 5 minutes later...". 75 minutes: `gymPagesOpen.test.ts` "a page that stays in view...", with another word of the same answer. The reader's point: within 5 minutes of the last answer Today does not ask again. The scenario now says it, as design.md and the browser test do |
| a desk's yes is not a WhatsApp message | PASS | watch "silent, and one member is verified at the desk: still silent" (the time of the last message stays too); desk "auto: open when 5 people waited... it stays open after a desk's yes" [L]; `deploy/hq/whatsappAlarm.test.mjs` "after "silent": a quiet gym is not "works again"..." |
| our own setting is missing | PASS | desk "auto: a missing setting of ours keeps it closed..." |
| WhatsApp is back | PASS | desk "auto: open when Meta says... and 30 minutes after it" (then the answer is OFF); unit "opens and closes with the answer..."; browser "it opens on "Refresh"...": "WhatsApp works again.", and the card goes. The 30 minutes are tested after "not connected" only |
| a short fault of our own database | PASS | desk "...a short fault of the database changes nothing": open stays open, closed stays closed |
| **The desk confirms a member who stands there** | | |
| new member, on the list | WAITS FOR LIVE | Server and database: desk "number and code belong together..."; db 3yes, 5linked, 5row, 4number question (signed in). Card: browser "Priya Shah is verified"; picture `card-phone-dark-08-verified`. Missing: a real app goes on within 5 seconds, signed in and not (task 5.3) |
| not on the list | PASS | db 2not on the list, 2archived; desk "every word of the gym server reaches the card..." (her try still waits); browser: "Add member" has the number, number and code stand there again after saving. Pictures `card-phone-light-07`, `card-computer-dark-07` |
| wrong or ended code, or another number | PASS | desk "a wrong code does not verify, and the live code still works", "an ended code..."; browser: the boxes keep both. Picture `card-phone-light-04-no-match` |
| two people on one number | PASS | db 2two people, 3person, 5tapped person (her app has the record of the tapped person); desk "two people on one number..."; browser: names, "Back", the tapped person is sent. Pictures `card-phone-dark-06`, `card-computer-light-06`, `keys-computer-dark-1-same-name`. With three people the sentence still says "Two members" (accepted in tasks.md) |
| a plan that ended more than 12 months ago | PASS | db 2old; browser: "Open member" shows. Picture `card-phone-light-05-old-plan` |
| a code from another page of the app | PARTLY | Next version: desk "the page of the app..." (WRONG_PAGE); browser: its words. Old app: db 4find, 4sign in, 4account open, 4account link: refused. Missing: the old app's own error with "Try again" on a phone |
| too many tries | PASS | desk "10 wrong codes in one hour: that gym waits, another gym does not"; browser: the words with the next step |
| too many members in a short time | PASS | db 7fourth in the hour, 7next of the day; desk "every word..." (her try still waits); browser: the words |
| nobody signed in | PASS | desk "nobody signed in, an old key, a paused gym: said before the code is looked at"; db 1nobody, 1ended, 2nobody; browser: the sign-in page opens |
| the number is in use in the app already | PASS | db 2in use, list; 2in use, account; 2nothing kept; browser: the words. Picture `card-phone-dark-04-in-use` |
| a staff person who is a trainer too | PARTLY | Database: db 1trainer tick, 2new on the list (Tarun has the tick and confirms). Card for staff without the tick: browser "the front desk has the card too, in Hinglish..."; picture `staff-phone-dark-1`. Missing: the card on Today of a person with the tick |
| paused gym | PASS [R] | The server refuses: desk "nobody signed in...", db 1paused, 2paused; browser: the card says "MettleUp has paused this gym". As built the card can show, says that the gym is paused and confirms nothing; the scenario now says it. It hides only while something saved without internet waits because of the pause: read in the code (`DeskCodeCard.tsx`, `data/cloud.ts` `blocked`), no test. A try of the builder (quick check 52330262521, red) showed that a refused save with internet does not hide it |
| slow network and double tap | PASS | desk "a lost answer, a double tap, two desks: one yes, and all say it" (also 1 minute later), "it stopped half-way..."; browser "keyboard only...": busy button, one question goes out |
| no internet at the desk | PASS | browser "no internet: the button waits and says so...": nothing is sent, also not after the internet is back. Picture `offline-phone-dark-1` ("Needs internet") |
| two desks | PASS | desk "a lost answer, a double tap, two desks..."; db 3again, 3one row |
| **The desk's confirmation counts for that gym only** | | |
| her app joins another gym with it | PARTLY | db 4other gym, 4still nobody: gym B does not link her. Missing: the words of the app (its own branch) |
| every other use | PASS [R] | db part 4: twelve calls refuse it, and 4who knows it: only the planned functions know this kind of yes. The twelfth is today's call for a new PIN, "4new pin, ask" |
| still works: every use of a number verified with WhatsApp | PASS | db part 6; `0068` parts 3, 7 and 8 (find, join, link); `0950` parts 2 to 8 (request to the desk); `0143` part 1 (backup with a number); `0193` part 10 (new PIN) |
| the desk takes her off the list right after the yes | PARTLY | db 5off the list: "not on the list". Missing: the words of the app; db "5off the list, find" and "5off the list, still nobody" [R]: the yes opens nothing else after this answer |
| her backup | WAITS FOR LIVE | db 5linked with no sign-in, and 4account open refuses. Missing: the page "Your backup is not on yet" on a phone |
| she had the app before on another phone | PARTLY | db 5both records: both records stay. The tag: `r914-twin-uat.spec.mjs` with other people. Missing: "Possible duplicate" for a pair whose newer one was confirmed at the desk; no line compares what each record holds |
| **The owner sees who confirmed a number** | | |
| Joined in the app | PASS [R] | db 5owner reads, 5owner reads, typed number; browser: the line on the row and on the page, none for the other person. Pictures `owner-phone-dark-1`, `owner-phone-dark-2`, `owner-computer-light-2`. The alert: db "5joined alert", it stands there one time after a desk's yes |
| she verifies with WhatsApp later | PASS | db 6row, 6owner reads; browser: the line is gone after a reload |
| **The waiting screen says that WhatsApp is down** | | |
| our number is not connected, door open | NOT IN THIS LANDING | The server's words `down` and `desk` are ready: desk "auto: open when Meta says..." |
| WhatsApp is silent, door open | NOT IN THIS LANDING | |
| WhatsApp stops while she waits | NOT IN THIS LANDING | |
| WhatsApp comes back while she waits | NOT IN THIS LANDING | |
| door closed | NOT IN THIS LANDING | |
| the code ended | NOT IN THIS LANDING | |
| the app was closed, or the phone was locked | NOT IN THIS LANDING | |
| a member who verifies on another page | NOT IN THIS LANDING | |
| offline | NOT IN THIS LANDING | |
| old app | WAITS FOR LIVE | desk "number and code belong together: verified, and the app gets the answer that 0.87.0 reads" (the shape of the answer). Missing: a phone with 0.86.0, 0.87.0 or 0.88.0 (task 5.3) |

## Neighbours ("still works")

| Neighbour | Result | Evidence |
|---|---|---|
| WhatsApp verify, start and status | PASS | inbound: one line changed since the plan (two new empty columns); `phoneInboundTimer.test.mjs` unchanged |
| The outage watch and HQ's alarm | PASS | watch: one test added, no old test changed; `whatsappAlarm.test.mjs` unchanged |
| Join and link with a WhatsApp proof | PASS | db 6claim and 6claim twice, word for word; `0068` parts 7 and 8 |
| The number question before a join | PASS | db 6number question, word for word |
| `_phone_proof` not touched | PASS | db 4proof text |
| Reinstall joins up, "A gym added you" | PASS | db 5row: that field stays empty after a desk's yes; `0151` and `0100` unchanged |
| Link buttons, order, "Possible duplicate" | PASS | `app-only-members-uat.spec.mjs`, `r914-twin-uat.spec.mjs`, both unchanged |
| Today: "Needs you" and the other cards keep their order | PARTLY | Closed: no new card (browser). Missing: no test of this change has something in "Needs you", so the order is not shown |
| Clean-up and deletes | PARTLY | db 8kept, 8her delete, 8test member, 8others stay, 8test person, 8gym, 8gym rows; `hq.test.mjs` "R-1254: the web database is part of deleting a gym"; `phoneCode.test.mjs` "clean-up...". Missing: "delete my data" is shown only for the under-18 delete, and "Start as a new member" is not run with such a row |
| Old open panels ignore the extra word | PARTLY | `gymPagesOpen.test.ts` shows a new panel with an older server. Missing: an older panel with the new word. While the setting is `off` the word is not sent (desk, first test) |
| Old apps ignore the extra fields | WAITS FOR LIVE | As "old app" above |
| Other desk work with no internet | PARTLY | The browser test looks at the card's own button only. Missing: other desk work beside the open card |
| No new timer in the panel | PASS | `requestBudget.test.ts` has no line for the card; browser: Today asks nothing when it opens again at once |
| The Become a member page | PASS | browser "R-1403 Become a member page while WhatsApp is down...", English and Hindi; desk "the Become a member page hears...". Pictures `join-phone-light-en-1`, `join-phone-dark-hi-2`, `join-computer-dark-en-1` |
| The app's waiting screen on its five pages | NOT IN THIS LANDING | |

## Not proven

1. Nothing was seen live. 0227, the D1 step 0022, HQ and the panel are not live yet; tasks 5.2 and 5.3 are open.
2. The commit of today was not in a whole cloud run. After the named runs came 2d37b20d6 and the join with the next panel (it also changes Today, the member's page, `pagesOpen.ts`, and adds the database files 0217 and 0224). The landing run has to be green on all of it.
3. The panel tests use made-up answers of the server, and the server tests use a stand-in for the gym server. No test runs card, server and database together. The live step does that.
4. The "Missing" parts of the PARTLY rows above.
