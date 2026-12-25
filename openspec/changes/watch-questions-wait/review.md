# Review: watch-questions-wait

Reviewer: goldfish-critic, 24 Dec 2026, 14 finds: 2 P1, 5 P2, 6 P3, 1 P4. Each claim was read again in the code of 1455bdc14 before the answer. None is refuted. Finds 7 and 9 rest on Android's behaviour and stay suspected until they are measured.

| # | Size | Find | Answer | Where changed |
|---|---|---|---|---|
| 1 | P1 | Without permissions nothing keeps MettleUp in front with "Always-on screen" on | Right (`KeepAlive.mode`, `WorkoutLive.show`, `SelfDim.wanted`). His rule of 3 Nov 2026 decides: MettleUp holds its own screen while alerts are not allowed | design 2.9, 2.10; requirement 7; T7; K-hold-front, -control, -allow; task 2.5 |
| 2 | P1 | "In the first workout only" is false: with the watch face in front at Finish no question ever shows | Right (`calm` needs `onScreen`; only the phone's link opens MettleUp). The hold keeps it in front until Finish; the cost now says "until he answers" | proposal, owner summary; scenario "MettleUp is still in front at Finish"; K-hold-finish |
| 3 | P2 | A rest can end with no buzz: over 60 s late the saved rest reads as none | Right (`read`, `onAlarm`). Repaired: a late buzz up to 5 minutes after the end | design 3.1; T10; task 3.1 |
| 4 | P2 | Two buzzes are normal, and the phone's countdown is copied at each rest start | Right (`RestCard.fireEnd`, `WatchState.onRest`, `Bridging.excludedTags`). The countdown stays away while the alerts question is left. "Rest is over" is left out only while MettleUp holds the screen; closed, both stay, because one lost message would leave him with no buzz | design 3.2, 5; T11; task 3.2; proposal, cost |
| 5 | P2 | K-ask-front has no control run and proves no hold; K-ask-buzz-closed gives INFO without a buzz | Right. Two runs each, with and without alerts; "the alarm came, no buzz" is FAIL. K-ask-front is replaced by K-hold-front and K-hold-control | tasks, table of section 1 |
| 6 | P2 | With "Always-on screen" off something does change: sets logged on the phone do not count without heart rate | Right (`countsChange`). They count while the heart rate question is left | design 2.11; T8; task 2.5 |
| 7 | P2, suspected | The Allow box can stay over the first set without the phone's link | Right in the code: `WorkoutStarted.open` returns at once, because MettleUp counts as visible under the box. A workout now closes the box from the watch itself | design 2.8; T9; task 2.4; his own watch, task 4.4 |
| 8 | P3 | "Alarms & reminders" is saved as answered on the tap | Right (`allowExactAlarms`, and the settings paths of the other two). Saved when he is back with no workout open | design 3.3; T13; K-ask-settings; task 3.3 |
| 9 | P3, suspected | A swipe on the Allow box probably counts as "denied" | Not known. K-ask-swipe measures it; the scenario says "counts as Not now", and task 2.7 has the other sentence when the run says otherwise | spec; K-ask-swipe; task 2.7 |
| 10 | P3 | A member without MettleUp Plus is asked right after a locked workout | Right (the closing item clears `locked`). The watch remembers that the newest workout was locked; nothing is asked until one opens without the lock, also when he opens the app himself. No workout seen yet = the questions come | design 3.4; T12; task 3.4 |
| 11 | P3 | "3 of 3" is not the end: Steps follows at once | Right (its 3 seconds run behind the other questions). Steps waits for the next opening | design 3.5; K-ask-steps; task 3.3 |
| 12 | P3 | The F378 spec still says "1 of 2"; the first requirement here describes "today" | Right. The F378 line is in the papers task with its new words; the first requirement is now the final rule | task 4.5; spec, requirement 1 |
| 13 | P3 | Checks that can pass without proof; Wear OS 3 and 4 never run | Right. Each check has its verdict written out, a missing look is INFO, the box is known by `GrantPermissionsActivity` and its package name goes into the result, Wear OS 3 and 4 are marked "unit test only" | tasks, table of section 1; design 6; task 4.2 |
| 14 | P4, suspected | A question can flash when the watch opens itself | Right in the code: that intent has no link, so nothing waits. It now counts as a link start | design 3.6; T14; task 3.5 |

## Found while repairing
| Find | Answer | Where |
|---|---|---|
| With the hold and "Always-on screen" on, the app's own dim and the watch's own dim meet for the first time. After Finish with the arm down the screen would come back at the lowest brightness | `onExitAmbient` makes it bright | design 2.10; K-hold-finish |
| The check K-front-no-alerts uses the sleep key. That turns the screen off by force, so it can never prove the hold | The hold checks lower the arm and wait for the watch's own timeout | task 1.1, `e_arm_down` |
| The old plan said that nobody buzzes when the phone's alerts are off and MettleUp is closed | Not so while the phone is near: its message "ended" makes the watch buzz by itself | design 5 |
| `watchBridge.test.ts` expects the exact old line in `Bridging.sync` | Its new line is in task 3.2 | task 3.2 |
| A second tap on Allow would clear the mark of an open box | A second request is not sent while the box is open | design 2.8 |
