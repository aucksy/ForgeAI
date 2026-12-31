# Design: erase-clears-the-watch
Short names: WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, WEARTEST = the same path under `src/test`, REST = `apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest`, RESTTEST = `apps/mobile/modules/forge-rest/android/src/test/java/com/forgeai/rest`, JS = `apps/mobile/src/tracker/services`.

**Base.** The lines are of `watch-first-lab` (121833b40). The watch files of this plan are the same in `watch-no-set-number` (97d49b20c). **On its own:** nothing of `watch-small-faults-2` is needed; the two share no code file.

## 1. The cause, in the code
- `deviceSteps()` (apps/mobile/src/onboarding/eraseDevice.ts:156) has no step for the watch, and `WatchSync.apply` (WEAR/WatchSync.kt:23) knows two paths.
- **What is left on the watch:** `forgeai_watch` (gym colour, start time, times, the last numbers when the closing item did not come), `forgeai_watch_diag` (the diary), `forgeai_watch_done` (one kept set), `forgeai_watch_open` (start times), and the diary's copy `/forge/diag` in the Data Layer. A correction of the find: the workout's name goes already when the closing item arrives (`"title"` is "" there, REST/WearSync.kt:188); it stays only while that item has not come.
- **What makes a "forget" dangerous:** an item gets its number (`seq`) when it is sent, not when it is made (`flush`, REST/WearSync.kt:818-833), and the waiting list keeps the place of a path whose content is replaced (`offer`, REST/WearWire.kt:646-656). So a "forget" that waits can be sent after a newer workout and have the higher number. Its own number says nothing about what was there at the erase.

## 2. The change
1. **When the phone says it.** `erase` in src/onboarding/store/onboardingStore.ts first wipes the storage (`eraseAllData`), then `resetInMemoryState` ends the rest and throws the workout away (:353-354, :130-131). Ending the rest sends the open workout to the watch once more (`postLive`, JS/workoutPresence.ts:201-204); throwing it away sends the closed one at once. So the "forget" goes after both:
```ts
      const failed = [...((await eraseAllData()) ?? [])];
      await resetInMemoryState();
      // R-1270: after the rest and the workout are gone, so no open workout can reach the watch after its "forget".
      // `resetInMemoryState` hides a workout that could not be closed: close it once more. Still open: no "forget" now
      // (its next change would go to the watch again); the step counts as failed, as each other one.
      const open = (): boolean => useActiveWorkout.getState().active;
      if (open()) await useActiveWorkout.getState().discard().catch((e: unknown) => console.warn('[ForgeErr] erase: the workout did not close', e));
      failed.push(...(open() ? ['watch'] : await eraseWatchCopy()));
```
   src/onboarding/eraseDevice.ts, under `deviceSteps()`:
```ts
/** R-1270: the watch's own copy (times, the gym's colour, its screen diary, a set that waits). Nothing on an iPhone, or with an older native part. */
const WATCH_STEP: EraseStep = {
  name: 'watch',
  run: async () => {
    const { clearWatch } = await import('@/tracker/services/restCard');
    clearWatch();
  },
};

/** R-1270: the watch forgets its copy. Not in `deviceSteps`: it must come after the rest and the workout are reset. Never throws. */
export async function eraseWatchCopy(): Promise<string[]> {
  return runEraseSteps([WATCH_STEP]);
}
```
   In `retryEraseLeft` (:611) the list `all` begins with `WATCH_STEP`: `[WATCH_STEP, ...(fs ? fileEraseSteps(fs) : []), ...deviceSteps()]`. That retry runs only while the phone has no profile, so no workout can be open at the moment of the check; a slow step before it could give one time to start (code review, find 2). A failure is named 'watch' and goes the way of each other step: tried again, "Try again", kept for the next start.
