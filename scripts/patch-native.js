#!/usr/bin/env node
/**
 * Runs after every `npm install` / `npm ci` (root "postinstall"), so the cloud build compiles the
 * patched library code. Each patch swaps one exact block of a library's source for a fixed one.
 * Already patched: nothing to do. Neither the old block nor the fixed one found (the library was
 * upgraded): the install FAILS on purpose, so someone checks whether the new version still needs it.
 *
 * 1. expo-task-manager 56 TaskService (Android): a race that crashed the app when a gym message
 *    push arrived (qa-journeys run 41012405375, J3: NullPointerException in TaskService.executeTask
 *    from FirebaseMessagingDelegate). executeTask runs on Firebase's thread and reads sEvents twice
 *    (get() == null, then get() again); notifyTaskFinished runs on the main thread and can remove
 *    the same key in between, so the second get() is null and .add() crashes. Both sides now hold
 *    one lock on sEvents and read the list once; the two other places that touch sEvents (the 2 s
 *    delayed check, the app-load failure) take the same lock.
 *
 * 2. expo-modules-core 56 SharedObjectRegistry (Android): F443 / TF-138 (20 Dec 2026). Every native call that
 *    takes a shared object (a database link, a statement, a file) looks its id up in `pairs`, a plain map.
 *    add() and delete() change the map under synchronized(this), but toNativeObject(), its helper
 *    ensureWasNotRelease() and toNativeObjectOrNull(js) read it with NO lock, on the modules-queue thread
 *    (async functions convert their arguments there) while the JS thread keeps adding objects. A read
 *    during a map resize misses a live id: "Cannot use shared object that was already released" (the
 *    profile photo start check, workout reminders, the account load) or "doesn't contain valid id"
 *    (R-1051, F346: "MettleUp could not start"). Now every read takes the same lock. The iPhone copy
 *    already reads under its lock (state.withLock), so it needs no patch.
 */
const fs = require('fs');
const path = require('path');

const PATCHES = [
  {
    pkg: 'expo-task-manager',
    file: 'node_modules/expo-task-manager/android/src/main/java/expo/modules/taskManager/TaskService.java',
    swaps: [
      {
        old: `    boolean isFirstEvent = sEvents.get(appScopeKey) == null;
    final List<String> appEvents;
    if (isFirstEvent) {
      appEvents = new ArrayList<>();
      appEvents.add(eventId);
      sEvents.put(appScopeKey, appEvents);
    } else {
      appEvents = sEvents.get(appScopeKey);
      appEvents.add(eventId);
    }
`,
        new: `    // MettleUp patch (scripts/patch-native.js): one read under one lock, see there.
    final boolean isFirstEvent;
    synchronized (sEvents) {
      List<String> appEvents = sEvents.get(appScopeKey);
      isFirstEvent = appEvents == null;
      if (isFirstEvent) {
        appEvents = new ArrayList<>();
        sEvents.put(appScopeKey, appEvents);
      }
      appEvents.add(eventId);
    }
`,
      },
      {
        old: `    List<String> appEvents = sEvents.get(appScopeKey);

    Log.i(TAG, "Finished task '" + taskName + "' with eventId '" + eventId + "'.");

    if (appEvents != null) {
      appEvents.remove(eventId);

      if (appEvents.isEmpty()) {
        sEvents.remove(appScopeKey);
`,
        new: `    // MettleUp patch (scripts/patch-native.js): the same lock as executeTask.
    boolean lastEvent = false;
    synchronized (sEvents) {
      List<String> appEvents = sEvents.get(appScopeKey);
      if (appEvents != null) {
        appEvents.remove(eventId);
        if (appEvents.isEmpty()) {
          sEvents.remove(appScopeKey);
          lastEvent = true;
        }
      }
    }

    Log.i(TAG, "Finished task '" + taskName + "' with eventId '" + eventId + "'.");

    {
      if (lastEvent) {
`,
      },
      {
        old: `          if (!sEvents.containsKey(appScopeKey)) {
            invalidateAppRecord(appScopeKey);
`,
        new: `          final boolean gone;
          synchronized (sEvents) {
            gone = !sEvents.containsKey(appScopeKey);
          }
          if (gone) {
            invalidateAppRecord(appScopeKey);
`,
      },
      {
        old: `        if (!success) {
          sEvents.remove(appScopeKey);
`,
        new: `        if (!success) {
          synchronized (sEvents) {
            sEvents.remove(appScopeKey);
          }
`,
      },
    ],
  },
  {
    pkg: 'expo-modules-core',
    file: 'node_modules/expo-modules-core/android/src/main/java/expo/modules/kotlin/sharedobjects/SharedObjectRegistry.kt',
    swaps: [
      {
        old: `  internal fun toNativeObject(id: SharedObjectId): SharedObject {
    val native = pairs[id.ensureWasNotRelease()]?.first
    return native ?: throw InvalidSharedObjectIdException()
  }
`,
        new: `  internal fun toNativeObject(id: SharedObjectId): SharedObject {
    // MettleUp patch (scripts/patch-native.js): read under the lock add() and delete() write under.
    val native = synchronized(this) { pairs[id.ensureWasNotRelease()]?.first }
    return native ?: throw InvalidSharedObjectIdException()
  }
`,
      },
      {
        old: `    val id = SharedObjectId(js.getProperty(sharedObjectIdPropertyName).getInt())
    return pairs[id]?.first
  }
`,
        new: `    val id = SharedObjectId(js.getProperty(sharedObjectIdPropertyName).getInt())
    // MettleUp patch (scripts/patch-native.js): the same lock.
    return synchronized(this) { pairs[id]?.first }
  }
`,
      },
      {
        old: `  private fun SharedObjectId.ensureWasNotRelease() = apply {
    if (!pairs.contains(this) && value != 0 && value < currentId.value) {
      throw UsingReleasedSharedObjectException()
    }
  }
`,
        new: `  private fun SharedObjectId.ensureWasNotRelease() = apply {
    // MettleUp patch (scripts/patch-native.js): the same lock (a JVM lock is re-entrant, so the call from
    // toNativeObject, which holds it already, is fine).
    synchronized(this@SharedObjectRegistry) {
      if (!pairs.contains(this) && value != 0 && value < currentId.value) {
        throw UsingReleasedSharedObjectException()
      }
    }
  }
`,
      },
    ],
  },
];

