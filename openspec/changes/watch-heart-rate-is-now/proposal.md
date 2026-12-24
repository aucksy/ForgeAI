# The heart rate on the watch is the one of now, or the watch says that it has none

## Owner summary
**What you asked (23 Dec 2026, 17:23):** repair every fault of the audit list. This is about two rows: C-80, "the watch keeps the last heart rate when the sensor says off-wrist", and the watch part of D-88, "screens hold the processor or screen awake and redraw too often".

**The fault of row C-80 is repaired already** (R-636, 30 Nov 2026, in the main code). When the watch comes off the wrist, the number goes at once and "Check strap" shows. When the sensor finds no pulse, the number turns grey, and after 10 seconds "Reading…" takes its place. **Row D-88:** one watch part is repaired in the watch branch that waits for main (the rest screen now draws once a second, not 4 to 5 times). The other part is your own choice of 5 Nov 2026: the dimmed rest counts real seconds. We leave it.

Four small gaps of the same family are still open:

| Moment | Before | After |
|---|---|---|
| The strap gets loose or the wrist moves a lot, and the sensor sends a number that it marks itself as "no contact" or "unreliable" | The number shows in white, like a good one | The last good number stays in grey for 10 seconds, then "Reading…" |
| The sensor has started, but no good number has come yet | "Reading…" can change to a bare "—" (on the dimmed screen: to an empty place) | "Reading…" stays until the first number |
| The watch comes off and goes back on, and one late number came in between | The old number can come back for up to 10 seconds | "Reading…", then a new number |
| The sensor sends a good and then a bad reading together | The good one is lost | The good one stays, in grey |

**Is it in the live app?** Yes, all four. They were found by reading the code; no member told us. Google's own page says that a number with one of these two marks should be thrown away. How often a real watch sends one is **not proven**: a cloud watch has no wrist.

**The limit that stays:** a watch that has given no good mark since its sensor started (when MettleUp opens, and each time the screen lights up) works as today. So a strap that is loose from the start can still show a wrong number in white. Without this limit, a watch that calls every number bad would lose its heart rate.

**What does not change:** no new words, no new screen, no heart rate on the phone. MettleUp shows the heart rate on the watch only. It is never saved and never sent, so no average, history or score can be wrong because of this.

**Cost:** 15 small tasks, about 40 lines of app code, no cloud round of its own (it uses the ones of the next watch change), no database, no money.

**My view:** worth it, but small. It is built together with the next watch change, never as a round of its own. It must not hold up a release.

## Mentor view
- **Right problem?** Partly. The fault that the audit wrote down is gone. What is left is smaller: a number that the sensor itself does not trust looks like a real one.
- **Simpler way?** Close the row and build nothing. That is honest too: nobody complained, and nothing is saved. I still pick the change, because the first gap is one short rule in one place, and a wrong number in white is worse than "Reading…".
- **What we do not build:** a battery meter, an average or a highest heart rate, "Check strap" after a long "Reading…", and a slower countdown on the dimmed screen.
- **Risk:** the rule could take the heart rate off a watch that works today. The guard: a bad mark counts only on a watch that gave a good mark before. The guard begins again at each start of the sensor, because many watches call their first numbers bad (review R1). What is left: a watch that gives a few good marks and then only bad ones shows "Reading…"; and marks that change each second make the number change between white and grey (review R4), which only a real wrist shows. One look on the owner's own wrist, with one real set, comes with the first test build (task 3.3). Taking the rule back is a few lines, and they are named there.

## Root cause
| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| S1. A number that the sensor marks as bad shows as live; in one delivery only the last reading counts | P3, sometimes (loose strap, much movement); proven in the code that the mark is never read, not proven how often a watch sends one | `HeartRate.onDataReceived` never looks at the mark (`accuracy`) | Plan of R-636: the list of sensor states had "searching", "off the wrist", "0"; "a number with a bad mark" was in no list | OUTSIDE-SIGNAL-NOT-READ |
| S2. A bare "—", or an empty place on the dimmed screen, before the first number | P3, up to a second at a start; longer when the sensor sends only 0 or says "unknown" | `shownStatus` calls "reads, but only 0" searching only after a good number; "unknown" counts as "does not work" | Fresh review of 30 Nov, round 6: "with no number before the 0s nothing changes" was written down and not looked at again | STATE-NAMED-NOT-TRIED |
| S4. A late number from off the wrist comes back | P3, needs a number after the sensor said "off the wrist"; read in the code, not seen | `onHeartStatus` clears the number when "off the wrist" starts, not when it ends | Plan of R-636: the way back onto the wrist was not a state in the list | STATE-NAMED-NOT-TRIED |

**Fix of the stage:** each plan that shows a number of a sensor gets this list of states: good number, 0, a number with a bad mark, only bad marks, no mark at all, more readings at once, no number yet, an unknown state, off the wrist, back on the wrist, not allowed, no sensor, screen left. The spec below has one line for each. Run against the plan of R-636, the list shows S1, S2 and S4 as missing. The three lines go to the gap register with the report (this helper does not write there).

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | The heart rate shows on the dimmed screen too | His words, 28 Nov 2026: "not capturing the heart rate when it's dim" (R-636) | still works: the app's own dimmed screen |
| L2 | Heart rate on the left and steps on the right in the rest | His words, 23 Dec 2026 (F378) | still works: heart rate and steps in the rest |
| L3 | A short drop keeps the number, in grey, for 10 seconds; "Check strap" comes at once | R-636, rounds 4 to 7 | H1, H3, H5 |
| L4 | The words are "Reading…" and "Check strap" | R-636, round 7 | H1 to H5; no new word |
| L5 | The dimmed rest shows the real countdown, each second | His words, 5 Nov 2026: "in the dim mode, it's not showing the real counter" (R-341) | Not touched; see "Out of scope" |
| L6 | The same number again does not draw the screen again | R-1175 | still works: a steady pulse |
| L7 | The heart rate is only shown: never saved, sent or written down | MainActivity, first lines | H8 |

## Who and what
- **Roles:** member only. **Surface:** the Wear OS watch app. The phone app, the gym, staff, trainer and HQ see nothing new.
- **iPhone:** the Apple Watch app has three heart states only, `.bpm`, `.reading` and `.checkStrap` (plan `apple-watch-screens`), so it has no bare "—"; which reading gives which state is not built yet (step 4), and that step must take over H1 to H5.
- **Removed or hidden:** nothing.

## Out of scope
- **S3, stopping the heart sensor at once when they leave MettleUp:** dropped, because nobody has shown that a watch leaves it on: it stops with the next drawing, and a test could only read the source text.
- **The dimmed rest keeps the processor awake for the whole rest** (audit finding FN-L7-watch-app-01, only with "Always-on screen" on). It is there because he asked for real seconds (L5). A slower countdown would take that away, and nobody has measured what it costs. It needs an hour on his own watch and then his own yes. P4.
- **"Check strap" after a long "Reading…".** It would help with a loose strap, but only a real loose strap shows what the sensor says then. Look at it with the owner's check (task 3.3). P4.
- **"Reading…" each time the screen lights up with "Always-on screen" on.** The sensor rests while the watch is dim, so it needs some seconds again. This saves battery on purpose. P4.
- **After "Not now" there is no way back to heart rate on the watch** (finding FN-L9-watch-app-05). Another row.

## Gate
- Lane: Full
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: audit rows C-80 and D-88 (watch part), read again on 24 Dec 2026 against the watch branch at 234bb92d2
- Critic review: done 24 Dec 2026, 17:07 (review.md, C1 to C7); the answers stand there
- Preview: no: the preview build has no watch app
- No new design: the same words at the same places
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
