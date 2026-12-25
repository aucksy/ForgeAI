# Apple Watch: the phone does not answer, the gym's colour, the spoken line, the tip, a turned number stays (R-1273)

## Owner summary
**What this is:** six small parts of the Apple Watch app. Five were in the big plan for heart rate and steps (R-1168) and waited there for nothing: none of them needs Apple Health. The sixth is a fault that was found by reading the code: a number that you turned on the watch can change back before you tap Done. The Android watch had the same fault and gets the same repair (R-1274). Nothing here needs a new yes from you.

| Moment | Now | After this change |
|---|---|---|
| You log a set, the iPhone is near, but its app gives no answer | The watch says nothing. You think that the set is lost | After 1 minute the rest says "Open MettleUp on phone", and for 2 seconds "Saved on your watch". After your final set a page says "Open MettleUp on your phone. Your set is safe on your watch." |
| You log a set with no rest after it | "Saved" stands for 2 seconds over the numbers of the next set. It reads as if that set is done | "Saved · Next set" |
| Your gym has its own colour | Orange | The colour of your gym, as on the Android watch. No gym = orange, as in the pictures you approved |
| A blind member stands on the orange line in the rest | He hears only "End the rest and open the next set" | He hears the next numbers first: "Next: 62.5 kg × 8. End the rest and open the next set" |
| A new member opens the first set of an exercise | He sees the old numbers and has to find out by himself how to change a number | "Tap a box, turn the crown", until he did it 3 times or saw it on 10 exercises |
| You turn the next set to 10 reps on the watch, then MettleUp opens on your iPhone | The watch can go back to the number of the plan, for example 9, and Done saves 9 | Your 10 stays until that set is done. Only a number that you type on the iPhone for the same set takes its place |

One word changes on a page you know: "Update your phone app" said "iPhone" in its text and says "phone" now, like every other page of the watch.

**My view:** build it now. The first part closes a serious gap: a member who thinks that his set is lost logs it a second time or stops using the watch. The turned number is a wrong set in the log, so it belongs in the same batch. The other four are small and are ready on Android already.

**What it cannot do**
- The watch knows only that the iPhone gives no answer, not why. If MettleUp is open on the iPhone and still gives no answer (rare), the words are of no help. The set stays safe on the watch in that case too.
- With the arm down the words never start: a message of the iPhone does not wake the watch, so they could be wrong there for minutes. After you raise the arm they take 5 seconds: the watch asks the iPhone one time more first.
- When you come back to your iPhone from another room, the watch gives it 15 seconds before the words come, and a full minute for the sets you did while you were away.
- The words never cover the next set. So a member with no rest timer sees them only after his final set. In his workout he sees "Saved on your watch" after each set that the iPhone does not answer.
- If a closed iPhone app takes a set by itself is not proven yet. Your own watch shows it in the first test version.

**Cost:** no money. One run of about 2 hours on the cloud Macs at the end, and about 20 minutes of small Linux checks before it (estimate). **Your time:** 5 points on your watch with the first test version, about 10 minutes.

### Who sees what
| Who | What he sees | What he can do |
|---|---|---|
| iPhone member with an Apple Watch, before the public release | Nothing new: the watch app is switched off | The same as today |
| Aakash with a test version | All six parts | Train with it |
| Member who turned a number on the watch, then opens MettleUp on the iPhone | Their number stays; a box that they did not turn shows the phone's number | Done, or turn on |
| Member with a rest timer, iPhone silent for 1 minute | The rest with "Open MettleUp on phone" | Go on; open MettleUp on the iPhone |
| Member with no rest timer, iPhone silent for 1 minute | "Saved on your watch" for 2 seconds after each set; after the final set the page "Open MettleUp on your phone" | The same |
| Member whose iPhone answers | "Saved", or "Saved · Next set" when no rest follows; never the new words | The same as today |
| Blind member, iPhone silent for 1 minute | He hears one time "Saved on your watch. Open MettleUp on phone" | Open MettleUp on the iPhone |
| Member of a gym with its own colour | The pages in that colour | The same as today |
| Locked member (no MettleUp Plus) | The locked page, nothing of this change but the gym's colour | See the plan on the phone |
| Android member | Nothing of this change. "Saved · Next set" comes to the Android watch in its own batch (R-1274) | The same as today |
| Gym owner, staff, trainer, HQ | Nothing new | The same as today |

