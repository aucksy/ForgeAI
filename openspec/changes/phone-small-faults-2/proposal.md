# Small faults of the phone app, part 2

## Owner summary
**What you asked (23 Dec 2026, 17:23):** repair the faults of the audit list. This is card R-1300: four small ones, all in the phone app, that need no new decision from you.

| Moment | Before | After |
|---|---|---|
| Your gym asks for a copy of your workouts, and you decide "Yes, send it" or "No" | The question names exercises, sets, weights, reps and notes. The file also has the name, start and end time of each workout, the kind of each set, distances, times, how hard it was, machine settings, and which exercises were done together | The question names all of it |
| You bring back a backup on a new phone. Workout reminders were on | The switch is on, but the phone blocks the pop-ups, and nobody says so. No reminder ever comes | When the app is open on your data, the phone asks for the permission. If pop-ups stay blocked, one notice says so, with the button "Open settings" |
| A suggestion on the Workout tab, the second time you tap "Not now" | It goes away for good, and only a screen reader hears that | The button says "Don't show again" |
| Two notices say what went wrong | The button says "OK" | The button says "Close" |

**My view:** build them. The first is about consent: a member must know what they send. The second loses reminders without a word.

**Who it reaches:** the first, each member whose gym asks for the report. The second, each member who changes phones with reminders on. The others are small.

**Cost:** 5 tasks, code runs in the cloud, and a part of one phone run after 0.88.0. No database, no money, nothing removed.

**Not here:** a button that takes the trainer's version over your own changes, and a way back to "Update routine?". Both replace something that a member made, so each needs its own plan. The pop-up of a team reply that stays after the read: a quick repair could take away one that nobody read (review.md, find 5), and a swipe removes it.

## Mentor view
- **Right problem?** Yes for the report: a yes is worth something only when the question is complete.
- **Simpler way for the report:** send less. No: the gym asked for a copy to read progress, and the same file opens in other apps. The sentence is the repair.
- **Restore:** ask only when reminders were on in the backup and the phone blocks pop-ups. Nobody else gets a question.
- **Risk:** the report's question gets longer. It stands in two short paragraphs, each under the 200 letters that a test already allows.

## Root cause
Found by our own audit (Nov 2026), not by a member.

| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| The report's question is not complete | P2, consent | The sentence was written by hand; the file took the columns of the spreadsheet | Test cases: no test compares the sentence with the columns | WORDS-BEHIND-THE-CODE |
| Reminders with no permission after a restore | P3 | The switch travels in the backup, the phone's permission does not | User states: "new phone" was not a state of the reminder | SETTING-WITHOUT-ITS-PERMISSION |
| "Not now" that means "never" | P3 | Only the spoken name was changed | Pictures: the second time was never looked at | WORDS-BEHIND-THE-CODE |
| "OK" on a button | P4 | The house rule is known, no test reads it | Words: no test | WORDS-BEHIND-THE-CODE |

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | The app never nags for the pop-up permission | Owner, R-452 | one question, only after a restore whose own file has reminders on |
| L2 | "Not now" two times puts a suggestion away for good | R-482 | not touched: only its label |
| L4 | "Pause Workout Timer" and "Your trainer will get in touch" | Owner, 15 Oct and 3 Nov 2026 | not touched |
| L5 | No large-text tests | Owner's rule | none here |

## Who and what
- **Roles:** member. **Surfaces:** the Android and iPhone app.
- **iPhone:** shared code for the report, the label and the buttons. Workout reminders do not exist on the iPhone today, so the restore repair is Android only and an iPhone asks nothing.
- **Removed or hidden:** nothing.

## Gate
- Lane: Full (what a member agrees to send)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb, 9590f02e-b3e7-4cf6-b396-f38b60197bd3 (new Watch chat since 30 Dec 2026)
- Source: new work (audit finds FN-B-words-phone-shop-2-02, FN-B-alerts-phone-cloud-backup-ai-a-02, FN-L9-phone-tracker-components-1-05, FN-A5-phone-components-2-3-01)
- Critic review: done 28 Dec 2026 10:24 (goldfish-critic, fresh reader): 12 finds, 1 blocker and 6 major; each has its answer in review.md
- Preview: no: each change is a line, a label or the phone's own question on a page that exists
- No new design: words, one question of the phone itself, and one notice in the app's own style; before and after are in the owner summary
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
