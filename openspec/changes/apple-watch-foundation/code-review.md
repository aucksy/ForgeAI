# Code review: the WatchLink package (fresh reviewer, 24 Dec 2026)

Read, not run: there is no Swift on the laptop. All seven source files, all eight test files, `Package.swift`, the workflow and
the plan were read. "Proven" = follows from the code or from Swift's own source. "Suspected" = depends on something not in this package.

Grades: P0 many people lose data for good; P2 a normal workout; P3 sometimes; P4 needs two or more unlucky things; C compile or test tool.

LINK = `apps/mobile/modules/forge-rest/ios/Link`

| # | Grade | Where | What happens | The sequence | Smallest repair |
|---|---|---|---|---|---|
| 1 | C, proven | `Sources/WatchLink/LinkEngine.swift:237` and `:241` | Does not compile: "invalid redeclaration of 'old'" | `let old = latest` and `guard let old` stand in the same braces. Swift lets `guard let x` reuse the name of a parameter or a property, not of a local in the same braces (the check in `TypeCheckDeclPrimary.cpp` looks through the innermost braces) | Line 237: `let before = latest`. Line 238: `if new == before && !unsent { return }`. Line 241: `guard let old = before, let lastSentAt, !Self.isUrgent(from: old, to: new) else { return send() }` |
| 2 | P3, suspected (depends on task 4.5) | `LinkEngine.swift:280-285` with `:326` | The watch shows a set that was just saved as the next set once more | `settle` sends at once with the LAST published state. If 4.5 copies the 400 ms timer of `workoutPresence.ts` (lines 250-259) and settles before its publish has run, the message says "saved" and still lists the row. The watch drops the set from the outbox (`Outbox.swift:94-101`), so `nextRow` shows that row until the next publish. A second Done there makes a new id; the phone answers `already` or `differs`, so nothing is saved twice | One line in task 4.5 step 5 and in the comment of `settle`: "publish the state without the row first, then settle; no timer of its own in TypeScript, the engine already limits to 400 ms". One test in 4.5: at `settle`, the last published rows do not hold the row |
| 3 | P3, suspected (real watch, step 3) | `LinkEngine.swift:109-114`, `:29-33` | A set with an open effort question leaves the watch much later than 4 seconds | Done, wrist down before 4 s, watchOS pauses the app, `Task.sleep` pauses too. The set is safe on the disk but goes out only when the app runs again; the phone's rest starts late or not at all. `connected()` does not help, because `waiting` leaves the open question out | No change in the package. Add to step 3 (page): when the app stops being active, call `setEffort(id:rpe: nil)` for the open question. Prove it on a real watch |
| 4 | P4, proven | `LinkEngine.swift:173` with `Inbox.swift:52-54` | The watch answers every message of the phone, for ever. Nothing is lost; it costs battery and disk writes on both devices | Set X is settled, and watch A never confirms (the watch app is installed again, or the member moves to watch B). Only watch A's id can end answer X, so every phone message repeats it. On the other watch X is not in the outbox, so `!answered.isSubset(of: held)` is true each time: counter file, both roads, the phone wakes and writes its inbox. The limit of 100 answers never ends it, because the later answers are confirmed and leave | In `WatchEngine`: `private var confirmed: Set<String> = []`. In `phoneMustHear`, made not `private func` with a plain return but: `let gone = answered.subtracting(held)`, `defer { confirmed = gone }`, and use `!gone.isSubset(of: confirmed)` in place of `!answered.isSubset(of: held)`. One test: the same foreign answer in two messages gives one reply |
| 5 | C (weak test), proven | `Tests/WatchLinkTests/BadConnectionTests.swift:10-11` | The header says the test goes red when "the inbox forgets a set before it is settled" or "a settled id is not offered again". It stays green for both | Let `Inbox.store` answer true without writing: after a phone restart the inbox is empty, the watch still lists the set, the last good connection brings it again, all checks pass. Without `waiting = true` at `Inbox.swift:59`: the stored answer is repeated until the watch has it, so all checks pass too. `InboxTests` and `testALostAnswerIsGivenAgain` do catch both | Add `private var arrived: Set<String> = []`. In `deliver`, to the phone: `if phone.receive(message, fresh: true), let state = try? watchState(message) { arrived.formUnion(state.sets.map { $0.id }) }`. In `nothingIsLost`: `let inbox = Set(phone.waitingSets.map { $0.id })` and `for id in arrived where !inbox.contains(id) && handled[id] == nil { throw Broken(description: "\(id) left the inbox before it was handled") }`. Take "a settled id is not offered again" out of the header |
| 6 | C (weak test), proven | `BadConnectionTests.swift:108-110` | No set in the 1,000 workouts has an effort question, so a restart during the question is never mixed with a bad connection | `Make.row` is called without `askEffort`, so it is false for every row | `Make.row("s\(number)", ex: ..., w: ..., r: ..., askEffort: number % 2 == 1)`. The clock already moves in each step, and `pass(5000)` between the two last rounds closes an open question, so the final check still holds |
| 7 | C (weak test), proven | `Tests/WatchLinkTests/Doubles.swift:13-23`, for `LinkEngine.swift:148-157` | The rule "the state first, then the outbox" has no test | Swap the two writes: every test stays green, because the disk double refuses all writes or none inside one call, and no test ends the app between the two | In `MemoryStorage`: `var writesLeft = Int.max`, and in `write`: `if isFull \|\| writesLeft == 0 { throw DiskFull() }; writesLeft -= 1`. One test: settle s1, set `writesLeft = 1`, deliver the answer; the set still waits AND `shown` is s2. With the swap it goes red |

