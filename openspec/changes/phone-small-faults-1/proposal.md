# Small faults of the phone app, part 1

## Owner summary
**What you asked (23 Dec 2026, 17:23):** repair the faults of the audit list. This is card R-1277: five groups of the list, all in the phone app, that need no new decision from you.

| Moment | Before | After |
|---|---|---|
| Your gym has no leaderboard, or the phone was offline when Settings opened | The row "What my gym can see" is not there. The app sends a weekly summary to your trainers, and you cannot find the switch that stops it | The row is always there while you are in a gym. A switch that is on always shows, also offline, and stays on the page after you switch it off |
| You switched "Include photos in my backup" on in an old version | The photos still go into your phone's Google backup. No page shows the switch, so you cannot stop it | The switch stands on "Backup and restore" while it is on |
| You look at the demo and tap "Save as a spreadsheet" or "Ask an AI" | The demo's workouts are in the file and in the text, as if they were yours | They hold only your own workouts |
| The gym widget says "Open MettleUp to see how busy it is now" | A tap opens the camera to check in | A tap opens the Gym tab. "Check in" on the widget still opens the camera |
| "You can change both in Profile", then "Open Profile" | Your Profile opens, and the two answers are not on it | The page with both answers opens |
| Your trainer gives a plan a new name | The folder keeps the old name | The folder takes the new name. A name that you gave it yourself stays |
| A watch update waits and you tapped "Later" | Nothing shows it until the next pop-up | Settings, "Your watch" says that the watch has an older version, and a tap looks for the update on the watch |
| You share a routine, and you chose your own rep range | The other person gets other numbers than you see | They get the numbers that you see |
| You hid an exercise, then the app builds a plan | The plan can have the hidden exercise | The plan leaves it out |

**My view:** build them. The first two are about what leaves the phone: a member must always reach the switch that stops it. The others are lines and taps that say something untrue.

**Who it reaches:** the first row reaches each member who opens the page offline, and each member of a gym with no leaderboard (no gym today, as far as the code says: the leaderboard is open to every gym now). The photo switch reaches few people: the app stopped offering it on 4 November, before the first real members came.

**Cost:** 13 tasks, code runs in the cloud, and one phone run after 0.88.0. No database, no money, nothing removed.

**Not here:** the demo on the home-screen widget (Mobile Apps changes that file now); a deleted workout that the gym's offer still counts (it needs a database step); sore areas in the "Ask an AI" text (health words that would leave the phone: your decision).

## Mentor view
- **Right problem?** Yes for sharing: "on by default" is honest only when "off" can be found.
- **Simpler way:** show every sharing switch always. That promises switches for things that the gym does not have. So the row is always there, and each switch keeps its own condition.
- **A switch that is on can always be switched off**, also offline. The name, gym mates, trainers and machines switches follow this. A page that is slow to hear from the gym says so, and never says "nothing" too early.
- **The watch row says only what the phone knows:** the watch has an older version. Play may have no newer one yet, so the row does not promise an update.
- **What we do not build:** a new way to back up photos to Google. The card comes back only for who has it on.
- **Risk:** a plan's folder changes its name while the member looks for the old one. It happens only when the trainer renamed it and the member did not.

## Root cause
Found by our own audit (Nov 2026), not by a member.

| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| Sharing switches out of reach | P2, privacy | The page was made for the leaderboard (R-133). Later switches were put on it, and the row kept the old condition | Impact map: nobody asked "when does this page not open?" | SWITCH-BEHIND-ANOTHER-SWITCH |
| Photo switch out of reach | P2, privacy, few people | R-320 took the card off the page and left the copy running | Plan of a removal: no line for members who had it on | REMOVED-BUT-STILL-RUNNING |
| Demo in the exports | P3 | Each reader of workouts must leave the demo out by itself | Test cases: no export test with the demo loaded | DEMO-READ-AS-REAL |
| Taps and words that do not match | P3 | The words changed, the tap did not | Words: read alone, not with the tap | WORDS-BEHIND-THE-CODE |
| Old plan name | P3 | The save keeps the folder's name, to protect a member's own name | User states: "the trainer renames" was not a state | OTHER-SIDE-NOT-TOLD |
| Watch update not shown | P3 | The pop-up was the only sign | User states: "Later" had no "then" | NO-WAY-BACK |

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | The words of the page "What my gym can see" | Owner, 3 Nov, 14 Nov and 5 Dec 2026 | no approved line changes; three lines are added |
| L2 | One backup: the MettleUp account | Owner, 4 Nov 2026, R-320 | still works: a member who never had the photo copy sees no card |
| L3 | A tap on the gym widget checks in | R-320 | F4: with a fresh reading the whole widget checks in; "Check in" always does |
| L4 | The member's own folder name and edits stay | 16 Oct 2026, C3-25 | F6 and its negative |
| L5 | "Later" on the watch update: not again for 24 hours | R-438, R-444 | not touched: a row is not a pop-up |
| L6 | No large-text tests | Owner's rule | none here |

## Who and what
- **Roles:** member. **Surfaces:** the Android and iPhone app; the gym widget is Android only.
- **iPhone:** the shared code brings F1, F3, F5, F6, F8 and F9 to the iPhone. The photo card, the widget and the watch row are Android only: an iPhone that got the photo setting from a restored file sees no card, because its words are about Android's backup, and the copy never leaves the app's own folder.
- **Removed or hidden:** nothing.

## Gate
- Lane: Full (member data that leaves the phone)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb, 9590f02e-b3e7-4cf6-b396-f38b60197bd3 (new Watch chat since 30 Dec 2026)
- Source: new work (audit finds FN-L4-phone-components-2-01, FN-B-switch-phone-screens-2-a-03, FN-B-switch-phone-tracker-services-1-a-02, FN-B-words-phone-native-01, FN-B-words-phone-onboarding-db-03, FN-B-words-phone-tracker-components-1-01, FN-B-words-phone-tracker-components-2-01, FN-B-truth-phone-tracker-services-1-a-01, FN-A3-notes-claude-1-07, FN-B-switch-phone-tracker-services-2-a-02, FN-B-switch-phone-screens-1-a-04, FN-B-words-phone-tracker-services-2-01)
- Critic review: done 28 Dec 2026 00:51 (goldfish-critic, fresh reader): 14 finds, 1 blocker and 6 major; each has its answer in review.md
- Preview: no: each change is a row, a line or a tap on a page that exists
- No new design: rows, switches and lines in the style of the pages they stand on; before and after are in the owner summary
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