## Mentor view
- **Right problem?** Yes for the silent iPhone. The set is safe today too, but he cannot know it. An app that keeps quiet about a set loses his trust.
- **Simpler way?** To say "Saved on your watch" after each set, always. Refused: with an iPhone that answers in 1 second he would read two messages for each set.
- **Why not a buzz or a red page?** Nothing is lost, and nothing is urgent. A quiet line and one page at the end are enough.
- **Not built here:** the card on the iPhone for a set that could not be saved (R-1169); every part with Apple Health (R-1168); "New on your watch"; the word "Saved" on the Android watch (R-1274).
- **Risk:** the words come when nothing is wrong. So a slow iPhone has 60 seconds, the watch asks one time more after 45 seconds, nothing starts while the arm is down, and a set that he did with the iPhone out of reach gets its minute from the return.

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | A set that waits for the iPhone more than 1 minute: the watch says "Open MettleUp on your iPhone" | `apple-watch-foundation`, design.md, line P4; R-1168, lock L12 | Requirement "The phone does not answer". The word is "phone" (main chat, 25 Dec 2026: one word for the phone on the whole watch) |
| L2 | The watch in the gym's colour | Owner, 29 Oct 2026 (Android); decided for the Apple Watch on 25 Dec 2026 (DECISIONS.md) | Requirement "The gym's colour" |
| L3 | The tip until used 3 times or shown on 10 exercises | R-455, 12 Nov 2026 | Requirement "The tip" |
| L4 | The look of the pages | Owner, "1A 2A", 24 Dec 2026, 20:43 IST (R-1167) | Requirement "What works before this change goes on working": the pages stay the same pictures. Two change on purpose: W37 ("Saved · Next set") and W29 ("phone" in the place of "iPhone") |
| L5 | Done does nothing in the first second of a page | R-1167, design.md section 7 | Not changed |
| L6 | He sees "Saved" on the wrist after a set | R-1167, pictures W17 and W37 | The rest page keeps it. The set page says "Saved · Next set" (two fresh readers of the pictures, 25 Dec 2026) |
| L7 | A number that is typed on the phone wins in its box, the other box keeps theirs | R-689 (Android); `apple-watch-screens`, scenario "the phone changes a number" | Requirement "A number that they turned on the watch stays", with the words of R-1274 |

## Scope
- **Roles:** member only. **Surface:** the Apple Watch app, switched off for members until the public release.
- **Files:** the shared Swift rules, the watch pages, the picture job, the pair test. The iPhone app says in its message which numbers were typed (one optional field, the link version stays 1); its screens, the Wear OS app and the server do not change.
- **Stands on:** `build/apple-watch-live` 769220ccc (all pages of R-1167); its newer commits come in before the first line of code (task 1.3).
- **Removed or hidden:** nothing.
- **Leaves R-1168:** its design sections 8, 9, 10 and the first point of 6; its tasks 9.3 and 9.4; the gym part of 3.1 and 3.2; five requirements of its spec stay there only as a reference to this change.

## Gate
- Lane: Full (the watch link: the watch sends its sets one time more by itself)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb (the Watch Apps chat; the app shows it as local_302b035d-4121-4984-8113-2dab74c5261a)
- Source: new work
- Critic review: three rounds on these parts inside R-1168 (24 and 25 Dec 2026) and the 24 hard questions of the writer, all answered in review.md. Then a fresh goldfish-critic on this plan (25 Dec 2026): 14 points, 1 of them stopped the build. A 15th point (a turned number is replaced) came from the main chat the same day. Each one is settled by the main chat and answered in review.md
- Preview: no: iPhone and Apple Watch work, the Preview app is Android only
- No new design: the approved quiet line, the pill "Saved on your watch" and the message page are used; the colour of the gym is the rule of the Android watch (DECISIONS.md, 25 Dec 2026)
- Owner yes: "1A 2A" (24 Dec 2026, 20:43 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- What it covers: 2A = yes to building the Apple Watch pages from the two picture sheets of run 51607566257. This change uses the parts of those pages and adds no page of a new kind. He sees the new pictures in the morning list.
