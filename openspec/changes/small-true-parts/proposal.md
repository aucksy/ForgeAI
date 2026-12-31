# Small parts of the phone app that say one thing and do another

## Owner summary
**What you asked (23 Dec 2026, 17:23, and "clear the audit issues"):** repair the faults of the audit list. This is card R-1303: seven small ones in the phone app that need no new decision from you.

| Moment | Before | After |
|---|---|---|
| A member with "Rep range: Strength" shares a routine as text | their page shows 3–6 reps, the message says 6–10 | the message says 3–6 too |
| "You can change both in Profile", "Open Profile" | opens the Profile tab, where the goal and the experience are not | opens "Your profile", where they are |
| A member whose saved profile came back goes straight into the gym | a note says "We set you up as New to lifting and Build muscle", which is not true for them | no note |
| The widget "Gym right now" has an old reading | "Check again" and "Open MettleUp to see how busy it is now", but a tap opens the check-in scanner | "Not known now" and "The Gym tab in MettleUp shows how busy it is now"; with no reading yet: "It shows here as soon as we know"; the button "Check in" stays |
| A person with no plan yet, or with only a day pass, picks a plan to pay online | "No joining fee.", though the desk can add one | no plan yet: "The desk may add a joining fee."; only a day pass: no line about it; a member whose plan runs still reads "No joining fee." |
| A blind member signs in with their number, saves their history to a file, or brings back an old Drive backup | the screen reader says nothing | it reads the result |
| A blind member opens the monthly report | the calendar reads only numbers | "5, trained", "30, today" |

**My view:** build them together in one small change. None is urgent. The shared routine is the one that most people can meet.

**Who it reaches:** members who share routines, use the widget, or use a screen reader.

**Cost:** 4 small tasks, code runs in the cloud. No database, no new screen, nothing removed.

**Not here:** opening a routine file with a tap (new way into the app), and gym messages that stay silent on OPPO phones (the alert files are in work by another chat). Other cards that speak only on Android when their words change (the account card, the backup file page) stay as they are.

## Mentor view
- **Right problem?** Yes, each is a place where the app says one thing and does another. They are small, so one change and one check for all.
- **Should the widget's tap open the Gym tab?** No. The tap checks a member in, and that is why they put it there. The words were wrong, not the tap.
- **Should the shared file carry the chosen range too?** No. The other phone has its own setting. The file keeps the routine as it is stored.
- **Risk:** low. No saved data changes.

## Root cause
Found by our own audit (Nov 2026), not by a member.

| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| The shared text has other ranges | P3 | The setting "Rep range" came later than the share; only the screens learned it | Impact map: the share was not on the list of places that show a range | FAMILY-NOT-SWEPT |
| "Open Profile" and the widget words | P3 | The words were written for an older place or tap | Test cases: no test reads the words together with the tap | WORDS-BEHIND-THE-CODE |
| Results not read aloud | P3 | Each card made its own line of text; the shared error line speaks, these do not | User states: "screen reader on" was not a state for these cards | STATE-NOT-LISTED |

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | A tap on the gym widget opens the check-in scanner | R-320 | kept |
| L2 | An old reading never says "now" as a fact | R-320 | kept: "Not known now" |
| L3 | "Rep range" applies to every row, and a timed hold keeps its own | Owner, Oct 2026 | kept, now also in the text |
| L4 | A line is spoken one time, never two times | Phase 7, useAnnounce | kept |
| L5 | No large-text tests | Owner's rule | none here |
| L6 | "No joining fee." in the online list | R-950, 9 Dec 2026 | kept for a member who renews; not shown to a person who can still pay the fee (decision of the main manager, 30 Dec 2026, 04:32) |

## Who and what
- **Roles:** member. **Surfaces:** the Android and iPhone app.
- **iPhone:** the same shared code; the widget is only on Android.
- **Removed or hidden:** nothing.

## Gate
- Lane: Full
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb, 9590f02e-b3e7-4cf6-b396-f38b60197bd3 (new Watch chat since 30 Dec 2026)
- Source: new work (the audit list, small finds of the phone app)
- Critic review: review.md (goldfish-critic, 30 Dec 2026: 3 serious and 7 other finds, all answered)
- Preview: no: words, one target of a button, and spoken lines on screens that exist
- No new design: words and a page that exist today; before and after are in the owner summary
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
