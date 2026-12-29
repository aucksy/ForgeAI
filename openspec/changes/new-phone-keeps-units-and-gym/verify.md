# Verify: new-phone-keeps-units-and-gym

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026 00:31 IST, built nothing

Code judged: b531552d5. "round" = run 52311252438 (picture opened and read). "suite" = run 52273798018, all green; each named test was read unless it says "title only". Unit tests use made-up servers and WhatsApp. The live panel and database: not mine.

| Scenario | Grade | Proof |
|---|---|---|
| pounds on a new phone, Google or Apple | PASS | round, rel-r1298-06: Units shows "lb, miles" after a (made-up) Google sign-in on an empty phone. suite, unitsAndGymComeBack.test.ts "pounds on a new phone, Google or Apple". |
| pounds on a new phone, WhatsApp number | PASS | suite, unitsAndGymComeBack.test.ts "pounds on a new phone, WhatsApp number". |
| the copy comes later | PASS | suite, unitsAndGymComeBack.test.ts "the copy comes later". |
| the setup was answered before the copy came | PASS | suite, unitsAndGymComeBack.test.ts "the setup was answered before the copy came". |
| the copy comes while she types or trains | PARTLY | suite, unitsAndGymComeBack.test.ts "the copy comes while she trains". Not shown: a body weight or a set that is typed at the moment when the copy comes. |
| a tap on Units | PARTLY | suite, unitsAndGymComeBack.test.ts "a tap on Units: the next copy holds it". Not shown: a page with weights that changes at once. |
| a member who uses pounds now updates the app | PASS | suite, unitsAndGymComeBack.test.ts "a member who uses pounds now updates the app". |
| an old phone with an older profile opens the new version | PASS | suite, unitsAndGymComeBack.test.ts "an old phone with an older profile". |
| the correction deletes nothing | PASS | suite, unitsAndGymComeBack.test.ts "the correction deletes nothing". |
| a real choice of kg on another phone | PASS | suite, unitsAndGymComeBack.test.ts "a real choice of kg on another phone: each phone keeps its unit". |
| a real choice of kg, for a member who set up in lb | PASS | suite, unitsAndGymComeBack.test.ts "for a member who set up in lb with this version". |
| a tap on this phone wins | PASS | suite, unitsAndGymComeBack.test.ts "a tap on this phone wins over a copy that says lb". |
| many deletes, and the copy starts afresh | PASS | suite, unitsAndGymComeBack.test.ts "the copy forgets its records after many deletes, and kg stays here". |
| kg on another phone while lb still waits here | PASS | suite, unitsAndGymComeBack.test.ts "lb waits for the next start, and she then picks kg on another phone". |
| a deleted account, then an older one that says kg | PASS | suite, unitsAndGymComeBack.test.ts "she deletes her account and signs in to an older one". |
| the settings could not be read | PARTLY | suite, unitsAndGymComeBack.test.ts "the settings of the phone never load". The app opens, the copy goes, no unit is written. Not shown: "at most 3 seconds"; the test allows 6. |
| an old copy that says kg | PASS | suite, unitsAndGymComeBack.test.ts "an old copy that says kg: her lb stays". |
| another gym after "Welcome back" | PASS | suite, unitsAndGymComeBack.test.ts "another gym after Welcome back". No picture of Profile. |
| another gym with the WhatsApp number | PASS | suite, unitsAndGymComeBack.test.ts "another gym with the WhatsApp number". |
| joined first, signed in second | PASS | suite, unitsAndGymComeBack.test.ts "joined first, signed in second". |
| two gyms with one number | PASS | suite, unitsAndGymComeBack.test.ts "two gyms with one number". |
| a later join, or the desk adds her later | PASS | suite, unitsAndGymComeBack.test.ts "a later join, or the desk adds her later". |
| a second change of gym | PASS | suite, unitsAndGymComeBack.test.ts "then a second change of gym". |
| two phones in two gyms | PASS | suite, unitsAndGymComeBack.test.ts "two phones in two gyms". |
| a typed gym name after a later bring-back | PASS | suite, unitsAndGymComeBack.test.ts "a typed gym name stays: after a join, and after a later bring-back". |
| a typed gym name after an older backup file | PASS | suite, unitsAndGymComeBack.test.ts "a typed gym name stays after she restores an older backup file". |
| the app stops in the middle of the bring-back | PASS | suite, unitsAndGymComeBack.test.ts "the app stops after the saved profile came in". |
| the same gym | PASS | suite, unitsAndGymComeBack.test.ts "the same gym". |
| no join | PASS | suite, unitsAndGymComeBack.test.ts "a later join, or the desk adds her later". Its first part: she goes on with no gym, and Profile keeps gym A. |
| A typed gym name stays | PASS | suite, unitsAndGymComeBack.test.ts "a typed gym name stays: after a join". |
| An app update changes no unit and no gym name | PASS | suite, unitsAndGymComeBack.test.ts "an app update that reads the copy one time". |
| a different account signs in | PASS | suite, unitsAndGymComeBack.test.ts "a different account signs in". |
| a new account signs in | PASS | suite, unitsAndGymComeBack.test.ts "a new account signs in". |
| a gym is joined between a sign-out and a sign-in | PASS | suite, unitsAndGymComeBack.test.ts "joins gym C first, and then signs in". |
| still works: the saved profile | PASS | suite, unitsAndGymComeBack.test.ts "her saved profile and each stored kg number are the same". |
| still works: workouts, routines and body weight | PARTLY | suite, unitsAndGymComeBack.test.ts "each stored kg number are the same". Sets are proven; the body weight in "the setup was answered before". Not shown: routines. |
| still works: new member's setup in kg and in lb | PASS | suite, unitsAndGymComeBack.test.ts "a new member: the unit of the setup is in her first copy". |
| still works: demo data stays in kg | PASS | suite, unitsAndGymComeBack.test.ts "demo data stays in kg". |
| still works: the app starts when the profile cannot be written | PASS | suite, unitsAndGymComeBack.test.ts "the write of the unit fails at the start". |
| still works: a new account after erase | PASS | suite, unitsAndGymComeBack.test.ts "after an erase: kg and an empty gym name". |
| still works: backup file and Drive backup | PARTLY | suite, unitsAndGymComeBack.test.ts "a backup file on a new phone with no sign-in brings its unit". Units "lb, miles" after a new install: round, 185-after-reinstall-units. Not shown: a Drive backup. |
| still works: backup restore of a member who is signed in | PASS | suite, unitsAndGymComeBack.test.ts "a restored file that says kg shows kg first". |
| still works: saved workouts of two phones, Start fresh on another phone | PASS | suite, unitsAndGymComeBack.test.ts "the correction deletes nothing". |
| still works: two gyms with one number, a member that the desk adds later | PASS | suite, unitsAndGymComeBack.test.ts "no gym name yet: a join fills it, as before". |
| still works: "Welcome back" names her saved gym | OPEN | No proof, and the scenario looks wrong. The head of the page always says "reconnect to your gym", also when a gym name is saved (suite, r1061WelcomeBack.test.ts "back-mode words", and the code). round, rel-r1298-01 shows no gym name, but that made-up profile has no gym. In the code the name goes to the later verify card; no picture or test shows it. Correct the line, or prove that card. |
| still works: phone number sign-in | PARTLY | suite, unitsAndGymComeBack.test.ts "joins gym C first, and then signs in (saved gym: null)". Nearest proof. Not shown: a plain number sign-in with no saved profile that opens in kg. |
| still works: coach texts, plate calculator, reports, watch and rest notification | PARTLY | suite: unitsCoach, plateSetup, watchLogging, watchNextSet, unitsTrackerText hold lb tests (titles only, green). Not shown: the gym report and the rest notification in lb, and the change right after a tap. |
| still works: Verify later and Leave gym | PARTLY | suite, unitsAndGymComeBack.test.ts "with a saved gym (Welcome back, then Verify later)". Not shown: Leave gym. |
| still works: join of a gym | PASS | suite, unitsAndGymComeBack.test.ts "no gym name yet: a join fills it, as before". |
| still works: Edit profile | PASS | suite, unitsAndGymComeBack.test.ts "Edit profile after the return". Name and height; a daily target was not changed. |
| still works: sign-out | PASS | suite, unitsAndGymComeBack.test.ts "she signs out and keeps the data: the phone stays in lb". |

## Screen finds

| Screen | What | Picture | Bad |
|---|---|---|---|
| Welcome back | "Verify later" is cut by the lower edge and lies under the phone's bottom bar. The only way to go on without WhatsApp is hard to see. | round, rel-r1298-01 | middle |
| First page after a sign-in with no answer | The Google sign stands on the button "Try again", though she is signed in already. | round, rel-r1298-02 | small |
| Units | The page title "Units" and the card title "UNITS" say the same. | round, rel-r1298-06 | small |
