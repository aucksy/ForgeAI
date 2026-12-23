# Second code review: the phone's rules for Apple Watch sets (R-1166, task 6.2)

24 Dec 2026, on tip `b1ab1fa64`. A fresh helper that wrote none of this code, looking first at the repairs in `9045ef878` and
`39826e44b`. By reading only: no test was run. No app file was changed.

**No P0, P1 or P2.** No order of events was found that loses a set, saves it two times, or puts it in the wrong workout.
None of the finds below reaches a build with the link switched off, or Android.

Short names: LINK = `src/tracker/services/appleWatch/appleWatchLink.ts`, REPO = `watchSetsRepo.ts` and OUT = `watchSetOutcome.ts`
beside it, SESSION = `modules/forge-rest/ios/PhoneSession.swift` (all under `apps/mobile`).

## Finds

| No. | Level | What the member sees | Order of events | Where | Smallest repair |
|---|---|---|---|---|---|
| F1 | P3 | On an iPad (an iPhone app can be installed there), "Erase all data" says "Something went wrong", although the data is gone | Build with the link on. An iPad has no WatchConnectivity, so `start` returns before it stores the device id. `linkOn` is still true. The erase calls `clearAll`, `readyEngine` throws `notReady`, both tries of the step fail. After the last try it is kept, and fails again at each start until a new profile exists. Each publish throws and is logged too | SESSION:40, 70-72, 195-198; `src/onboarding/eraseDevice.ts` step `apple-watch` | `linkOn` in the module is also false when `WCSession.isSupported()` is false |
| F2 | P3 | Nothing on the screen; more work and battery for an iPhone member WITHOUT a watch, once a build has the link on | `linkOn` only reads the build's key; nobody asks whether a watch is paired. So the two tables are made, all listeners stay, up to 40 rows are built at each change, and `note` queues a database job for each typed character. That job reads and parses the whole saved workout and writes all rows again; the store's own save waits 300 ms on purpose. The brief says the link must do nothing here | LINK:110, 120, 174-200, 453-475; SESSION:27; `info()` (SESSION:85) is used by nobody in `src` | Skip `publish` and `note` while the session is active and says "no watch app installed"; look again when the app comes to the front and when that changes. Unknown counts as installed |
| F3 | P4 | Nothing on the screen; a set of the old member is stored on the phone after an erase | The watch is away with a set. The member erases the phone. The watch comes back and sends the set. The answer `noWorkout` is right, but exercise, weight, reps and time are written to `watch_sets` and stay 90 days. It is in no backup and on no screen, but REPO:9-10 promises that no row of the old member stays | LINK:380-383; REPO:96-121 | For `noWorkout`, store only id, answer and `handled_at` |
| F4 | P4 | No rest starts after a late set | Sets 1 and 2 arrive together, within 10 minutes. Set 1 is ticked with `leave` because set 2 is newer. Set 2 is then not ticked (its row was removed: `kept`; or it is a second copy of the same row: `differs`). Neither starts a rest | LINK:253-254, 370-386 | In `newerWaits`, count only a set whose row is still in the workout and not ticked |
| F5 | P4 | A set waits longer than needed | The native inbox cannot be read for a moment. `waitingWatchSets` gives an empty list, so `failed` stays false and the 15-second timer does not start. The set is safe; the next change of the workout, a new message or the app at the front wakes it | `appleWatchNative.ts`:67-74; LINK:392 | Let it throw, and set `failed` in `round` |

S1 of the first review (a late set ends a pause set by hand, P2) is still open and is not counted again here.

## Each repair of code-review-phone.md

"Red" = the test that, by reading, would fail when the repair is taken out.

