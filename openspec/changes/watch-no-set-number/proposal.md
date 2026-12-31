# The Android watch no longer says which set it is

## Owner summary
**What you asked (24 Dec 2026, 10:42):** "I want to remove the phrase set x of x to reduce the amount of information." You can see that on the phone. This plan does it on the Android watch (tracker row F604). The Apple Watch has it in its own plan.

| Where on the watch | Before | After |
|---|---|---|
| The set page, a normal set | Bench Press / Set 2 of 4 / Previous workout 20 kg × 15 | Bench Press / Previous workout 20 kg × 15, with more space around both |
| The set page, a warm-up | Warm-up 1 of 2 | Warm-up |
| The set page, a drop set | Set 4 of 4 · drop | Drop set |
| The set page, another exercise | New exercise · Set 1 of 3 | New exercise |
| Rest | Next: set 3 of 4, 62.5 kg × 8 | Next: 62.5 kg × 8 |
| Rest before the final set | Next: final set, 62.5 kg × 8 | Next: 62.5 kg × 8 |
| Rest, and the next set has no numbers yet | Next: set 1 of 3 | Next set |
| Rest over | Set 3 of 4 over the numbers | Only the previous and the next numbers; "New exercise", "Warm-up" or "Drop set" over them when that is true |
| Done, and no rest comes (rest is off, or a drop set is next) | Only the set number changes | "Saved" for 2 seconds in the place of the previous line |
| The watch's own alert | Next: Bench Press, set 3 | Next: Bench Press |

The dim screens say the same as the bright ones. The number boxes and the Done button stay where they are.

**My view:** build it. The watch shows less, and the numbers that you lift stand out more.

**What you lose:** the watch does not say any more that the next set is the final one. The phone still shows it. Two equal sets look the same on the watch. With no rest between them, "Saved" shows for 2 seconds after Done. If you look later than that, the watch does not tell you if the set was taken. The phone shows it.

**Cost:** 16 tasks. In the cloud: 3 watch runs, 1 test run, and 1 run for the main code. No money, no database, no new screen or setting.

**Questions:** none.

### Who sees what
| Who | What they see | What they can do |
|---|---|---|
| Member with an Android watch, new watch app | No set number on any page of the watch or in its alert | The same as today |
| Member with an older watch app | "Set 2 of 4", as today, until the watch app updates | The same as today |
| Member with a phone app from before 3 Nov 2026 | The old watch pages with the set number, as today. We know of no such member | Update the phone app |
| Member with an iPhone or without a watch, gym, HQ | Nothing new | The same as today |

### Other side
| Who acts | Who must know | What the other screen shows | How fast |
|---|---|---|---|
| Member taps Done on the watch | Their phone | The set ticked. The phone's card still says "Set 3 of 4" | 2 seconds, as today |
| Member logs or adds a set on the phone | Their watch | The next numbers, with no set number | 2 seconds, as today |

## Mentor view
- **Right problem?** Yes. A watch is read in one second during a set. The set number is one more line to read, and the phone shows it.
- **Simpler way?** The phone could stop sending it. No: the watch uses it to know the first set, a warm-up and a drop set, and older watch apps show it.
- **What we do not build:** a switch to bring it back, dots for the sets, a new place for "final set", or new looks for the pages that only a phone app from before 3 Nov 2026 opens.
- **Risk:** two equal sets look the same on the watch. With a rest, the rest page and its "Saved" show that the set was taken. With no rest the same page comes back, and somebody could tap Done again and log a false set. So "Saved" then shows on the set page for 2 seconds. Done does nothing in the first of these seconds, as today.
- **Recommendation:** build it, as a small change after the big watch landing.

## Root cause
| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| Each page of the watch says which set it is, and the phone says it too | P3, every set | The first design of watch logging (3 Nov 2026) copied all lines of the phone's card to the watch. No line had to say what the member does with it in one second | Design pictures: the picture reader looked for cut, crossed or missing words, not for "too much" | LOOK-CHECK-SEES-ONLY-FAULTS |

