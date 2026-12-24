# Review of crashes-that-we-miss (goldfish-critic, fresh, 24 Dec 2026)

"Suspected" = about React Native, Expo or Apple internals, which are not installed in the work folder.

## Must fix
1. iPhone reports lost (suspected, likely). Apple delivers right after the start, so a report written between `collect()` and `done()` is deleted unread (D4). Repair: under one lock, `collect` moves the file to a "reading" name, `done` deletes only that one, and JS listens for `onCrash` before its first `collect`.
2. The Swift part does not compile as written (suspected, near certain). An Expo `Module` is no `NSObject`, which `MXMetricManagerSubscriber` needs. Repair in D4 and 3.1: a separate `CrashSubscriber: NSObject`, strongly held by the module.
3. Scrambled Android names (proven: apps/mobile/android/gradle.properties:67; D10 keeps only `com.forgeai`). Library error classes and places change per build: the "own" filter misses them and each release opens new alerts. D2's `JavascriptException` check may also fail (double reports). Repair: `-keepnames class * extends java.lang.Throwable`, class-name keeps for `com.facebook.react.**`, `expo.modules.**`, `com.swmansion.**`, and `-renamesourcefileattribute SourceFile`. Measure the size again.
4. Different crashes merged on the phone (proven by D6 and 1.5). The key is screen plus message, but phone-part messages carry no place. Repair: app version and the first 3 places join the key.
5. Test phones alert us as members (proven). qa-conditions.yml:126, qa-journeys.yml:99 and store-shots.yml do not carry `crashTest`. Repair: add it to all three.
6. "Came back" cannot work on iPhone (proven: D5 against `crashShape`, deploy/panel/crash.js:44). Offsets change every build. Repair: say so in the owner summary, D9 and the scenario.

## Should
- Resend rule: D6 says no repeat in a run, D7 sends again after `collect`. One shared "stopped" flag and one in-flight set.
- Planned-crash rule: `do=js` also logs JS ERROR lines, which stay red; the "ANR in" line has no app process number; JS cannot know its own number. Specify each finding type in qa_report.py and log the number natively.
- False "came back": the mark stays at the first version while newer versions crash. Update it silently while the alert is open.
- Growth undercounts: one gym Wi-Fi counts as one phone (crash.js:139). Say "at least", start at 5.
- Owner summary promises too much: swiping away a frozen app is not reported; some Android 11+ phones report memory kills as reason 2, which is ignored; a screen-code error before our reporter loads is skipped by both readers.
- iPhone fields: pass `applicationVersion` from Swift. Match `8badf00d` in any letter case and as decimal 2343432205.
- Slow start (suspected): run `collect` on `Dispatchers.IO`.
- Privacy: the retention row (docs/legal/privacy.body.html:235) and its Hindi twin also need "up to 30 days on your phone".

## Checked and right
Erase covers the three cache files (eraseDevice.ts:86). The server of today accepts the new labels and `0.87.0+123`, and answers 429 and 503 as the plan expects. No other crash handler or second process in our own code (library handlers not checked). Release builds use app.json as committed. The first-start stamp, the stamp before trace reading and the ignored exit reasons are sound. iPhone minimum 18.0.

## Answers, 24 Dec 2026 (all taken into the plan; "suspected" points checked in the sources)

Must fix
1. True. Apple's page of `MXMetricManager`: diagnostic reports come "immediately", and past reports of an earlier app run are not given again. A waiting file and a reading file under one lock; JS listens before the first `collect` (D4, D7, tasks 1.2, 4.6).
2. True. `BaseModule` in expo-modules-core (SDK 56) is a plain class; Apple's protocol needs `NSObjectProtocol`. Separate `CrashSubscriber: NSObject`, held by the module (D4, 2.1).
3. True for the names. Keep rules added, for method names too, because a place is class plus method (D10). Not true for `JavascriptException`: React Native 0.85.3 keeps it with `@DoNotStrip` and its consumer rules. A place no longer holds a file name (D5). Size measured in 3.1.
4. True. App version and the first 3 places are in the key (D6, 4.1).
5. True. The word is in all five workflows; store-shots.yml had no such step and gets one (D8, 7.1).
6. True, and also for deep Android crashes without a function name. Said in the owner summary, D9, the spec and in the alert itself.

Should
- Resend rule: one shared state for the run (D6, 4.1).
- Planned crash: a table for each find in D8; Kotlin writes the process number (7.2).
- False "came back": the mark follows without a comment while the alert is open; the query is by version (D9, 5.1).
- Growth: starts at 5, says "at least" (D9).
- Owner summary: the three holes are named. Android's page confirms reason 2 for memory on some phones (D1).
- iPhone fields: version and build come from Swift; the freeze code is read in three forms (D4, 4.4).
- Slow start: true, Expo runs all async calls of all modules on one queue. `collect` has its own (D4).
- Privacy: the keeping-time row, English and Hindi (D11, 6.1).

Found during the repair
- D4 had the wrong field for the crashed thread: in AOSP `tombstone.proto` `pid` is 5 and `tid` is 6. Repaired, with a test (1.2).
- Android has a newer reason 17, stopped by the memory limiter. Treated like reason 3 (D1).
- The laptop cannot compile, so section 3 is a cloud build right after the native parts.
