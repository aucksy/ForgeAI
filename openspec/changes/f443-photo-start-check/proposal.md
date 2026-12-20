# f443-photo-start-check: the database link is never lost for a moment at start-up (F443, TF-138)

## Owner summary

What you asked (20 Dec 2026): "If a bug has been failing tests since December 17th, why the fuck are we not fixing
it? ... whatever it takes to get it out, you do it."

What was wrong. On Android, in the first second after the app opens, one read from the phone's own database could
fail with "the link was already released". The app was fine a moment later, so most of the time members saw nothing (one start-up check was skipped for that
launch). The same fault, hitting the very first read, is what made MettleUp show "could not start" (F346); the app
now opens the link again once in that case. The phone tests' crash check caught the logged error and turned at least 4 runs red since 17 Dec. The fault is not in our
code. It is in a piece of the Expo library that every database read goes through. That piece keeps a list of the
app's live database links. It changes the list under a lock, but it reads the list WITHOUT the lock, on another
thread. At start-up many reads run at once, the list grows, and a read can look at it while it is half rebuilt. Then
it does not find a link that is really there. The iPhone copy of the same piece already reads under its lock, so
iPhone never had this fault.

The fix. The app already patches one Expo library this way after every install (a crash fix from Nov 2026). We add a
second patch: the Android list is now read under the same lock it is written under. Nothing a member sees changes.
The same family of errors goes away with it: the start-up "doesn't contain valid id" error (F346, R-1051) and the
"already released" error on workout reminders and the account load are the two ways this one fault shows.

| Who | Before | After |
|---|---|---|
| Member (Android) | Nothing visible; once in a while a start-up check was skipped for that launch | The same, and the check always runs |
| Member (iPhone) | Not affected | Not affected |
| Phone tests | Red on the crash check about once a day | Green unless the app really fails |

No questions: a clear bug.

## Mentor view

Right problem: this is a real fault in the app's base layer, not a flaky test, and it costs hours of red runs. The
easy fix, retrying the photo check, would hide one symptom and leave the same fault in every other start-up read. Fix
it once where it lives (the library's unlocked read), and keep the app's existing safety nets (the one reopen at
start, the reminders retry) as they are. Recommendation: patch the library; no app screen changes.

## Agreed-behaviour lock

- "It's a confirmed backlog bug." (owner, 18 Dec 2026, tracker row F443): F443 is a real app bug, to be fixed.
- "whatever it takes to get it out, you do it." (owner, 20 Dec 2026, relayed by the main chat): build it now.
- R-917 / F325 (owner-approved, Dec 2026): at every start the profile photo comes back from its backup copy after a
  reinstall, a photo with no copy gets one, and with no photo a left-over copy is deleted. This must keep working.

## Roles and surfaces

Member app on Android (the fix) and iPhone (unchanged: already safe). No gym panel, HQ, server or message change.

## Out of scope

- No change to the profile photo screens or words, the start-up order, or the app's existing retries.
- No new phone flow: the phone-test folders are on hold (testing chat). Existing flows and the unit tests prove it.

## Removed or hidden

Nothing.

## Gate

- Lane: Full (every database read and write, workout logging and member data, goes through the changed lookup)
- Chat: 2299eb13-2f11-4fe9-b60b-a66cfcb10721
- Source: my find (testing chat, fault row TF-138; runs 49940420957, 50056730557, 50219836127, 50594850214)
- Critic review: goldfish-critic, 20 Dec 2026, review.md: 1 A, 4 B, 5 C; every one answered, 9 fixed in the plan
- Preview: no: nothing a member sees or does changes; a library lock only
- No new design: no screen, word or layout changes; a library read now takes its own lock
