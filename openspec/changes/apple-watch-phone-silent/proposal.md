# Apple Watch: the iPhone does not answer, the gym's colour, the spoken line, the tip (R-1273)

## Owner summary
**What this is:** five small parts of the Apple Watch app. They were in the big plan for heart rate and steps (R-1168) and waited there for nothing: none of them needs Apple Health. Nothing here needs a new yes from you.

| Moment | Now | After this change |
|---|---|---|
| You log a set, the iPhone is near, but its app gives no answer | The watch says nothing. You think that the set is lost | After 1 minute the rest says "Open MettleUp on iPhone", and for 2 seconds "Saved on your watch". After your final set a page says "Open MettleUp on your iPhone. Your set is safe on your watch." |
| You log a set with no rest after it | "Saved" stands for 2 seconds over the numbers of the next set. It reads as if that set is done | "Saved · Next set" |
| Your gym has its own colour | Orange | The colour of your gym, as on the Android watch. No gym = orange, as in the pictures you approved |
| A blind member stands on the orange line in the rest | He hears only "End the rest and open the next set" | He hears the next numbers first: "Next: 62.5 kg × 8. End the rest and open the next set" |
| A new member opens the first set of an exercise | He sees the old numbers and has to find out by himself how to change a number | "Tap a box, turn the crown", until he did it 3 times or saw it on 10 exercises |

**My view:** build it now. The first part closes a serious gap: a member who thinks that his set is lost logs it a second time or stops using the watch. The other four are small and are ready on Android already.

**What it cannot do**
- The watch knows only that the iPhone gives no answer, not why. If MettleUp is open on the iPhone and still gives no answer (rare), the words are of no help. The set stays safe on the watch in that case too.
- If you raise the arm and the words were not there before, they take 5 seconds to come: the watch asks the iPhone one time more first.
- The words never cover the next set. So a member with no rest timer sees them only after his final set. In his workout he sees "Saved on your watch" after each set that the iPhone does not answer.
- If a closed iPhone app takes a set by itself is not proven yet. Your own watch shows it in the first test version.

**Cost:** no money. About 2 hours of one cloud Mac (estimate). **Your time:** 3 points on your watch with the first test version, about 5 minutes.

### Who sees what
| Who | What he sees | What he can do |
|---|---|---|
| iPhone member with an Apple Watch, before the public release | Nothing new: the watch app is switched off | The same as today |
| Aakash with a test version | All five parts | Train with it |
| Member with a rest timer, iPhone silent for 1 minute | The rest with "Open MettleUp on iPhone" | Go on; open MettleUp on the iPhone |
| Member with no rest timer, iPhone silent for 1 minute | "Saved on your watch" for 2 seconds after each set; after the final set the page "Open MettleUp on your iPhone" | The same |
| Member whose iPhone answers | "Saved", or "Saved · Next set" when no rest follows; never the new words | The same as today |
| Member of a gym with its own colour | The pages in that colour | The same as today |
| Locked member (no MettleUp Plus) | The locked page, nothing of this change but the gym's colour | See the plan on the phone |
| Android member | Nothing of this change. "Saved · Next set" comes to the Android watch in its own batch (R-1274) | The same as today |
| Gym owner, staff, trainer, HQ | Nothing new | The same as today |

## Mentor view
- **Right problem?** Yes for the silent iPhone. The set is safe today too, but he cannot know it. An app that keeps quiet about a set loses his trust.
- **Simpler way?** To say "Saved on your watch" after each set, always. Refused: with an iPhone that answers in 1 second he would read two messages for each set.
- **Why not a buzz or a red page?** Nothing is lost, and nothing is urgent. A quiet line and one page at the end are enough.
- **Not built here:** the card on the iPhone for a set that could not be saved (R-1169); every part with Apple Health (R-1168); "New on your watch"; the word "Saved" on the Android watch (R-1274).
- **Risk:** the words come when nothing is wrong. So a slow iPhone has 60 seconds, the watch asks one time more after 45 seconds, and time with the iPhone out of reach does not count when he logged a set in that time.

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | A set that waits for the iPhone more than 1 minute: the watch says "Open MettleUp on your iPhone" | `apple-watch-foundation`, design.md, line P4; R-1168, lock L12 | Requirement "The iPhone does not answer" |
| L2 | The watch in the gym's colour | Owner, 29 Oct 2026 (Android); decided for the Apple Watch on 25 Dec 2026 (DECISIONS.md) | Requirement "The gym's colour" |
| L3 | The tip until used 3 times or shown on 10 exercises | R-455, 12 Nov 2026 | Requirement "The tip" |
| L4 | The look of the pages | Owner, "1A 2A", 24 Dec 2026, 20:43 IST (R-1167) | Requirement "What works before this change goes on working": the pages stay the same pictures |
| L5 | Done does nothing in the first second of a page | R-1167, design.md section 7 | Not changed |
| L6 | He sees "Saved" on the wrist after a set | R-1167, pictures W17 and W37 | The rest page keeps it. The set page says "Saved · Next set" (two fresh readers of the pictures, 25 Dec 2026) |

## Scope
- **Roles:** member only. **Surface:** the Apple Watch app, switched off for members until the public release.
- **Files:** the shared Swift rules, the watch pages, the picture job. The iPhone app, the Wear OS app, the server and the message of the link do not change.
- **Stands on:** `build/apple-watch-live` 769220ccc (all pages of R-1167).
- **Removed or hidden:** nothing.
- **Leaves R-1168:** its design sections 8, 9, 10 and the first point of 6; its tasks 9.3 and 9.4; the gym part of 3.1 and 3.2; five requirements of its spec stay there only as a reference to this change.

## Gate
- Lane: Full (the watch link: the watch sends its sets one time more by itself)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb (the Watch Apps chat; the app shows it as local_302b035d-4121-4984-8113-2dab74c5261a)
- Source: new work
- Critic review: three rounds on these parts inside R-1168 (24 and 25 Dec 2026) and the 24 hard questions of the writer, all answered in review.md. Task 1.1 asks for one more fresh reader before any code
- Preview: no: iPhone and Apple Watch work, the Preview app is Android only
- No new design: the approved quiet line, the pill "Saved on your watch" and the message page are used; the colour of the gym is the rule of the Android watch (DECISIONS.md, 25 Dec 2026)
- Owner yes: "1A 2A" (24 Dec 2026, 20:43 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- What it covers: 2A = yes to building the Apple Watch pages from the two picture sheets of run 51607566257. This change uses the parts of those pages and adds no page of a new kind. He sees the new pictures in the morning list.