The repair of the stage: rule 4 of the design rules in `apple-watch-screens` (design.md 4a, "a line of words must earn its place") and the picture check `calm` (more than 5 lines, or fewer than 2 clear spaces). Proof: on the old Apple Watch pictures it finds 34 of 41 pages. The picture review of this change (task 3.4) asks the same question of each page.

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | "remove the phrase set x of x"; "whenever we show the previous and then next, it says what set number it is. That can go." | Their words, 24 Dec 2026, 10:42 | N1, N5, N6, N7, N9 |
| L2 | "People can see that in the phone" | The same message | still works: the phone's card |
| L3 | "Warm-up", "Drop set" and "New exercise" stay; "Previous workout ..." stays word for word | The main manager's order for F604, 24 Dec 2026 | N2, N3, N4 |
| L4 | A message that must name ONE lost set may keep "set 3" | The same order | Nothing to do: the Android watch has no such message today |
| L5 | A drop set is named on the watch (R-638 8a) | Their yes, 29 Nov 2026 | N3 |
| L6 | The rest screen of their pick: the clock, the name, the countdown, heart rate, steps, and the bottom line ends the rest (R-1173) | 23 Dec 2026 | N5, still works: a tap on the bottom line |
| L7 | A set opens at its weight and reps with "New exercise" (R-873) | Tracker rows F309 and F585 | N4 |
| L8 | The tip for the crown on the first set (R-455) | 12 Nov 2026 | still works: the tip |
| L9 | A long exercise name is never cut on the set page (R-368) | 5 Nov 2026 | N1, still works: a long name |
| L10 | A second tap on Done right after "Saved" logs nothing (R-873, W5) | `watch-weight-reps-always` | N8, still works: "Saved" on the rest page |

This plan replaces older lines: the picks "Next: set 3 of 4, ..." and "Next: final set, ..." (R-674, item 11), and these spec lines, which task 4.2 corrects:
- `watch-first-sets`, lines 62 and 94: "Next: set 2 of 3, 60 kg × 8".
- `watch-weight-reps-always`, lines 8, 18, 39 and 60: "New exercise · Set 1 of 3", "Set 2 of 3" and "Set 3 of 3", "Set 1 of 3", "Next: set 1 of 3".
- `f378-watch-rest-screen`, line 69: "Next: set 1 of 3" and "Next: final set".

## Who and what
- **Roles:** member only. **Surfaces:** the Wear OS watch app, and pictures of it in the Play Store and on the website.
- **iPhone:** the Apple Watch app follows its own plan (`apple-watch-screens`) with the same words.
- **Removed:** the set number and "final set" on the watch. Their words above cover it. The alert is the same "Next" line, so it goes there too.

## Impact map
The full table with each neighbour and its proof stands in design.md, section 8.

## Out of scope
- **What the phone sends and shows.** No line of phone code changes.
- **The phone's own rest alert on the watch.** The watch shows a copy of the phone's alert in two cases: when it may not set exact alarms, and when the member refused the alerts of the watch app. That copy keeps "Bench Press, set 3": these are the phone's words.
- **The three old pages** (rest, rest over, between sets) that only a phone app from before 3 Nov 2026 opens. They keep "Set 2 of 4". Today's phone app never opens them with a set.
- **The rest of the look of the Android watch** (the "×", the units, the heart rate).

## Gate
- Lane: Full (the page where a set is logged, and the alert of the watch)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb (the watch chat; the words below stand in chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Source: his test
- Critic review: fresh critic, 24 Dec 2026, 2 P1, 1 P2, 5 P3 and 4 P4, all answered in the plan (review.md)
- Preview: no: the preview build has no watch app, and nothing changes on the phone
- No new design: words go away, the same lines get more space, and the "Saved" of the rest page also shows on the set page; no new screen, card or button
Owner yes: "I want to remove the phrase set x of x to reduce the amount of information. So whenever we show the previous and then next, it says what set number it is. That can go. That is not that useful. People can see that in the phone. So we can save some space. But for Apple Watch, make it less crammed." (24 Dec 2026 10:42, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
