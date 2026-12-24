# Design

## D1. Every way the app can end

| How it ends | A crash? | Android 11+ | Android 10 and older | iPhone | Label |
|---|---|---|---|---|---|
| Error in our screen code | yes | as today, now also kept | same | same | `app`, `screen` |
| Uncaught Java or Kotlin error | yes | our handler writes a file | same | n/a | `android/java` |
| Deep (native) crash | yes | exit reason 5 | not seen | Apple report | `android/native`, `iphone/native` |
| Frozen until closed | yes | exit reason 6 | not seen | Apple report with code 0x8badf00d | `android/frozen`, `iphone/frozen` |
| Memory full, app on screen | yes | exit reason 3 with importance 100 | not seen | not seen | `android/memory` |
| Could not start | yes | exit reason 7 | not seen | Apple report | `android/start` |
| Memory full, app in the background | no, normal | ignored | - | - | - |
| Swiped away, force stop, update, permission change, any other reason (0, 1, 2, 8 to 18) | no | ignored | - | no Apple report | - |

Exit reason 4 (Java crash) is ignored on purpose: our handler already has it, with the place. Source: Android `ApplicationExitInfo` reference; the deep-crash trace exists from Android 12, so on Android 11 the report has no place.

## D2. No crash is told twice

A fatal error in our screen code ends the app through the phone part as well. Android: the handler skips every error whose class name, or the class name of a cause, ends with `JavascriptException`. iPhone: skip when `objectiveCexceptionReason.exceptionName` starts with `RCTFatalException`. The oldest iPhone system we support is 18.0, and Apple gives this field from 17.

## D3. What crosses (privacy, an allow list)

Only these: kind, class name of the error, signal name, "on screen" or "in the background", code places, app version, days since the crash. Never: the message of an exception, the abort message, the description of an exit, registers, memory, log lines, open files, thread names, region, phone model, system version. The Android deep-crash file and Apple's JSON hold such things, so the readers take named fields and never pass a whole file on. `RCTFatalException: <text>` holds our error text in the NAME, so an iPhone exception name is cut at the first character that is not a letter, digit, `_` or `.`.

## D4. The native part: new local module `apps/mobile/modules/forge-crash`

Our own code, like `forge-billing`. No package. JS name `ForgeCrash`.

- `collect(): Promise<string[]>`: JSON strings. Android: `{"kind":"java|native|frozen|memory|start","name":"SIGSEGV","where":"on screen|in the background|","frames":["..."],"app":"0.87.0","at":1766550000000}`. iPhone: `{"apple":<Apple's JSON of one crash>,"at":<ms>}`.
- `done()`: deletes the files that `collect` read. JS calls it after the reports are saved.
- Event `onCrash` (iPhone only, no content): Apple delivered a report after the start; JS collects again.
- `testCrash(kind)`: D8.

Android files (package `com.forgeai.crash`):
- `CrashStart.kt`: a `ContentProvider` in the module's manifest (`android:exported="false"`, authority `${applicationId}.crashstart`, `android:initOrder="1000"`), so it starts before React Native. It calls `JavaCrash.install(context)` and, on Android 11+, `setProcessStateSummary(versionName)` so that an exit carries the version that crashed. All in `try/catch (Throwable)`: it can never stop the app.
- `JavaCrash.kt`: an uncaught-exception handler. It writes `cacheDir/mettleup-crash-java.txt` (time, version, class of the deepest cause, up to 12 `StackTraceElement` lines; a new crash replaces the old file), then ALWAYS calls the handler that was there before.
- `ExitRead.kt`: `getHistoricalProcessExitReasons(packageName, 0, 16)`, only entries of the main process (`processName == packageName`) newer than the stamp in the preferences file `mettleup_crash`. The stamp is written with `commit()` BEFORE a trace is read, so a bad trace can break one start and never the next. No stamp yet: set it to now and tell nothing (old exits have no version).
- `Tombstone.kt`: a small protobuf reader, at most 2 MB. It takes only `tid` (5), `signal_info` (10): `name` (2), and in `threads` (16) the entry of that `tid`: `current_backtrace` (4) with `rel_pc` (1), `function_name` (4), `function_offset` (5), `file_name` (6). Source: AOSP `debuggerd/proto/tombstone.proto`. An unknown or broken field ends the read with what is there.
- `AnrTrace.kt`: at most 512 KB of the text; the block that starts with `"main"`; only lines that start with `at ` after trimming.