2. **What the phone sends.** REST/WearWire.kt, beside `PATH_WATCH_DIAG`: `const val PATH_CLEAR = "/forge/clear"`. REST/WearSync.kt:
```kotlin
  /**
   * R-1270: the member erased the data on this phone: the watch forgets its copy too. An item, not a message, so a watch
   * that is away gets it later. The closed rest and the closed workout go first, without the start time and the gym's
   * colour: they take the place of anything older that still waits. Then the counter gives one more number, `upTo`: every
   * state up to it is from before the erase, and what comes after it is new, however late this item is sent. `upToLink`:
   * the install whose counter gave that number; a "forget" that a backup brings to a new install is sent with the new
   * install's `link`, and its number says nothing about the new install's states. Also for a locked watch. An older
   * watch app does not know the path and ignores it.
   */
  fun clearWatch(ctx: Context) {
    ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .remove(KEY_WORKOUT_START).remove("accent").commit()
    restGone(ctx, false)
    sendNextAgain()
    workout(ctx, false, "")
    val s = WearLink.next(ctx)
    put(ctx, WearWire.PATH_CLEAR, linkedMapOf<String, Any>("upTo" to s.seq, "upToLink" to s.id, "at" to System.currentTimeMillis()))
    // The phone's own copy of the screen diary ("Add my watch's screen log"): the next person on this phone must not send it.
    try {
      val uri = Uri.Builder().scheme(PutDataRequest.WEAR_URI_SCHEME).path(WearWire.PATH_WATCH_DIAG).build()
      Wearable.getDataClient(ctx.applicationContext).deleteDataItems(uri)
        .addOnFailureListener { e -> Log.w(TAG, "watch diary copy not deleted", e) }
    } catch (e: Exception) {
      Log.w(TAG, "watch diary copy not deleted", e)
    }
    Log.i(TAG, "watch told to forget its copy")
  }
```
   `flush` adds `seq` and `link`, as to every item. ForgeRestModule.kt: `Function("clearWatch") { val c = ctx ?: return@Function false; WearSync.clearWatch(c); true }` in the form of `setWatchOpen` (:330), and a line in the list at the top of the file. JS/restCard.ts: `clearWatch?(): boolean;` in the interface after `setWatchWorkout`, and
```ts
/** R-1270: "Erase all data": the watch forgets its copy too. Throws when the phone's part fails (the erase tries again). */
export function clearWatch(): void {
  const n = N();
  if (!n?.clearWatch) return;
  watchAccentSent = undefined; // the phone's part forgets the colour too: the next workout hands it over again
  if (n.clearWatch() !== true) throw new Error('the watch\'s "forget" was not taken'); // no context: the erase must not say "erased"
}
```
3. **A "forget" does not grow old on the phone.** `WearOutbox.restore` (REST/WearWire.kt:707-712) drops everything that waited over 6 hours, or when the clock went back. Now it drops every path but this one, because `upTo` makes a late "forget" harmless:
```kotlin
      val at = o.optLong("at", 0L)
      // R-1270: a "forget" is never too old: it names the last number before the erase, so it cannot touch what came after.
      val old = at <= 0L || nowMs - at > maxAgeMs || nowMs < at
```
   and in the loop, after `val path = paths.next()`: `if (old && path != WearWire.PATH_CLEAR) continue`. The early `return` for an old text goes. The comment over the function gets "(a "forget" is always taken back)".
