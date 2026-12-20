# Review: f443-photo-start-check

goldfish-critic, 20 Dec 2026 (fresh, read-only, read the code and the library): nothing serious; the cause holds.
1 A, 4 B, 5 C. Every find answered; the plan is fixed where it says "fixed".

| # | Grade | Find | Answer |
|---|---|---|---|
| 1 | A | The exact swap text is missing; `synchronized(this)` in the extension would lock the SharedObjectId value (no lock); the JS-thread calls must stay outside the lock. | Fixed: design.md "The exact patch" holds the 3 blocks character for character, with `this@SharedObjectRegistry` and `js.getProperty` outside the lock; task 1.1 copies them. |
| 2 | B | The checker cannot see a wrong lock; its rules, home and CRLF handling are undefined. | Fixed: design.md "The lock checker" defines it (in the test file); test 3.3 also checks `this@SharedObjectRegistry` and the place of `js.getProperty`; applySwaps takes LF text, the install loop keeps its CRLF handling. |
| 3 | B | A text test does not prove the phone; one green round proves little for a fault seen 4 times in 4 days. | Fixed: TF-138 and F443 say "fix landed, watching: 10 robot rounds over 3 days"; task 4.2 also reads each phone build's patched line. |
| 4 | B | Every database read and write goes through the new lock: Full lane. | Fixed: Lane Full. The robot's whole phone round (kill and relaunch in every part, workout logging, photos) is the Full proof; no screen changes, so no fresh-eyes picture review. |
| 5 | B | TF-121 and the F346/R-1051 notes still blame something else. | Fixed: TF-121 gets a line (task 4.3); src/db/index.ts gets one comment line (task 2.2). The Live F346 row is not rewritten (it is history); F443's row names the family. |
| 6 | C | "Members saw nothing" undersells it (F346 was the same fault). | Fixed in the owner summary. |
| 7 | C | The patch can skip silently if npm nests the package. | Fixed: test 3.1 reads the root path and fails when the file is missing. |
| 8 | C | The fixture source is not named. | Fixed: task 2.1 names it. |
| 9 | C | The impact map misses audio, video and the photo shrink. | Fixed: added to the map row and a still-works scenario. |
| 10 | C | Use the existing require pattern; the system-map row has no file. | Fixed: task 3.1 names the pattern; task 4.3 names features.json row F-phone-1612. |