/**
 * Apply one patch's swaps to a file's text (LF line ends). PURE: logs nothing, writes nothing.
 * failed: a swap's old block is not there exactly once and its fixed block is not there either (the
 * library changed); then `text` is the input unchanged, never a half-patched file.
 */
function applySwaps(text, swaps) {
  let out = text;
  let changed = false;
  for (const s of swaps) {
    if (out.includes(s.new)) continue;
    if (out.split(s.old).length !== 2) return { text, changed: false, failed: true };
    out = out.replace(s.old, s.new);
    changed = true;
  }
  return { text: out, changed, failed: false };
}

function main() {
  const root = path.resolve(__dirname, '..');
  let failed = false;
  for (const p of PATCHES) {
    const file = path.join(root, p.file);
    if (!fs.existsSync(path.join(root, 'node_modules', p.pkg, 'package.json'))) {
      console.log(`[patch-native] skip, not installed: ${p.pkg}`);
      continue;
    }
    if (!fs.existsSync(file)) {
      console.error(`[patch-native] FAILED: ${p.pkg} is installed but ${p.file} is gone (library upgraded?).`);
      failed = true;
      continue;
    }
    const raw = fs.readFileSync(file, 'utf8');
    const crlf = raw.includes('\r\n');
    const r = applySwaps(crlf ? raw.replace(/\r\n/g, '\n') : raw, p.swaps);
    if (r.failed) {
      console.error(`[patch-native] FAILED: ${p.file} changed (library upgraded?). Check whether the patch is still needed.`);
      failed = true;
      continue; // never write a half-patched file
    }
    if (r.changed) {
      fs.writeFileSync(file, crlf ? r.text.replace(/\n/g, '\r\n') : r.text);
      console.log(`[patch-native] patched ${p.file}`);
    } else {
      console.log(`[patch-native] already patched ${p.file}`);
    }
  }
  return failed ? 1 : 0;
}

module.exports = { PATCHES, applySwaps };

if (require.main === module) process.exit(main());