4. **The watch lets it in.** WEAR/WatchSync.kt: `const val PATH_CLEAR = "/forge/clear"`; in `apply` the check becomes `if (path != PATH_REST && path != PATH_WORKOUT && path != PATH_CLEAR) return`, and the `if / else` becomes `when (path) { PATH_REST -> rest(ctx, m, seq, fresh); PATH_WORKOUT -> workout(ctx, m, seq, fresh); else -> clear(ctx, m, seq, fresh) }`.
```kotlin
  /** R-1270: a /forge/clear item: the phone's data was erased. */
  internal fun clear(ctx: Context, m: com.google.android.gms.wearable.DataMap, seq: Long, fresh: Boolean = true) {
    WatchState.onClear(ctx, seq, m.getString("link", "") ?: "", m.getLong("upTo", 0L), m.getString("upToLink", "") ?: "", m.getLong("at", 0L), fresh)
  }
```
5. **The rule that keeps a new workout safe.** WEAR/WatchLink.kt:
```kotlin
  /**
   * R-1270: did the phone write this stored state before it was erased? The "forget" names the last number before the erase
   * ([upTo]) and the install whose counter gave it ([upToLink]), so the state's own number says it, whatever comes first and
   * however late the "forget" is sent. A state of another install has another counter, so nothing can be said about it: it
   * stays, always. [link] empty = an older app wrote it; its numbers follow the same clock. PURE.
   */
  fun writtenBefore(seq: Long, link: String, upTo: Long, upToLink: String): Boolean =
    (link == upToLink || link.isEmpty()) && seq <= upTo

  /** R-1270: an item of the erased time that arrives after the "forget" (two paths have no order): it is not read. PURE. */
  fun erased(seq: Long, link: String, clearUpTo: Long, clearUpToLink: String): Boolean =
    link.isNotEmpty() && link == clearUpToLink && seq in 1L..clearUpTo
```
6. **The watch forgets.** WEAR/WatchState.kt:
```kotlin
  /**
   * R-1270: what stays at a "forget": which items were read already (an older one must not come back), that the phone app is
   * there, and whether the newest workout was locked (a member without MettleUp Plus is asked nothing, R-1171).
   */
  private val KEPT_AT_CLEAR = setOf("workoutSeq", "workoutLink", "restSeq", "restLink", "phoneAppSeen", "phoneAppDeclared", "lastLocked")

  /** The keys of a rest, as [saveRest] writes them. */
  private val REST_KEYS = setOf("startedAt", "endsAt", "next", "ringThroughDnd", "restDone")

  /**
   * R-1270: the member erased the data on the phone. [upTo], [upToLink]: the phone's last number before it, and the install
   * that gave it; [at]: when. A workout or a rest that they began after that stays, whatever comes first, and so does an
   * open workout or a rest of another install ([WatchLink.writtenBefore]).
   */
  @Synchronized
  fun onClear(ctx: Context, seq: Long, link: String, upTo: Long, upToLink: String, at: Long, fresh: Boolean = true) {
    val p = prefs(ctx)
    if (!WatchLink.accept(seq, link, p.getLong("clearSeq", 0L), p.getString("clearLink", "") ?: "", fresh)) {
      Log.i(TAG, "phone item dropped: ${WatchSync.PATH_CLEAR} seq $seq is not newer")
      return
    }
    fun before(seqKey: String, linkKey: String): Boolean =
      WatchLink.writtenBefore(p.getLong(seqKey, 0L), p.getString(linkKey, "") ?: "", upTo, upToLink)
    // Saved LAST in both ways: when the app ends in the middle, the same "forget" is read and obeyed again.
    fun obeyed(e: android.content.SharedPreferences.Editor) {
      e.putLong("clearSeq", seq).putString("clearLink", link).putLong("clearUpTo", upTo).putString("clearUpToLink", upToLink).commit()
    }
    AmbientDiag.forget(ctx)
    if (p.getBoolean("active", false) && !before("workoutSeq", "workoutLink")) {
      val held = HeldStore.read(ctx, System.currentTimeMillis())
      if (held != null && !LogFlow.sameWorkout(held, read(ctx))) HeldStore.drop(ctx)
      obeyed(p.edit())
      Log.i(TAG, "forget from the phone: a workout that it does not mean is open and stays")
      return
    }
    // The rest of a new workout can come before the workout itself.
    val newerRest = p.getLong("endsAt", 0L) > 0L && !before("restSeq", "restLink")
    val keep = if (newerRest) KEPT_AT_CLEAR + REST_KEYS else KEPT_AT_CLEAR
    HeldStore.drop(ctx)
    WorkoutStarted.forget(ctx, at)
    val e = p.edit()
    for (key in p.all.keys) if (key !in keep) e.remove(key)
    obeyed(e)
    WorkoutLive.sync(ctx, false)
    if (!newerRest) {
      RestAlerts.restCleared(ctx)
      RestAlerts.workoutEnded(ctx)
    }
    RestAlerts.overTapped(ctx)
    publish(ctx)
    Log.i(TAG, "forget from the phone: the watch's copy is gone")
  }

  /** R-1270: an item from before the erase, read after its "forget". */
  private fun erased(p: android.content.SharedPreferences, seq: Long, link: String): Boolean =
    WatchLink.erased(seq, link, p.getLong("clearUpTo", 0L), p.getString("clearUpToLink", "") ?: "")
```
   **In `onRest` and in `onWorkout`** (WEAR/WatchState.kt:293 and :367) this block stands directly after the block of `if (!WatchLink.accept(...))`. In `onRest`:
```kotlin
    // R-1270: only an item that STARTS a rest; one that ends a rest is always read, or an old rest would run on in a new workout.
    if (endsAt > 0L && erased(p, seq, link)) {
      Log.i(TAG, "rest item dropped: seq $seq is from before the erase")
      return
    }
```
   In `onWorkout` the same with `if (active && erased(p, seq, link)) {` and the text "workout item dropped: …"; its comment is "R-1270: only an open workout; the closing item is read, it holds no name, no time and no colour (WearSync.clearWatch)."
   With a newer open workout the rest stays without a question: it can be one that the watch began itself (`startLocalRest`), which has no number of its own. A rest of the old workout is ended by the closed rest that the phone sent, also when that comes after the "forget". `Bridging.sync` is not needed, because the lock does not change.
7. **Two small stores.** WEAR/WorkoutStarted.kt:
```kotlin
  /** R-1270: the phone's data was erased at [at]: which workout was opened here goes too. A later start stays, or its item would open the watch twice. */
  fun forget(ctx: Context, at: Long) {
    val p = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    synchronized(this) {
      if (p.getLong("handled", 0L) > at) return
      cancel(ctx)
      p.edit().clear().commit()
    }
  }
```
   WEAR/AmbientDiag.kt (the stub `clean` stays as it is: a test of R-695 expects that it does nothing yet):
```kotlin
  /** R-1270: the phone's data was erased: the diary goes, here and its copy in the Data Layer. Never throws. */
  fun forget(ctx: Context) {
    val app = ctx.applicationContext
    app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY).commit()
    lastPush = 0L
    try {
      val uri = Uri.Builder().scheme(PutDataRequest.WEAR_URI_SCHEME).path(PATH).build()
      Wearable.getDataClient(app).deleteDataItems(uri).addOnFailureListener { e -> Log.w(TAG, "diag copy not deleted", e) }
    } catch (e: Exception) {
      Log.w(TAG, "diag copy not deleted", e)
    }
  }
```
   The watch keeps its permissions and `forgeai_watch_ui` (which questions were asked, how often the tip showed, which news was read): nothing about training, and he is not asked again. ForgeListenerService and the manifest do not change (`pathPrefix="/forge"`, line 86, wakes the app also when it is closed).
8. **The list of the link's keys.** test/fixtures/watch-link-contract.json, in `items`, after `/forge/workout`:
```json
"/forge/clear": [
  { "key": "upTo", "type": "number", "writer": ["WearSync.clearWatch"], "absentMeans": "0 = no number is named: an open workout and a rest stay", "since": "this change" },
  { "key": "upToLink", "type": "text", "writer": ["WearSync.clearWatch"], "absentMeans": "empty = the install of upTo is not known: an open workout and a rest stay, but for those of an older watch app", "since": "this change" },
  { "key": "at", "type": "number", "writer": ["WearSync.clearWatch"], "absentMeans": "0 = the time of the erase is not known: the note which workout opened the watch stays", "since": "this change" },
  { "key": "seq", "type": "number", "writer": ["WearSync.flush"], "absentMeans": "0 = always apply the item (a test push)", "since": "this change" },
  { "key": "link", "type": "text", "writer": ["WearSync.flush"], "absentMeans": "empty = an older phone app: only the higher seq counts", "since": "this change" }
]
```
   test/tracker/watchContract.test.ts: `const CLEAR_ITEM = '/forge/clear';`; `PHONE_WRITERS` gets `'WearSync.clearWatch': [CLEAR_ITEM]`, and `'WearSync.flush'` also `CLEAR_ITEM`; `WATCH_READERS` gets `'WatchSync.clear': [CLEAR_ITEM]`, and `'WatchSync.apply'` also `CLEAR_ITEM`; `VALUES` gets `'s.seq': { type: 'number', proof: [['WearSync.kt', 'val s = WearLink.next(ctx)'], ['WearLink.kt', 'class Stamp(val id: String, val seq: Long)']] }`, `'s.id'` with the type 'text' and the same proof, and `'System.currentTimeMillis()': { type: 'number', proof: [] }`. In "finds a key that is gone …" the last line expects 3 in place of 2: three items carry `seq` now.

