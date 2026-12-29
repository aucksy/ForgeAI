# Design

## D1. Every way the app can end

| How it ends | A crash? | Android 11+ | Android 10 and older | iPhone | Label |
|---|---|---|---|---|---|
| Error in our screen code | yes | as today, now also kept | same | same | `app`, `screen` |
| Uncaught Java or Kotlin error | yes | our handler writes a file | same | n/a | `android/java` |
| Deep (native) crash | yes | exit reason 5 | not seen | Apple report | `android/native`, `iphone/native` |
| Frozen until closed | yes | exit reason 6 | not seen | Apple report with code 0x8badf00d | `android/frozen`, `iphone/frozen` |
| Memory full, app on screen | yes | exit reason 3 or 17 with importance 100 | not seen | not seen | `android/memory` |
| Could not start | yes | exit reason 7 | not seen | Apple report | `android/start` |
| Memory full, app in the background | no, normal | ignored | - | - | - |
| Swiped away, force stop, update, permission change, any other reason (0, 1, 2, 8 to 16, 18) | no | ignored | - | no Apple report | - |

Exit reason 4 (Java crash) is ignored on purpose: our handler already has it, with the place. Source: Android `ApplicationExitInfo` reference; the deep-crash trace exists from Android 12, so on Android 11 the report has no place. The same page says that some phones report a memory stop as reason 2 (signal 9). Reason 2 has other causes too, so it stays ignored. A frozen app that is swiped away counts as closed by the member.

## D2. No crash is told twice

A fatal error in our screen code ends the app through the phone part as well. Android: the handler skips every error whose class name, or the class name of a cause, ends with `JavascriptException`. React Native's own rules keep this name in the release build (`@DoNotStrip`, consumer rules of 0.85.3). iPhone: skip when the exception name starts with `RCTFatalException` (React Native puts the error text behind it). The oldest iPhone system we support is 18.0, and Apple gives `exceptionReason.exceptionName` from 17. An error before our reporter has loaded is skipped here too; D7 makes that time as short as possible.

## D3. What crosses (privacy, an allow list)

Only these: kind, class name of the error, signal name, "on screen" or "in the background", code places, app version, days since the crash. Never: the message of an exception, the abort message, the description of an exit, registers, memory, log lines, open files, thread names, region, phone model, system version. The Android deep-crash file and Apple's report hold such things, so the native readers take named fields and never save or pass on a whole report. `RCTFatalException: <text>` holds our error text in the NAME, so Swift cuts an iPhone exception name at the first character that is not a letter, digit, `_` or `.` before it saves it, and JS cuts it again.

## D4. The native part: new local module `apps/mobile/modules/forge-crash`

Our own code, like `forge-billing`. No package. JS name `ForgeCrash`.

- `collect(): Promise<string[]>`: JSON strings. Android: `{"kind":"java|native|frozen|memory|start","name":"SIGSEGV","where":"on screen|in the background|","frames":["..."],"app":"0.87.0","at":1766550000000}`. iPhone: `{"kind":"apple","name":"<exception name, cut>","signal":11,"stop":"<terminationReason, 200 letters>","app":"0.87.0","build":"123","tree":<JSON of callStackTree>,"at":<ms>}`. `stop` is a text of the phone system; JS reads only the freeze code from it and never sends it.
- Two files, so nothing is lost: new crashes go into a waiting file. `collect` adds its lines to `mettleup-crash-reading.txt` in the cache folder (one JSON line for each crash, the newest 10 stay), then deletes the waiting file, and answers ALL lines of the reading file. `done()` deletes only the reading file. JS calls it after the reports are saved. One lock (static, for all copies of the module) covers `collect`, `done` and Apple's delivery. A crash between two steps can only give a line twice, and the key of D6 drops the second.
- Event `onCrash` (iPhone only, no content): Apple delivered a report after the start; JS collects again.
- `testCrash(kind)`: D8.
- `collect` runs on its own background queue: Android `AsyncFunction("collect") Coroutine { -> withContext(Dispatchers.IO) { ... } }`, iPhone `.runOnQueue(.global(qos: .utility))`. Expo's default queue is one queue for all modules, so a slow read there would hold back other parts at the start.

