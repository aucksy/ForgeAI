# Code review: watch-questions-wait (task 4.3)

Fresh review, 24 Dec 2026, of the tip fe95645d4: commits 6f0d97a30 and 9104eb2a4, their tests (237c64a22, 3ee4dd9c1), and `K-ask-*` / `K-hold-*`. By reading only; nothing was run.
`WEAR` = apps/mobile/android/wear/src/main/java/com/forgeai/wear.

**Result: 0 serious (P0, P1), 1 P2, 2 P4.** All three are read in the code and not seen on a watch.

## Finds

### 1. P2: a member without MettleUp Plus loses the phone's rest countdown on his watch, for good
- **He sees:** nothing on his watch during a rest. Before this change Wear OS copied the phone's countdown card there. The rest timer on the phone stays free, and his watch app shows no rest of its own.
- **Who:** the free plan, with the MettleUp watch app installed, Android 13 or newer on the watch, alerts never allowed and the alerts question never answered: each new free member with a watch.
- **Order of events:**
  1. He installs the watch app and starts a workout. The phone sends the lock item (`WearSync.workout` -> `workoutLocked`) and no rest at all (`WearSync.rest` returns while locked).
  2. The item wakes `ForgeListenerService.onDataChanged`, which calls `Bridging.sync`. `WatchAsks.alertsLeft` is true, so `tagsFor` keeps "rest-card" off (WEAR/Bridging.kt:62 and :68, WEAR/WatchAsks.kt:81; the phone: WearSync.kt:143).
  3. The lock page stands in front of the questions, and after the workout `lastLocked` keeps `calm` false (WEAR/MainActivity.kt:375). So the question is never asked, `alertsLeft` never becomes false, and the copy never comes back.
- **Why it was missed:** design 3.2 takes "the question is left" as a short time (his first workout). Design 3.4 makes it endless for a locked member. The two points were not read together.
- **Smallest repair:** the countdown stays away only when the question can come: in `Bridging.sync`, `alertsLeft` counts only when the newest workout was not locked (`lastLocked` in the preferences `forgeai_watch`). `onDataChanged` calls `sync` before it applies the items, so also call it after `onWorkout` saved a changed `lastLocked`; else his first locked workout still misses the card. Test: locked item, alerts refused by the system, question left -> "rest-card" is not excluded; negative: the same with an unlocked item.

### 2. P4: no buzz at a rest's end when the system ended MettleUp while it held the screen, and the phone's message is slow
- **He sees and feels:** nothing at the end of that one rest.
- **Order of events:** Wear OS 5 or newer, "Alarms & reminders" off, no workout service (`Plan.BRIDGE`).
  1. MettleUp holds the screen; `sync` has set "rest-over" to not copied, and Wear OS keeps that setting.
  2. The app is ended in the middle of a rest (memory, a crash). `onStop` does not run, so the setting stays.
  3. The rest ends. The phone's alert is not copied.
  4. The phone's "ended" needs over 10 seconds, and the watch's own inexact alarm comes first, over 10 seconds late. `RestAlerts.restOver` -> `buzzIfPhoneAway`: a phone is connected, so it is silent, because "the phone's copy buzzed". It did not. The later "ended" finds no rest.
- When "ended" comes on time it buzzes, as design 5 says, and that message also sets the copies right. So this needs two rare things at once.
- **Place:** WEAR/RestAlerts.kt:129-137; WEAR/MainActivity.kt:879 (`holding`); WEAR/Bridging.kt:66-83 (`sync`).
- **Smallest repair:** the late alarm is silent only when the phone is connected AND the copy was let through. The saved text "applied" in `forgeai_watch_bridging` says that; read it before anything calls `sync`.

### 3. P4: he opens the app himself, and the question waits 15 seconds as if the phone had opened it
- **He sees:** "Start a workout on your phone" for 15 seconds, then the question. With a screen timeout of 15 seconds he may not see it in that opening.
- **Order of events:** MettleUp was first opened by the phone's link, or since build 2 by the watch itself or by its "Workout started" card. The system ends the app and keeps its place in the recent apps. He opens MettleUp by its icon: Android builds the screen again with its FIRST intent, which has the link's address, and `onCreate` calls `noteLinkStart(intent)` with it. The icon's own intent has no address and does not take the wait away.
- **Against:** the scenario "He opens the app himself". The next opening is right, so no question is lost.
- **Place:** WEAR/MainActivity.kt:300.
- **Smallest repair:** call it there only when `savedInstanceState == null`. A real link to a kept screen comes through `onNewIntent`, which stays as it is.

## Tests and watch checks that stay green although the code is wrong
1. **`holding` is not tested.** `BridgingTest` T11 tests only the pure rule, and `watchBridge.test.ts` only reads the line in `sync`. Without `holding = want` or the `sync` after it in `refreshSelfDim`, all stays green, and he gets two buzzes. No cloud check can see it: that watch has no phone, so no copy exists ("one buzz" in `K-ask-buzz` means one OWN buzz).
2. **`lastLocked` is tested as a saved value only** (`WatchLockTest` T12). Without `&& !snap.lastLocked` in `calm` all stays green, and a locked member is asked. No `K-ask-*` check has a locked workout.
3. **`K-ask-buzz-closed` proves the new 5 minutes only when the cloud watch's alarm is over 60 s late.** An alarm after 3 seconds gives PASS on the old code too. The text gives the ms: read it before it counts as proof. `aLateAlarmStillBuzzes` (T10) does prove the rule.
4. **These can never be red, as planned:** `K-ask-swipe`, `K-hold-battery` and `K-hold-battery-control` give INFO only; `K-hold-control` gives FAIL or INFO, never PASS. An INFO is no proof.

## Looked at, no fault found
- A question over an open workout: the selector and `askNow` each stop it. "Workout saved" keeps its 4 seconds.
- The Allow box: the order of "note, then read" and "save, then read" is right; an empty answer saves nothing; `boxOpen` goes back in the callbacks and in `onResume`.
- The number: it stays right after a workout, an ended app, and something allowed in the watch's settings (`settle` after `refreshAsks`).
- The hold: it ends at Finish, on stop, in Battery Saver, after 12 minutes with no use, within 5 seconds after alerts were allowed, and with a silent phone by the same 12 minutes. `holding` follows it in each of these.
- The rest's end in front (bright, dimmed by the app, the watch's own dim state): one own buzz. Finish deletes the saved rest, a new rest replaces it, and "ended" from the phone deletes it, so a late alarm finds nothing in these cases.
- `openIntent` with an address: request code 3 is used only for this card, an old card opens the same page, and `singleTask` keeps one screen. The other cards have no address.
- Older watches by reading: below Android 13 no alerts question, and the copies as before; below Android 12 no exact alarm question.
- The effects: `frontAt` makes `askNow` run again after a quick stop and start; `asksHere` ends with the opening and not with the box or the settings.

## Not checked
- Nothing was built, run or seen on a watch. How Wear OS keeps the copy setting after the app was ended is from the code's own notes, not measured.
- What Android answers after a swipe on the Allow box, and whether a real watch keeps the held screen (tasks 2.7 and 4.4).
- The results of any cloud run; battery numbers.
- Parts A to D of `watch_feel.sh`, the pictures, and the merged work of other cards.