**Source of truth:** the phone, for the erase. The watch has a copy; `/forge/clear` stays in the Data Layer as its newest state, and the watch remembers the last one it obeyed (`clearSeq`, `clearLink`). It is read when it arrives, and each time the watch app opens (`WatchSync.refresh`).

## 3. The hard cases
| Case | What happens | Why |
|---|---|---|
| Watch away for two days | It forgets when it is near the phone again, also with MettleUp closed on the watch | An item waits in Google Play services on the phone, a message would be lost |
| A new workout, its rest and the "forget" come together, in any order | The new workout, its rest and its set stay; the diary, the old set and the old times go | `workoutSeq` and `restSeq` are over `upTo` |
| The "forget" is sent late: Play services paused, or the send failed and goes again after 30 seconds | The same, although its own `seq` is now higher than the one of the new workout | `upTo` was taken at the erase; `seq` only says whether this "forget" was read already |
| Erase while a rest runs | The rest and the workout end first, the "forget" goes after them. No open workout is sent after it, and one that is still on its way is not read any more | `erase` calls it after `resetInMemoryState`; the watch remembers `clearUpTo` and reads no open state up to it (`erased`) |
| The workout cannot be closed on the phone (a write fails) | It is closed once more. When that fails too, no "forget" goes; the erase says "Something went wrong." with "Try again" | Else its next change would bring the erased exercise back to the watch |
| A new watch, or a watch app that was installed again, reads the "forget" first and then the old open workout that Play services still hold | The old workout is not read | `clearUpTo` is kept also when the watch knew nothing of this phone |
| Erase during "How hard was it?" | The question ends, the set is not sent | The workout is not open any more: `SetSender.send` and `resume` let it go (R-1160, R-1170) |
| The "forget" is read again later (each start of the watch app) | Nothing | `WatchLink.accept`: not newer than `clearSeq` |
| MettleUp was installed again, or the watch follows another phone (another person, another account), and an old "forget" comes, also one that a backup brought to the new install | An open workout and a rest of the other install stay, whenever they began | `upToLink` names the install of the erase; a state with another `link` is never wiped (`writtenBefore`). The watch knows no account: it knows the install, and no two phones have the same |
| No Wear OS service on the phone for over 6 hours, and the app was closed | The "forget" is sent at the next start of the app | `restore` never drops it |
| Old watch app | It ignores the item and keeps its copy, as today. After its update it reads the stored item at its first start and forgets then; a workout open since the erase stays | `apply` returns for an unknown path; its numbers have no `link` yet, but follow the same clock |
| Old phone app, new watch app | No "forget" ever comes; nothing changes | |
| Member without MettleUp Plus | The watch is cleared, and asks nothing afterwards | `clearWatch` does not ask for the lock; `lastLocked` stays |
| "Try again" after a failed erase | A second "forget" goes, with higher numbers. Nothing more to forget | |
| "Delete my account" on the page "Erase all data" | The phone is cleared, so the watch is too | DataCard.tsx:223, then the same `erase` |
| "Delete my account" on the backup page | The watch keeps its copy | The phone keeps its workouts there (account.ts:234); the watch follows the phone |
| Sign out | The watch keeps its copy | `signOutAccount`: "the workouts stay" (account.ts:204-206); `erase` is not called |
| No watch, or no Wear OS on the phone | Nothing to see; the erase does not fail | `put` keeps the item and never throws |

