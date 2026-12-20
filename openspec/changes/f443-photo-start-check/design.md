# Design: f443-photo-start-check

## Cause (proven from the code and the logs)

- Run 50594850214, part G, logcat 08:06:09.510 (app process 12873, started 08:06:08.154 after a force stop):
  `[ForgeErr] profile photo: start check failed` → `NativeDatabase.prepareAsync has been rejected` → `The 1st
  argument cannot be cast to type class expo.modules.sqlite.NativeDatabase (received class java.lang.Integer)` →
  `Cannot use shared object that was already released`. The account load and the restore check read the same
  database handle in the same moment and did not fail; every later read of the part passed.
- expo-modules-core 56.0.27, Android, `sharedobjects/SharedObjectRegistry.kt`: `pairs` is a plain `mutableMapOf`
  (LinkedHashMap, not thread-safe). `add()` and `delete()` change it inside `synchronized(this)`. But
  `toNativeObject(id)`, its helper `ensureWasNotRelease()` and `toNativeObjectOrNull(js)` read it with no lock.
- `functions/AsyncFunctionComponent.kt`: an async function (every expo-sqlite `prepareAsync`, `runAsync`, ...)
  converts its arguments inside `dispatchOnQueue`, on the modules queue thread, while the JS thread keeps adding new
  shared objects (each read makes a new NativeStatement). A read during a map resize misses a key that is there:
  - `pairs.contains(id)` false and `id < currentId` → `UsingReleasedSharedObjectException` "Cannot use shared
    object that was already released" (TF-138, F443; the reminders and `start/account` errors);
  - `contains` true but the get null → `InvalidSharedObjectIdException` "doesn't contain valid id" (R-1051, F346).
- iOS `ios/Core/SharedObjects/SharedObjectRegistry.swift` reads and writes `pairs` only inside `state.withLock`:
  iPhone has no such race.
- Other causes ruled out (critic, 20 Dec 2026): ids are never reused (`pullNextId` only counts up), so a handle that
  was really released, closed or garbage-collected would fail EVERY later read; later reads through the same
  `getDb()` handle passed. A Java map that grows publishes its new, empty table before it moves the entries, so an
  unlocked lookup in that moment misses a live id. Only lines 97, 113 and 129 of the stock file read `pairs` (or
  `currentId`) with no lock. Android expo-modules-core is compiled from source in every build (no .aar; only iOS
  ships prebuilt frameworks); the reused-phone-app key already includes scripts/patch-native.js.

## The exact patch (design D1)

Three swaps in `node_modules/expo-modules-core/android/src/main/java/expo/modules/kotlin/sharedobjects/
SharedObjectRegistry.kt`. The JS-thread calls (`js.hasProperty`, `js.getProperty`) stay OUTSIDE the lock. In the
extension function the lock is `this@SharedObjectRegistry`, never `this` (there `this` is the SharedObjectId value,
which would be no lock at all).

Swap 1, old:
```
  internal fun toNativeObject(id: SharedObjectId): SharedObject {
    val native = pairs[id.ensureWasNotRelease()]?.first
    return native ?: throw InvalidSharedObjectIdException()
  }
```
new:
```
  internal fun toNativeObject(id: SharedObjectId): SharedObject {
    // MettleUp patch (scripts/patch-native.js): read under the lock add() and delete() write under.
    val native = synchronized(this) { pairs[id.ensureWasNotRelease()]?.first }
    return native ?: throw InvalidSharedObjectIdException()
  }
```
Swap 2, old:
```
    val id = SharedObjectId(js.getProperty(sharedObjectIdPropertyName).getInt())
    return pairs[id]?.first
  }
```
new:
```
    val id = SharedObjectId(js.getProperty(sharedObjectIdPropertyName).getInt())
    // MettleUp patch (scripts/patch-native.js): the same lock.
    return synchronized(this) { pairs[id]?.first }
  }
```
Swap 3, old:
```
  private fun SharedObjectId.ensureWasNotRelease() = apply {
    if (!pairs.contains(this) && value != 0 && value < currentId.value) {
      throw UsingReleasedSharedObjectException()
    }
  }
```
new:
```
  private fun SharedObjectId.ensureWasNotRelease() = apply {
    // MettleUp patch (scripts/patch-native.js): the same lock (a JVM lock is re-entrant, so the call from
    // toNativeObject, which holds it already, is fine).
    synchronized(this@SharedObjectRegistry) {
      if (!pairs.contains(this) && value != 0 && value < currentId.value) {
        throw UsingReleasedSharedObjectException()
      }
    }
  }
```

## The lock checker (design D3)