| Repair | Does it do what it says? | Red without it |
|---|---|---|
| A set touches only a workout the database holds too (LINK:239-244, 358-362; note: 194) | Yes. A wipe in the same instant as the tick stays possible, as written in "Open from build" | "the database is emptied while the app still holds the workout: nothing comes back"; "a new workout whose first save is on its way" |
| Retry after 15 seconds (LINK:103-104, 210-225, 425) | Yes, but not for a failed read of the native inbox (F5) | "15 seconds after a failed read, and not before". No test for a failed answer, or for `onSaved`'s own failed read (446) |
| "Save them" by the row's numbers (OUT:168-189, 242) | Yes. When in doubt it says `kept`, never a false `already` | "left out at Finish, then one set added by editing"; "left out at Finish, then another set was added by editing" |
| The test "the save fails" no longer red by chance | Yes: `restart()` blocks the old queue | It is a test repair |
| Limits for `values` (OUT:98-104, 159, 200) | Yes | "a set that cannot be read". No test for the check on a row already ticked (OUT:159) |
| A typed time or metres never joins a set without them (OUT:215-221) | Yes | "a time typed on the phone never joins a set that has only metres" |
| His own rest that is over counts as newer (LINK:251) | Yes | "a rest he started by button after Done stays his, running and over" |
| The next rest is not linked to the late set (LINK:286-288) | Yes; a running rest is never stopped, because its source is compared first | The same test (`source` is null) |
| No sound or pop-up after 10 minutes (`tickFollowUp.ts`:40-68) | Yes. Every other caller leaves `rest` out, so Android is unchanged | "older than 10 minutes: no record and no 'on last time' line". No test for the question about an unusual number |
| Wait for the unit setting (LINK:231) | Yes; the end of its loading wakes the sets (472) | **No test** |
| 90 days for `noWorkout` and `unreadable` (REPO:204) | Yes, but see F3 | "after 90 days the saved sets go" |
| Rows noted again after a wipe (LINK:164-172, 460) | Yes, at the next change of the workout | **No test** |
| Two watches: the native order is kept (`appleWatchNative.ts`:63-74) | Yes | **No test**. The stand-in inbox sorts by `n` itself, so a wrong order for two watches cannot show |

## The questions of the brief

**The 15-second timer.** It runs only after an error. `handle` clears it (LINK:416), and it is set again only when that look
failed too (425). There is never more than one.
- Database broken for an hour: about 240 looks, each with one or a few small jobs for each waiting workout. No fast loop.
  There is no upper limit and no longer pause; with the app open this costs little.
- App in the background: iOS stops the JavaScript, so the timer stands still. Coming to the front looks at once (476-480).
- Erase: the inbox is emptied, so the next look finds no set and sets no timer.
- Sign-out: the link goes on, on purpose: the workouts stay on the phone. The timer still ends with the first look without an error.
- Link stopped: `stopRetry` runs, and `retryLater` and `handle` do nothing after `stopped` (220, 412, 492).

**Two at the same time.**
- The member taps the row while the set is read: the rule runs on the store as it is at that moment, with nothing between rule and
  tick (LINK:366-375). The set gets `already` or `differs`.
- Finish: `committing` is set at once and holds new sets back. A set ticked before it is in the workout Finish saves; its answer stays `saved` (339).
- Discard: a draft save asked for before it does nothing (`draftGen`), and the ticked set gets `noWorkout` (340).
- Edit of a past workout: `ready()` is false, so the set waits (231).
- The link started again during a look: the old one stops at `ready()`; `ticked` is shared, so no second tick; the first answer of an id stands (REPO:103).

**Android, or link off.** `appleWatchLinkOn()` is false: on Android the native part is never asked for
(`appleWatchNative.ts`:30, 48). `startAppleWatchLink` then returns in its first line (LINK:110), before any table, listener or
timer. At module level there are only two empty collections and some variables. The erase step reads the list of tables, finds none
and makes none (REPO:216-226); `clearAppleWatch` does nothing.

## Tests that can pass although the code is wrong

- "signed out while sets wait; still works: sign out": nobody signs out in it. It proves only that another start time gets no tick.
- "WorkoutPresenceHost starts the link after the cards and stops it": it reads the file's text; it does not run it.
- "Android starts nothing": good for Android. Nothing tests an iPhone with `linkOn()` false: the stand-in always says true.
- The erase tests use a `clearAll` that works or says "disk full"; none has a phone where the link is on and never ready (F1).
- "a set that waits for its save and the cloud copy never wake each other without end": its own copy of the cloud code stops at 60 jobs;
  the limit of 15 is real, but the real `copySync.ts` is not in the test.
- No test stops the link while the 15-second timer waits.

## Not checked

- No test, type check or build was run, and nothing was seen on a phone.
- The Swift files were read only where the phone's rules touch them (`PhoneSession`, the module, parts of `LinkEngine`). `Inbox.swift` and `Outbox.swift` were not read.
- F1 rests on Apple's rule that `WCSession.isSupported()` is false on an iPad; it was not tried on one.
- `phoneState.ts` and its test were not read; `rowsAhead.ts` was read, but not compared line by line with `livePlan.ts`.
- The size of the extra work in F2 was not measured.