**Known limits.** The watch gives no sign that it is cleared, and the phone does not wait for it. The diary begins again with the next screen event. If Android ends the app in the second between the wipe and the "forget", none is sent. If MettleUp is removed from the phone right after the erase, before the watch is near, the item can go with it, and the watch keeps its copy until the watch app is removed. A workout that another install left open on the watch stays until that phone, or a new workout, closes it. The closed rest and the closed workout that go beside the "forget" are read as every closing item of another install is today: they close an open workout of that watch (an old phone that still reaches it; a Finish there does the same). The deleted diary item is also one of the signs that this watch has our app: with a watch app of 0.76.0 or older, or a watch that is away, the phone can offer the install again until the watch's next screen event. An old watch app writes its diary again after the erase; the phone has it until the watch app is updated.

## Who sees what
| Who | What he sees | What he can do |
|---|---|---|
| Member who erases, both apps new | On the watch "Start a workout on your phone", in orange | Start fresh; no question comes back |
| Member who erases, old watch app | As today; the watch forgets after its next update | Update the watch app |
| Member who erases, no watch | Nothing new | The same as today |
| Member who signs out | Nothing new, on both | The same as today |
| iPhone member, gym, staff, trainer, HQ | Nothing new | The same as today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member erases on the phone | His watch | "Start a workout on your phone" | The item `/forge/clear` | 5 seconds when near; else when it is near again |
| Member erases, then starts a workout | His watch | The new workout | The workout item of today | As today, before or after the "forget" |

## Impact map
Made by reading the files named here. The main chat ran the impact scan on 25 Dec 2026, on the built branch; its list is `impact-scan.txt`, and the last four rows come from it; task 1.1 says what the builder does with it.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `erase` in the onboarding store | "Erase all data", "Start over on this phone", "Delete my account" on that page; "Try again"; the erase link on the sign-in page of a phone with old workouts (SignFirst.tsx) | still works: the other erase steps ("Erase all data"; "Start over on this phone"; "Delete my account" on that page; "Try again") | onboardingStore.test.ts (the only file that runs the store's `erase()`) |
| `retryEraseLeft` | The next start after an erase that left something | still works: the other erase steps | eraseQuietRetry, eraseLeftBehind |
| `resetInMemoryState` | Loading the demo, finishing the welcome (they get no "forget") | still works: the other erase steps (Loading the demo and finishing the welcome run the same reset and send no "forget") | onboardingStore.test.ts, demoSandbox.test.ts |
| `WearOutbox.restore` | Each state that waits for the watch over a restart of the app | still works: a normal workout after an erase (each state that waits for the watch over a restart of the app is taken back for 6 hours, as today) | WearWireTest, the outbox cases |
| `WatchSync.apply`, `WatchState` | Rests, the end buzz, "Workout saved", the kept set, the lock | still works: a normal workout after an erase (rests; the end buzz; "Workout saved"; the kept set; the lock) | WatchLinkTest, SetSenderTest, WatchLockTest (all run again) |
| `WorkoutStarted` | Opening the watch app at a start, its card | still works: a normal workout after an erase (opening the watch app at a start; its card) | WatchLinkTest, the opening cases |
| The key list of the link | Every item and message between phone and watch | still works: a normal workout after an erase | watchContract.test.ts |
| `signOutAccount`, `deleteAccount` | The backup page, the under-18 sign-out | Signing out on the phone (the backup page; the under-18 sign-out) | eraseClearsWatch.test.ts, the negative case |
| `AmbientDiag.forget` (F-watch-114, F-watch-115) | The dim screen in a workout; the screen diary for support | still works: a normal workout after an erase (the dim screen in a workout; the screen diary for support starts again, empty) | WatchLinkTest `anEraseClearsTheWatch`; watchDiag.test.ts |
| The gym's colour on the watch (F-watch-117, F-phone-1214) | Each page of the watch | still works: a normal workout after an erase (each page of the watch gets the colour with the next workout or rest that the phone sends) | WatchLinkTest `anEraseClearsTheWatch`, `aNewWorkoutSurvivesTheForget` |
| `WearSync`, `WearWire` (F-phone-1212, F-phone-1213) | The live workout on the watch; the watch's buttons that log on the phone | still works: a normal workout after an erase (the live workout on the watch; the watch's buttons that log on the phone) | WearWireTest, ClosedAppDoneTest, watchContract.test.ts |
| `ForgeRestModule` and `restCard.ts`: one new function each, `clearWatch` (F-phone-614, 615, 617, 1200, 1202, 1203) | The rest card; the alert and its sounds; the card of an open workout | none: nothing that exists there changes, one function is added at each end | restCard.test.ts, the native tests of forge-rest (all run again) |