## The seven questions

1. **Compile.** One error, number 1. Everything else was read for Swift 6 on Linux and looks right: the forgiving `init(from:)` in
   extensions keeps the memberwise init; `AnswerKind` is written as plain text; the `[weak self]` closures are one level deep and hold
   only Sendable values; `[String: Any]` never crosses a `@Sendable` closure; the backup mark is behind `canImport(Darwin)`;
   `lock()`/`unlock()` are called in plain functions; `addTeardownBlock` has the form used here in the Linux XCTest.
2. **Lost, double, wrong order, wrong numbers, wrong workout.** No such path found.
   - App ends right after Done, or during the effort question: the set is in the file; at the next start it goes out, with no effort.
   - Between send and answer; answer lost: the set is listed again, offered again, and gets the first answer again.
   - Answer two times: the second copy has the same counter and is refused.
   - Disk refused on the watch: Done throws and memory stays as it was. On the phone: "got it" is false, and the counter does not move, so the other road is still good.
   - Phone app closed: the set waits in the inbox file.
   - Phone app installed again or a new phone: a fresh message of a new sender counts, an old one read again does not. Answers go by set id, so an old answer cannot hit another set.
   - Watch app installed again: sets that had reached the phone stay in its inbox; sets that had not are gone with the app (the plan names this loss for the phone; the watch is the same).
   - Two watches: entries keep their watch. Leftover: number 4.
   - Clock back: the counter still rises. More than 100 sets: the oldest 100 go first, the others after the answers.
   - Row, workout and unit come from the page's own value, so a message in between cannot move the set.
3. **"Saved" without the disk: no.** `freeze` writes first, and on Linux and in Apple's open source the atomic write also calls `fsync`.
   **Stuck for ever:** only by design: `update`, or an answer kind this watch does not know. One such set does not stop the others; 100 of them would.
   So a newer phone must never send a new answer kind to an older watch (it can read the version in the watch's message).
4. **Locks.** Each engine has one lock and never calls the other, and the timer runs on another thread, so no call comes back under the lock in this package.
   Not provable here: `putContext` and `isReachable` of Apple's session are called under the lock. If Apple's session waits inside them for its delegate
   queue while the delegate waits for our lock, both stop. No page says so; task 5.4 (paired simulators) should send from both sides at the same time.
   Work under the lock is one or two small files, so a reply is not late because of it. No test uses two threads.
5. **Tests.** Most go red when their rule is broken, and I followed each engine test by hand: all should pass after number 1 is repaired. Weak: numbers 5, 6 and 7.
   The bad connection test cannot go red by itself: fixed seeds, a made-up clock, and the random set ids decide nothing. My estimate of the counts is about
   2,000 sets or more, 4,000 restarts and 2,000 lost, well above 1,000, 1,000 and 500.
6. **Contract.** All field names and types match design.md 2.1 and 2.2, and the contract file holds every field. Times and ids are 64 bits. Unknown fields,
   kinds and broken items are read safely. A higher version is seen in the envelope or in the text. 100 sets are about 30,000 to 45,000 bytes, under the 65,536 of the fast road.
7. **Too much code.** No part to remove. Every type serves a scenario of the plan.

## What was done with the finds (Watch Apps, 24 Dec 2026, 00:10 IST)

| # | Done |
|---|---|
| 1 | Repaired as proposed (`before`). |
| 2 | Comment at `settle`; task 4.5 step 5 now says "publish first, then settle", with a test. |
| 3 | In "Open from build" with its answer; goes into the plan `apple-watch-screens`. |
| 4 | Repaired as proposed (`confirmed`); test `testAnAnswerForAnotherWatchIsConfirmedOneTime`. |
| 5 | Repaired: `arrived` and the second check in `nothingIsLost`; the sentence is out of the header. |
| 6 | Repaired: every second row asks for the effort. |
| 7 | Repaired: `writesLeft`; test `testTheWatchAppEndsBetweenTheStateAndTheAnswer`. |

Also from answer 3: a new answer kind only for a watch that knows it ("Open from build"). From answer 4: task 5.4 sends from both sides at the same moment.
The cloud run of job `kit` proves the repairs; its number goes into tasks.md section 2.