Android files (package `com.forgeai.crash`):
- `CrashStart.kt`: a `ContentProvider` in the module's manifest (`android:exported="false"`, authority `${applicationId}.crashstart`, `android:initOrder="1000"`), so it starts before React Native. It calls `JavaCrash.install(context)` and, on Android 11+, `setProcessStateSummary(versionName)` so that an exit carries the version that crashed. All in `try/catch (Throwable)`: it can never stop the app.
- `JavaCrash.kt`: an uncaught-exception handler. It writes the waiting file `cacheDir/mettleup-crash-java.txt` (one JSON line: time, version, class of the deepest cause, up to 12 `StackTraceElement` places; a new crash replaces the old file), then ALWAYS calls the handler that was there before.
- `ExitRead.kt`: `getHistoricalProcessExitReasons(packageName, 0, 16)`, only entries of the main process (`processName == packageName`) newer than the stamp in the preferences file `mettleup_crash`. The stamp is written with `commit()` BEFORE a trace is read, so a bad trace can break one start and never the next. Its lines go into the reading file like the others. No stamp yet: set it to now and tell only the exits that carry our own version summary (exits of older versions have none, and a crash that ended the very first start is not lost).
- `Tombstone.kt`: a small protobuf reader, at most 2 MB. It takes only `tid` (6; 5 is the process number), `signal_info` (10): `name` (2), and in `threads` (16) the entry of that `tid`: `current_backtrace` (4) with `rel_pc` (1), `function_name` (4), `function_offset` (5), `file_name` (6). Source: AOSP `debuggerd/proto/tombstone.proto`. `threads` is a map: each entry holds the key (1) and the thread (2). Every other field is skipped by its wire type; a broken one ends the read with what is there.
- `AnrTrace.kt`: at most 512 KB of the text; the block that starts with `"main"`; only lines that start with `at ` after trimming, written in the form of D5.

