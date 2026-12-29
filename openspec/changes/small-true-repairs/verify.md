# Verify: small-true-repairs

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026, built nothing

CI = run 52273798018. Phone = run 52311252438 (pictures opened and read). "Link" = apps/mobile/test/lib/launchLink.test.ts (19 of 19). "Card" = apps/mobile/test/cloud/backupCardAtOnce.test.ts (8 of 8). iPhone trial runs were not opened by me.

| Scenario | Grade | Proof |
|---|---|---|
| a link while the app is closed (today) | PARTLY | CI, Link: a new screen opens its link. The phone part opened its links while the app was still alive (log: LaunchState WARM), not closed |
| "Log body weight" after an older Start link | PASS | Phone, uk-08-body-weight-shortcut (Body, on body weight, no "Start Push Day A?"), taken after uk-07-spent-link-asks-first |
| five quick rounds | PASS | Phone, timeline: "5 of 5 quick rounds made a new screen, 0 opened the older link"; round 1's log: old start link replaced by the measures link. The five Measures pages themselves have no picture |
| the older link is handled late | PASS | CI, Link, same name |
| the router asks two times | PASS | CI, Link, same name |
| two quick taps | PASS | CI, Link "two quick taps on one shortcut" |
| a new screen with no link | PASS | CI, Link "a new screen with no link opens the first page" |
| still works: Resume workout shortcut, Start shortcut and workout widget | PASS | Phone, uk-05, uk-06, uk-07 (the used Start link asks first) and the timeline line of the widget |
| still works: gym join link, check-in poster and terms page | PASS | CI, termsFirst.test.ts: "a check-in poster waits too", "a gym link that waited opens one time", "with no terms page each link opens as today". Join link: phone run 52257286184, not opened by me |
| still works: app start with no link and share a file to import | PARTLY | CI, Link: start with no link. Sharing a file: no proof read |
| still works: iPhone links | PARTLY | CI, Link, the four cases "on iPhone: as before". No iPhone picture opened |
| Google Play gives an older version than GitHub | PASS | CI, updatePrompt.test.ts "R-1347 (D-76)": 0.87.0 and no lines |
| Google Play gives the newest version | PASS | The same test: 0.88.0 with its lines |
| still works: update page of a copy from GitHub, "Later" and the update line | PASS | CI, updatePrompt.test.ts: "the rows count only when they are about the newest version", "the orange line", the launch counts after "Later" |
| she comes to the Workout page (today) | PASS | Phone, rel-r942-01-card |
| the sign-in is lost while the page is open | PASS | CI, Card, same name. Phone, rel-r942-06-before then rel-r942-07-by-itself, no tap between |
| the sign-in works again while the page is open | PASS | CI, Card. Phone, rel-r942-08-gone |
| the card stays away with no internet | PASS | CI, cloudCopy.test.ts "F490: the card stays away with no internet" |
| "Not now" in the same moment | PASS | CI, Card, both cases |
| the workouts came back | PASS | CI, cloudCopy.test.ts "F490: the workouts came back" |
| "Backup and restore" is open | PASS | CI, Card. Phone, rel-r942-04-settings-good then rel-r942-05-settings-lost |
| another page is in front | PASS | CI, Card, same name |
| still works: Settings Backup and restore, sign out and Bring back my workouts | PARTLY | Phone, rel-r942-04: the buttons are there. Signing in and out was not run in this lot |
| still works: Not now for 3 days and one notice at a time | PASS | CI, r942BackupStoppedCard.test.ts "Not now hides it for 3 days", "comes first after a tapped link". Phone, rel-r942-02-not-now |
| still works: copy after a workout | PARTLY | CI, cloudCopy.test.ts 63 of 63 green: the copy goes. No run from "Finish" to "no card" |

## Screen finds
| Screen | What | Picture | Bad |
|---|---|---|---|
| Body, chart | The label "77.6" of the newest point is written over the line and is hard to read | uk-08, 47b-body-weight-span | small |
| Backup and restore | "Backed up with your phone number ending in 43." and under it "Your workouts will be saved on MettleUp in a moment.": is it saved or not? | rel-r942-04 (made-up account of the test) | small |
| Workout page | The card with "Sign in again" is good: clear words, nothing cut | rel-r942-07 | none |