iPhone: `ios/ForgeCrash.podspec` (copy of ForgeBilling's, framework `MetricKit`) and `ios/ForgeCrashModule.swift`. The module adds itself to `MXMetricManager.shared` in `OnCreate`, removes itself in `OnDestroy`. `didReceive(_ payloads: [MXDiagnosticPayload])` writes each `crashDiagnostics` entry's `jsonRepresentation()` and the payload's `timeStampEnd` to `caches/mettleup-crash-iphone.json` (at most 5) and sends `onCrash`. Nothing is read from it in Swift. Hang, disk and processor reports are not used.

## D5. Code places (frames)

At most 12 lines. First up to 4 lines from our own app, in order, then the other lines in order. Reason: the server names a kind by the first 3 lines, and the top lines of a deep crash are the same for all crashes (`abort`).
- Own on Android: class starts with `com.forgeai.`, `com.facebook.`, `expo.` or `com.swmansion.`; or a library file whose path holds `/data/app/` or `base.apk!`.
- Own on iPhone: binary `MettleUp`, `React`, `hermes`, `hermesvm` or `ReactNativeDependencies`.
- Java line: `com.forgeai.rest.RestCard.show(RestCard.kt:120)`. Library line: `libhermesvm.so name+12`; without a name: `libhermesvm.so +fkcn`. iPhone line: `MettleUp +fkcn`.
- `+fkcn` is the offset in hexadecimal with 0..f written as a..p. Reason: the server blanks digits when it names a kind and hides long numbers, so a plain number would put all iPhone crashes into one kind and lose the place. The daily check writes it back as `0x5a2d` in the alert.
- Order on iPhone: walk `callStackRootFrames[0]` and the first `subFrames` entry each time, in the stack with `threadAttributed: true` (else the first stack). Apple does not document which end is the crash. Rule: when the FIRST frame is in `dyld` or `libsystem_pthread.dylib`, reverse the list; else keep it. No frames: the report goes out without places.

## D6. The waiting reports: `apps/mobile/src/lib/crashOutbox.ts`

- File `mettleup-crash.json` in the cache folder: `[{ body, key, at }]`. The cache is not in a phone backup, so a new phone never sends the old phone's crash. "Erase" deletes it with no change: its cache step removes names that start with `mettleup` (`isPrivateCacheEntry`), and so also both native files.
- `add`: before any send, in one synchronous write. `key` = screen + first 200 letters of the message. The same key is kept once. More than 10: the oldest goes. Older than 30 days: deleted, not sent.
- A broken or missing file counts as empty. A failed write (full phone) is logged, and the send still runs.
- `sendCrash(body)` in `crashReport.ts` answers `sent` (2xx), `refused` (4xx except 404 and 429), or `keep` (429, 404 and 5xx on both addresses, no answer). `postCrash` calls it and keeps its signature and its two-address order.
- The report leaves the phone file only after `sent` or `refused`.
- `sendWaiting`: at each start, oldest first, one after the other, at most 5. It stops at the first `keep`. No repeat in the same run: the next start is the next try.
- A report that is sent on a later day gets one line, `sent 3 days after the crash`, as line 5 of the places, only when there are 4 or more lines. There it does not change the kind on the server.

## D7. Start order and a crash loop: `apps/mobile/src/lib/crashStart.ts`

`apps/mobile/index.js` imports `./src/lib/crashReport` and then `./src/lib/crashStart` as its FIRST two lines, before the theme, so an error in the theme code is caught too. Neither file imports a theme file.
1. `useCrashOutbox(outbox)` gives the reporter its file. 2. `sendWaiting()` runs at once. 3. `collect()` runs, each report goes into the file, `done()`, then `sendWaiting()` again after the first one ended.
Nothing waits for these steps; the first screen is not held back. Every step has its own catch with a `console.warn('[crash] ...')`.

Crash loop at the start: each start tries first of all to send, the file holds each kind once, and the server counts one kind once a day for one address. A fatal screen-code error still waits up to 1.5 seconds for its report, as today. If a start dies before our code runs, the report stays and goes with the first start that lives, for example after an update.
In a development build nothing runs. A build without the module (old build, web): `collect` is skipped.

## D8. Proof on a cloud phone, never in a store build

The stand-in word `crashTest` in `extra.qaStandIns`, written into app.json only by `.github/workflows/qa-device.yml` and `.github/workflows/ios.yml`, as the 17 others. With it:
- `mettleup://qa-crash?do=java|native|freeze|js|apple|show` works (`src/app/qa-crash.tsx`). Without it the page goes back and does nothing, as `qa-fail.tsx`, and `testCrash` is never called.
- `testCrash('java')` throws `PlannedCrash` on the main thread; `native` sends signal 11 to our own process; `freeze` sleeps 40 seconds on the main thread in `PlannedCrash.freeze`. `js` throws in a timer. `apple` puts the sample of `test/fixtures/apple-crash.json` through the iPhone path.
- Before each crash it logs `[QA] planned crash pid=<pid> kind=<kind>`.
- Reports of such a build never go to the live list. The sender asks `https://app.mettleup.fit/api/crash` with GET: an answer (405) counts as `sent`, no answer as `keep`. So airplane mode is tested for real and no row is written.
- `show` prints "Waiting: n", "Sent at this start: n" and one line for each: screen, message, first place, app version.
`apps/mobile/qa/qa_report.py`: crashes are never excused today. One narrow rule: a crash or freeze is allowed only when its process number is in a "planned crash" line of part U1139's own log. It is listed as `PLANNED CRASH`. Any other process number, part or run stays red.

## D9. The daily check: `scripts/watch/crashes.mjs` (runs from main in the private repo; that repo needs no change)

- The query also returns `GROUP_CONCAT(DISTINCT app) AS apps`. The newest version is picked by number in JS ("0.100.0" is newer than "0.86.0").
- Each alert ends with a hidden mark `<!-- told app=0.87.0 n=10 -->`. An alert with no mark (the 3 of today): version from its "- Version:" line, n = 0.
- **Came back:** the alert is closed, a report came after `closed_at`, and its version is newer than the mark. Then: reopen, comment, new mark. An old version that still crashes after the repair stays silent.
- **Grows:** the alert is open and the reports in 2 days reach the next step of 10, 50, 250, 1000. Then: one comment, new mark. The server keeps one row a day for one kind and address, so the number is close to the number of phones.
- **More than 5 new kinds in a day:** the fifth alert says `And 3 more new kinds today. They come tomorrow.`
- **Cannot run** (no Cloudflare key, or the list is not private): the run ends red, so GitHub sends an email. Today it ends green.
- `github.mjs` `issues()` reads all pages (100 each, at most 10 pages). Today it knows only the newest 100.

Words. Came back: `@aucksy This crash came back in version 0.88.0: 4 reports in the last 2 days. It was closed on 3 Jan 2027.` Grows: `@aucksy This crash is spreading: 52 reports in the last 2 days, newest version 0.87.0.`

## D10. Readable places

- `apps/mobile/android/app/proguard-rules.pro`: `-keepnames class com.forgeai.** { *; }` and `-keepattributes SourceFile,LineNumberTable`.
- `.github/workflows/release-apk.yml`: `mapping.txt` goes beside the source map as `mettleup-<tag>.mapping.txt`. A missing file is a warning, not a stop.
- `.github/workflows/ios-release.yml`: the `dSYMs` folder of the archive is kept as artifact `iphone-dsyms`, 90 days (as long as we keep reports). An iPhone report carries the build number: app `0.87.0+123`.

## D11. Privacy notice and store forms

Section 4D, English, replaces the first sentence of "Crash reports": `when the app crashes or freezes, it sends a short error message, where in the app it broke, the screen and the app version. If it cannot send the report at that moment, the report waits on your phone for up to 30 days. It is sent when you open the app again with internet.` The other sentences stay.
Hindi: `ऐप क्रैश होने या अटक जाने पर वह एक छोटा एरर संदेश, ऐप में गड़बड़ी की जगह, स्क्रीन और ऐप का वर्ज़न भेजता है। अगर रिपोर्ट उसी समय न जा सके, तो वह 30 दिन तक आपके फोन में रुकी रहती है। जब आप इंटरनेट के साथ ऐप फिर खोलते हैं, तब वह भेजी जाती है।`
Changes list (section 13): `Section 4D: a crash report can now wait on your phone, and the app also reports when it freezes.` Hindi: `सेक्शन 4D: क्रैश रिपोर्ट अब आपके फोन में रुक सकती है, और ऐप अटक जाने पर भी रिपोर्ट भेजता है।`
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