## Test cases
In `WatchLinkTest` the "forget" goes through the helper that is there, `hand("/forge/clear", m, fresh)`, so it passes `WatchSync.apply` as a real item. New helper: `private fun clearItem(from: FakePhone, upTo: Long = from.seq, upToLink: String = <the link of from>, at: Long = now()): DataMap` with `upTo`, `upToLink`, `at`, `link`, and `seq` = a counter of the test that starts at 1,000,000, so the "forget" always has a higher number than any workout.
- **T1 (E1, E3):** `anEraseClearsTheWatch`: a workout with a rest, a diary, a kept set, a gym colour and a start that opened the watch; first the test says that all are there; then the "forget", one time fresh and one time as a stored item: no workout, no rest, no alarm, no card, no buzz, the colour null, `HeldStore.read` null, `AmbientDiag.text` "", "forgeai_watch_open" empty. "forgeai_watch_ui" is not touched.
- **T2 (E4, negative):** `aNewWorkoutSurvivesTheForget`: on the watch stands the old workout with its rest; then the "forget" (made first, so with the old `upTo`), the new workout and the new rest come in each of the 6 orders. Each time: the new workout is open and its set can be logged, its rest ends at its own time and buzzes once, the watch opens one time, the diary is empty; a kept set of the old workout is gone and one of the new workout is there. The new phone's `workoutStart` is `at` + 1 second (FakePhone's own is 10 minutes ago, which is before the erase). Also: the new workout with a rest that the watch began itself (`WatchState.startLocalRest`) stays. Also: the message `/forge/open` with the new start, then the "forget", then the new workout: `openings()` is 1. Also: the new workout, the "forget", then the closed rest of the old workout: the old rest ends, no buzz.
- **T3 (E4, E5, E6, negative):** `anOldForgetNeverComesBack`: the same item again, fresh and stored, with a new workout open: nothing changes. `aForgetNeverTouchesAnotherPhone` (the main manager's test: phone and watch belong to two people): on the watch stands an open workout of `install-b` with a rest and a kept set; the "forget" of `install-a` comes, one time with a workout of b that started before `at`, one time after, and with an `upTo` over every number of b: workout, rest and kept set stay, and b's next set is logged. The same with a "forget" that is sent with b's `link` and holds a's number (`upToLink` = `install-a`, the backup case). `aWatchAppThatWasUpdated`: the stored state has no `link`: a workout with a number over `upTo` stays, one under it goes. `WatchLinkRuleTest.theForgetKnowsWhatWasBefore`: `writtenBefore` and `erased`, each with the number equal, one lower and one higher, the same link, another link and no link, and `erased` with number 0.
- **T4 (E2):** `SetSenderTest.anEraseDuringTheQuestion`: `WatchSync.clear` comes while the question is up, before the closed workout: nothing is sent, nothing stays in `HeldStore`. `WatchLinkTest.anOldStateAfterTheForgetIsNotRead`: after the "forget" the open workout and the rest of before come, with their old numbers: the watch stays empty and opens nothing; the next workout of the phone is read. The same on a watch with empty stores: the "forget" first, then the old open workout. And with a new workout open: an old rest that comes late starts nothing. `theWorkoutIsClosedDuringTheQuestion` stays as it is.
- **T5 (E8):** `WatchLockTest`: a locked workout, closed, then the "forget": `lastLocked` is still true and `WatchAsks.alertsLeft` false; with no lock before, false as today.
- **T6 (E1, E2, phone):** onboardingStore.test.ts: the fakes write their name in one list: `erase()` gives rest, workout, watch in this order, each one time (`h.state.resets` 1). When `eraseWatchCopy` gives ['watch'], `erase()` gives it back and the screen stays; with `lastTry`, `keepEraseLeft` gets it. When `eraseAllData` throws, the watch is not told. The stand-in of the workout store gets `active` (false as a start value): `discard` throws one time: it is called again and the order is rest, workout, workout, watch; it throws two times with `active` true: `erase()` gives ['watch'] and the watch is not told. `notifAudit.test.ts`: a rest runs, the rest is skipped and the workout is thrown away: the last call is "clear", and none follows in the next 2 seconds.
- **T7 (E1, E6 and the two negatives):** new `test/onboarding/eraseClearsWatch.test.ts`: `eraseWatchCopy()` calls `clearWatch` once and gives []; when it throws one time it is called again and gives []; when it throws twice it gives ['watch']; `retryEraseLeft` with 'watch' kept and no profile calls it, with a profile not. With an older native part (no `clearWatch`) nothing throws; when the native part gives `false`, it counts as failed. After `clearWatch` the next `syncWatchAccent` hands the same colour over again. Negative: the texts of src/cloud/account.ts and src/onboarding/db/dataActions.ts do not hold `clearWatch` or `eraseWatchCopy`.
- **T8 (E1, E7, phone's native part):** new RESTTEST `ClearWatchTest.kt`, with the sending paused as in ClosedAppDoneTest.kt:44-47: a colour, a start time, an open workout and a rest were set before; after `WearSync.clearWatch` the outbox holds a rest with `endsAt` 0, a workout with `active` false, title "", accent "" and no `workoutStart`, and `/forge/clear`, whose `upTo` is lower than the next number of `WearLink.next` and whose `upToLink` is the id of `WearLink.next`. The same with the lock set. Then a new workout is offered: it stands in the outbox beside the "forget". `WearWireTest`: `restore` with a text of 7 hours ago, and with one from "tomorrow", gives back only `/forge/clear`; a text of 5 hours ago gives back all, as today.
- **T9 (all):** `watchContract.test.ts` with the new list (design 2.8).

**Red first.** The first commit holds only tests that use names which exist today, so everything compiles and each red has one cause.

| Check | In the first commit |
|---|---|
| ci.yml, job `mobile`, step "Typecheck (mobile)"; the jobs `check`, `panel`, `journeys`, `database`, `razorpay-test-mode` | Green |
| ci.yml, job `mobile`, step "Unit tests (mobile)", and job `mobile-zones` | Red: T6 in onboardingStore.test.ts (not the case where `eraseAllData` throws), and T9: the cases about the paths and about the keys that are still written. Green: the new case in `notifAudit.test.ts` (it proves an order that is there today), all other cases |
| ci.yml, job `watch-tests`, and wear-build.yml, job `build` | Red: T1, and T2 and T3 where they say that something old is gone. wear-build.yml is not run for this commit; `watch-tests` shows it |

T4, T5, T7, T8 and `WatchLinkRuleTest` come with the repair: they need the new code.

**User states.** Workout open, closed, paused, rest running, question open: E1, E2. Watch near, away, app closed on it: E1, E3. Phone app killed after the erase: E7. Second phone, new install: E5. No Plus: E8. No watch, iPhone: E1. Signed out, no gym: the erase is the same. Slow network, plan expired, kg and lb: no, nothing here goes over the internet or shows a number.

**Cloud time:** 2 runs of ci.yml (the red tests, then the whole branch), 1 of wear-build.yml and one more when the review changes something, 1 run of the phone part ue. **Unproven in the cloud:** the real Bluetooth way of the "forget". **His 2-minute check after the release:** on a test phone, start a workout, log one set from the watch, then erase: the watch says "Start a workout on your phone" in orange.