`unlockedReads(src)` lives in the test file. It turns CRLF into LF, drops `//` comments, skips the declaration line
`internal var pairs = ...`, and walks each line's tokens in order: `synchronized(<anything>) {` pushes "locked", a
bare `{` pushes "open", `}` pops, and each word `pairs` seen while no "locked" entry is on the stack adds that line
(trimmed, once). So `return synchronized(this) {`, `synchronized(this) { pairs[id] }` on one line and
`}?.let { ... }` all work. On the stock file it returns exactly the 3 lines above. Because it cannot tell a wrong lock
object, test 3.3 also checks that the patched text holds `synchronized(this@SharedObjectRegistry)` inside
ensureWasNotRelease and that `js.getProperty` sits before the lock line.

## Decisions

| # | Decision | Why | Not chosen |
|---|---|---|---|
| D1 | Patch expo-modules-core's Android `SharedObjectRegistry.kt` through `scripts/patch-native.js` (runs after every `npm ci`, the cloud builds compile it): `toNativeObject` reads `pairs` inside `synchronized(this)`; `ensureWasNotRelease` wraps its check in `synchronized(this@SharedObjectRegistry)` (JVM locks are re-entrant); `toNativeObjectOrNull(js)` reads `pairs[id]` inside `synchronized(this)`. | Fixes the cause for every shared object (database, statements, files), not one caller. The lock is already used by `add`, `delete` and `toNativeObjectOrNull(id)`; the new blocks only read the map, call nothing outside, so no deadlock. The patch tool fails the install if the library changes, so an upgrade is checked by a person. | Retrying the photo check (hides one symptom); upgrading expo (no release with a fix found; SDK-wide upgrade is not a bug fix). |
| D2 | `scripts/patch-native.js` exports `PATCHES` and `applySwaps(text, swaps)` and runs its install step only when it is the main script. | So a unit test can apply the real swaps to the stock library text. Same behaviour as today when npm runs it. | A second copy of the swaps in the test (could drift). |
| D3 | The unit test `apps/mobile/test/native/sharedObjectLock.test.ts` checks the INSTALLED library file (`node_modules/expo-modules-core/.../SharedObjectRegistry.kt` from the repo root) for any read of `pairs` outside a `synchronized(...)` block; a negative test runs the same checker on the stock 56.0.27 text (fixture `apps/mobile/test/fixtures/expo-modules-core-56.0.27-SharedObjectRegistry.kt.txt`) and expects exactly the 3 unlocked reads. | Fails before (the installed file is stock), passes after (postinstall patched it in CI). The negative proves the checker is not blind. | A device-only race test (cannot run in vitest; the race is rare). |
| D4 | Keep the app's existing safety nets: the one reopen at start (R-1051), the reminders retry, every `[ForgeErr]` log line. | They are cheap and handle other causes; "never silence the error". | Removing them now. |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| Android shared object lookup (every expo module call that takes a shared object) | database reads and writes, workout logging, file system files, image picker results, audio (feedback voice), video (exercise demo), photo shrink | still works: database reads and writes at start-up and in a workout; still works: file and picker objects, audio, video and the photo shrink | ci.yml test job (vitest, all database tests), the landing robot's phone runs (workout logging parts, exercise demo, photo parts, crash scan) |
| Profile photo start check (R-917 / F325) | profile photo add, change, remove, reinstall restore | still works: the profile photo at start (add, change, remove, reinstall, fresh install with no photo) | test/tracker/profileBackupR917.test.ts; phone part A (fresh install, no photo) and uat-rel-r878-c-photos.yaml (photo sheet) in the robot's phone runs |
| scripts/patch-native.js (postinstall) | the expo-task-manager patch, every `npm ci` (ci.yml, qa-device.yml, ios.yml, release) | still works: the expo-task-manager patch and every install | the ci.yml "Install JS dependencies" step prints both patches; test/native/sharedObjectLock.test.ts |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| Member, Android, any state (new, returning, signed out, gym or no gym) | Nothing new; start-up checks no longer fail for a moment | Everything as before |
| Member, iPhone | Nothing new (the library already locked there) | Everything as before |

## Other side

none: no action on one surface changes another; the gym panel, HQ and servers are untouched.

## Source of truth and refresh

The phone's own SQLite database (unchanged). No screen refresh changes.

## Android and iPhone

Android gets the patch. iPhone needs none: its registry already reads under `state.withLock` (checked in
expo-modules-core 56.0.27, `ios/Core/SharedObjects/SharedObjectRegistry.swift`). The iPhone build still runs the
same postinstall (it patches only the Android source file).