iPhone: `ios/ForgeCrash.podspec` (copy of ForgeBilling's, framework `MetricKit`) and `ios/ForgeCrashModule.swift`. An Expo `Module` is a plain Swift class, and Apple's `MXMetricManagerSubscriber` needs an `NSObject`. So the same file has a second class, `final class CrashSubscriber: NSObject, MXMetricManagerSubscriber`, with a closure `onCrash`. The module holds it in a stored property for its whole life, calls `MXMetricManager.shared.add(subscriber)` in `OnCreate` and `remove` in `OnDestroy`. `didReceive(_ payloads: [MXDiagnosticPayload])` goes through `crashDiagnostics` (optional) and adds one line for each crash to `caches/mettleup-crash-iphone.txt` (the newest 5 stay): `exceptionReason?.exceptionName` (inside `if #available(iOS 17.0, *)`), `signal`, `terminationReason`, `applicationVersion`, `metaData.applicationBuildVersion`, `callStackTree.jsonRepresentation()` (only the thread that crashed, else the first; the other threads are left out), and the payload's `timeStampEnd`. The line is made with `JSONSerialization`, not pretty-printed, so it stays one line. Then it calls the closure, which sends `onCrash`. Apple delivers at once after `add`, on its own thread, and does not promise a second delivery, so the file is written before the event. Hang, disk and processor reports are not used.

## D5. Code places (frames)

At most 12 lines. First up to 4 lines from our own app, in order, then the other lines in order. Reason: the server names a kind by the first 3 lines, and the top lines of a deep crash are the same for all crashes (`abort`).
- Own on Android: class starts with `com.forgeai.`, `com.facebook.react.`, `expo.modules.` or `com.swmansion.` (the names that D10 keeps); or a library file whose path holds `/data/app/` or `base.apk!`.
- Own on iPhone: binary `MettleUp`, `React`, `hermes`, `hermesvm` or `ReactNativeDependencies`.
- Java line: `com.forgeai.rest.RestCard.show:120`, with no file name: the release build replaces every file name, and the server blanks the line number when it names a kind. The true line comes from the mapping file of D10. A crash with no own line, only in a library with scrambled names, can open a new alert after a release; two alerts are better than two crashes in one. Library line: `libhermesvm.so name+12`; without a name: `libhermesvm.so +fkcn`. iPhone line: `MettleUp +fkcn`.
- `+fkcn` is the offset in hexadecimal with 0..f written as a..p. Reason: the server blanks digits when it names a kind and hides long numbers, so a plain number would put all iPhone crashes into one kind and lose the place. The daily check writes it back as `0x5a2d` in the alert.
- Order on iPhone: walk `callStackRootFrames[0]` and the first `subFrames` entry each time, in the stack with `threadAttributed: true` (else the first stack). Apple does not document which end is the crash. Rule: when the FIRST frame is in `dyld` or `libsystem_pthread.dylib`, reverse the list; else keep it. No frames: the report goes out without places.

## D6. The waiting reports: `apps/mobile/src/lib/crashOutbox.ts`

- File `mettleup-crash.json` in the cache folder: `[{ body, key, at }]`. The cache is not in a phone backup, so a new phone never sends the old phone's crash. "Erase" deletes it with no change: its cache step removes names that start with `mettleup` (`isPrivateCacheEntry`), and so also the three native files.
- A save writes `mettleup-crash.json.new` and moves it over the old file, because Expo's write empties the file first: a full phone keeps the old one whole. Only the new file is there (the app ended in the middle of the move): it is read.
- `add`: before any send, in one synchronous save. `key` = app version + screen + first 200 letters of the message + the first 3 places (stack lines after the message line). The same key is kept once. A message of the phone part has no place in it, so the places must be in the key. More than 10: the oldest goes. Older than 30 days: deleted, not sent. Each read sets a time after now to now, and saves it (a clock that was wrong). A crash from before a send of the same key in this run counts as saved (the phone part gave it twice); a new one is saved.
- A broken or missing file counts as empty. A failed write (full phone) is logged, and the send still runs.
- `sendCrash(body)` in `crashReport.ts` answers `sent` (2xx), `refused` (only 400 and 413), or `keep` (every other answer, no answer). 404, 5xx and no answer try the second address first. `postCrash` calls it and keeps its signature and its two-address order.
- The report leaves the phone file only after `sent` or `refused`.
- `crashBody` cuts a path before `main.jsbundle`, and any other path up to the app folder: one error then reads the same on each phone.
- `sendWaiting`: oldest first, one after the other. It runs up to three times in a run (D7), with ONE shared state for the run: at most 5 sends in all, a `stopped` flag, and the set of keys being sent now. The first `keep` of any send sets `stopped`, and no waiting report goes out in this run after that; the next start is the next try. A key that is being sent is skipped. A NEW screen-code crash always tries once by itself, also after `stopped`.
- A report that is sent on a later day gets one line, `sent 3 days after the crash`, as line 5 of the places, only when there are 4 or more lines. There it does not change the kind on the server.

## D7. Start order and a crash loop: `apps/mobile/src/lib/crashStart.ts`

`apps/mobile/index.js` imports `./src/lib/crashReport` and then `./src/lib/crashStart` as its FIRST two lines, before the theme, so an error in the theme code is caught too. Neither file imports a theme file.
1. `useCrashOutbox(outbox)` gives the reporter its file. 2. `sendWaiting()` runs at once. 3. JS listens for `onCrash`. 4. `collect()` runs, each report goes into the file, `done()`, then `sendWaiting()` again after the first one ended. `onCrash` runs step 4 once more, after the running one has ended, never beside it.
Nothing waits for these steps; the first screen is not held back. Every step has its own catch with a `console.warn('[crash] ...')`.

Crash loop at the start: each start tries first of all to send, the file holds each kind once, and the server counts one kind once a day for one address. A fatal screen-code error still waits up to 1.5 seconds for its report, as today. If a start dies before our code runs, the report stays and goes with the first start that lives, for example after an update.
In a development build nothing runs. A build without the module (old build, web): `collect` is skipped.

## D8. Proof on a cloud phone, never in a store build

The stand-in word `crashTest` in `extra.qaStandIns`, written into app.json only by the five workflows that build a test app: `.github/workflows/` `qa-device.yml`, `ios.yml`, `qa-conditions.yml`, `qa-journeys.yml` and `store-shots.yml` (this one has no such step yet; it gets one). Without the word a test phone alerts us as if it were a member. With it:
- `mettleup://qa-crash?do=java|native|freeze|js|apple|show` works (`src/app/qa-crash.tsx`). Without it the page goes back and does nothing, as `qa-fail.tsx`, and `testCrash` is never called.
- `testCrash('java')` throws `PlannedCrash` on the main thread; `native` sends signal 11 to our own process; `freeze` sleeps 40 seconds on the main thread in `PlannedCrash.freeze`. `js` only writes the log line, then JS throws in a timer. `apple` puts the sample of `test/fixtures/apple-crash.json` through the iPhone path.
- JS does not know its process number. So `testCrash` itself (Kotlin, `Log.i("ForgeCrashTest", ...)`) writes `[QA] planned crash pid=<pid> kind=<java|native|freeze|js>` before each crash. On iPhone `testCrash` does nothing.
- Reports of such a build never go to the live list. The sender asks `https://app.mettleup.fit/api/crash` with GET: an answer (405) counts as `sent`, no answer as `keep`. So airplane mode is tested for real and no row is written.
- `show` prints "Waiting: n", "Sent at this start: n" and one line for each: screen, message, first place, app version.
`apps/mobile/qa/qa_report.py`: crashes are never excused today. One narrow rule: a find is allowed only when its process number is in a "planned crash" line of part U1139's own log, and its time is not before that line. It is listed as `PLANNED CRASH`. Where each find has its number:

| Find | Process number | Allowed for kind |
|---|---|---|
| `APP CRASH` | `PID: <n>` on the `Process:` line of the block | java, js |
| `NATIVE CRASH`, "Fatal signal" line | `pid <n> (` in the text | native |
| `NATIVE CRASH`, `>>> ... <<<` line | `pid: <n>,` in the text (the head shows the crash writer) | native |
| `ANR in` | the line has none: `PID: <n>` in the next 3 lines | freeze |
| `JS ERROR`, `UNHANDLED JS ERROR` | head of the line (`entry_key`) | js |
| `DROPBOX REPORT` | `PID: <n>` in its first 6 lines | all four |
| `MAESTRO CRASH/ANR REPORT` | `PID: <n>` or `pid: <n>` in the file, folder `part-u1139` only | all four |

No number found, any other number, part or run, and every `CAUGHT ERROR` stay red. The final logcat follows the same rule with the numbers from the part's log.

## D9. The daily check: `scripts/watch/crashes.mjs` (runs from main in the private repo; that repo needs no change)

- The query groups by note, source AND version (limit 500 rows); JS joins the rows of one kind. Versions are compared by number ("0.100.0" is newer than "0.86.0"; the part after "+" does not count). A version that is not in this form never counts as "came back".
- Each alert ends with a hidden mark `<!-- told app=0.87.0 n=10 -->`. An alert with no mark (the 3 of today): version from its "- Version:" line, n = 0.
- **Mark follows:** while the alert is open and a newer version sends the crash, the check writes the new version into the mark with `gh.update`, with no comment. So the mark is the newest version that crashed before the repair, and members who move to that version do not look like a comeback.
- **Came back:** the alert is closed, and a version newer than the mark has a report after `closed_at`. Then: reopen, comment, new mark. An old version that still crashes after the repair stays silent.
- **Not for** `iphone/...` and for deep Android crashes without a function name: their code offsets change in every build, so the server makes a new kind in each version (`crashShape`). A new alert with the label `iphone/...` or `android/native` gets the line `The same crash can open a new alert in the next app version.`
- **Grows:** the alert is open and the reports in 2 days reach the next step of 5, 25, 100, 500. Then: one comment, new mark. The server keeps one row a day for one kind and internet address, so all phones on one gym Wi-Fi count as one. The number is a lowest number, so the first step is low.
- **More than 5 new kinds in a day:** the fifth alert says `And 3 more new kinds today. They come tomorrow.`
- **Cannot run** (no Cloudflare key, or the list is not private): the run ends red, so GitHub sends an email. Today it ends green.
- `github.mjs` `issues()` reads all pages (100 each, at most 10 pages). Today it knows only the newest 100.

Words. Came back: `@aucksy This crash came back in version 0.88.0: 4 reports in the last 2 days. It was closed on 3 Jan 2027.` Grows: `@aucksy This crash is spreading: at least 27 reports in the last 2 days, newest version 0.87.0. Phones on one Wi-Fi count as one.`

## D10. Readable places

- `apps/mobile/android/app/proguard-rules.pro` gets these lines. The release build renames library classes in each build; without the lines each release opens new alerts. The last three keep method names but still let the build tool shorten the code.
```
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
-keepnames class com.forgeai.** { *; }
-keepnames class * extends java.lang.Throwable
-keepnames class com.facebook.react.**
-keepnames class expo.modules.**
-keepnames class com.swmansion.**
-keepclassmembers,allowshrinking,allowoptimization class com.facebook.react.** { <methods>; }
-keepclassmembers,allowshrinking,allowoptimization class expo.modules.** { <methods>; }
-keepclassmembers,allowshrinking,allowoptimization class com.swmansion.** { <methods>; }
```
  The size is measured in task 3.1. 1 MB more or above: remove the last three lines and measure again.
- `.github/workflows/release-apk.yml`: `mapping.txt` goes beside the source map as `mettleup-<tag>.mapping.txt`. A missing file is a warning, not a stop.
- `.github/workflows/ios-release.yml`: the `dSYMs` folder of the archive is kept as artifact `iphone-dsyms`, 90 days (as long as we keep reports). An iPhone report carries the build number: app `0.87.0+123`.

## D11. Privacy notice and store forms

Section 4D, English, replaces the first sentence of "Crash reports": `when the app crashes, or freezes and then closes, it sends us a short error message, where in the app it broke, the screen and the app version. The report can also say if the app was on the screen, and how many days ago it happened. If the report cannot go out at once, it waits on your phone. It is sent at a later start of the app with internet. A report older than 30 days is not sent. The app deletes it the next time it starts.` The other sentences stay.
Hindi: `जब ऐप क्रैश होता है, या अटककर बंद हो जाता है, तब वह हमें एक छोटा एरर संदेश, ऐप में गड़बड़ी की जगह, स्क्रीन और ऐप का वर्ज़न भेजता है। रिपोर्ट यह भी बता सकती है कि ऐप उस समय स्क्रीन पर था या नहीं, और यह कितने दिन पहले हुआ। अगर रिपोर्ट उसी समय न जा सके, तो वह आपके फोन में रुकी रहती है। बाद में जब ऐप इंटरनेट के साथ शुरू होता है, तब वह भेजी जाती है। 30 दिन से पुरानी रिपोर्ट नहीं भेजी जाती। ऐप अगली बार शुरू होने पर उसे मिटा देता है।`
How long we keep it, row "Crash reports" (English line 235, and the same row in Hindi). English: `On your phone until the report is sent. A report older than 30 days is not sent, and the app deletes it the next time it starts. We keep a sent report for 90 days.` Hindi: `भेजे जाने तक आपके फोन में। 30 दिन से पुरानी रिपोर्ट नहीं भेजी जाती, और ऐप अगली बार शुरू होने पर उसे मिटा देता है। भेजी गई रिपोर्ट हम 90 दिन रखते हैं।` The sentence about GitHub stays.
Changes list (section 13): `Section 4D: a crash report can now wait on your phone, and the app also reports when it freezes and then closes.` Hindi: `सेक्शन 4D: क्रैश रिपोर्ट अब आपके फोन में रुक सकती है, और ऐप अटककर बंद हो जाने पर भी रिपोर्ट भेजता है।`
Legal ground (interest in fixing the app) and 90 days: no change, no new consent. App Store "Crash Data: not linked" and Play "Crash logs, Diagnostics": already declared, no change. The Apple privacy manifest needs no new reason.
Order: the notice is live BEFORE the app version with this change is released.

## Old and new together

An app 0.86.0 or older sends as today; the server takes both. The new app with today's server: the fields are the same six, so no server change is needed. Old alerts keep working (D9).

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| crashReport.ts | screen crash card with Try again | still works: a screen crash is reported once | crashReport.test.ts |
| crashReport.ts | spoken feedback failure notes | still works: spoken feedback tells its failure | crashReport.test.ts, feedback test |
| crashReport.ts | caught errors (switched off) | still works: caught errors stay off | reportCaught.test.ts |
| index.js order | gym colours at start | still works: gym colours at the first screen | crashStart.test.ts, flow uat-rel-look |
| index.js order | background notices, help replies | still works: background notices and help replies | crashStart.test.ts, notices test |
| cache files | Erase all data | still works: erase removes waiting reports | eraseLeftBehind.test.ts |
| cache files | backup files | still works: backup files stay | crashOutbox.test.ts, backup test |
| start of the Android app | rest timer, widgets, watch link | still works: rest timer, widgets and watch link start | whole phone run, wear-build tests |
| release build rules | app update, app size | still works: app update over the old version, size | update proof, release size line |
| qa_report.py | crash check of every phone test | still works: a real crash turns a test red | qa_report self-test |
| crashes.mjs | admin panel crashes | still works: admin panel crashes get an alert | watch.test.mjs |
| github.mjs | outage alerts | still works: outage alerts | watch.test.mjs |
| privacy notice | data list check, legal pages | still works: legal pages and data list agree | legalPages.test.ts, dataFlows.test.ts |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member: new, returning, signed out, no account, no gym, verified, paused, plan ended | nothing new | nothing new |
| Member with no internet | nothing new; the report waits | use the app as before |
| HQ | the row with its label | read it in Feedback |
| Owner | GitHub email | open the alert |
| Gym owner, staff, trainer | nothing | nothing |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| Crash, then a start with internet | HQ | Feedback row with label, message, place, version | row in the list | 60 seconds after the start |
| New kind | Owner | a new alert in the private list | GitHub email | 36 hours |
| Known kind came back or grows | Owner | comment on the alert | GitHub email | 36 hours |
| The check cannot run | Owner | red run | GitHub email | 24 hours |

Source of truth: the phone file until the server says yes, then the web database. No screen of the app shows this data, so there is no refresh.
