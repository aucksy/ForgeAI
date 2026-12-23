# Proposal: a release waits about 1 hour when it uses the version that was tested at night

## Owner summary

**What you asked (22 Dec 2026, 17:54 IST, main chat):** "Yeah, man, do it. I want this released. And yes, optimize the
release process. We have to make things faster. The release process have been really, really slow. So whatever you think
is best for faster releases, let's do it."

**My view, in 3 lines.**
1. Good idea. On 22 Dec the Android tests took 2 h 53 min, and one failed test then held the release for hours. The app
   build took 39 minutes more, and about 10 of those minutes repeat tests that were already green.
2. A short list of tests can stop a release. All other tests still run, and their failures go on a fix list.
3. A crash always stops a release, in every test. So a shorter list does not hide the worst kind of bug.

**The must-pass list (please read this part).** A release stops only when one of these does not work:

| What must work | What the test does |
|---|---|
| Sign-up and sign-in | A new person signs up. A member signs in with Google or a phone number. No internet shows a clear message. |
| Gym join | A person opens the gym's link or scans the QR, and joins. A declined person sees it. A person the gym added can join. |
| Workout | A full real workout: warm-up, sets, rest, the rest alert, finish. The numbers are saved. Start, set boxes and finish can always be tapped. |
| Saved data | Backup and restore bring everything back. Past workouts stay. Erase deletes only when asked. |
| Money | MettleUp Plus locks and unlocks the right things. The price shows (iPhone test). Paying the gym shows the right amount. |
| Member and front desk together | A member joins, checks in or orders, and the gym's screen shows it, and the other way round. |
| Crashes | No crash and no freeze in any test, also in the tests outside this list. A database error at the start of the app counts as a crash. |
| App updates | The new version installs over the old one, opens, and a saved workout is still there. |

**What moves to the fix list (it no longer stops a release).** The watch, charts, themes and light mode, routines screens,
target suggestions, help and AI chat, "bring a friend", and notifications other than the rest alert. They still run
every night. Each release shows you what failed there, one plain line each.

**What changes for you.** You release the version that was tested last night. From your "release" to the app on Play:
about 1 hour, also when one must-pass test must run again (an estimate; the first release with it measures it). If you
want a change from the same day in the release, small changes add their own tests; a change to a shared part (database,
services, theme) still needs a full run of almost 3 hours. My pick is always the night version.

**One limit I add to what you read.** You read: "a red proven a faulty test does not block". For a must-pass test I also
want the corrected test to pass once on the same phone. Reason: a broken test stops early, so the steps after it were
not tested. And on 13 Dec a real gym join bug was marked "faulty test" by mistake for 8 days. It costs 10 to 40 minutes.

**What does not change.** You still say "release". The tag still quotes your words. No test is deleted.

**Money.** Rs 0. The cloud machines are free for this project.

**Questions for you:** one. Is the must-pass list right? A: yes, as above (my pick). B: also put the watch on the list;
then a watch test that fails stops the phone app's release too.

## Mentor view

- Right problem? Yes. From 11 to 13 Dec one release used 109 phone runs, 48 of them red. Since 15 Dec the fault log has
  80 faulty tests, 20 cloud faults and 14 real app bugs. Most red runs did not protect members.
- Simpler way? Most of the machinery exists (R-1069: newest night round, then only red and changed parts). This change
  shrinks it: old paths go out, and one list replaces three rule sets.
- Do not build: a new "release score", a new dashboard, or a way for a chat to clear its own red without evidence.
- Risk: a real bug outside the list can ship. Limits: crashes always block; each red outside the list needs a written
  cause before the tag; a real bug that loses data, money or access counts as must-pass wherever it is found.

## Agreed-behaviour lock

1. "I just do not want to say that a cloud test run failed because of a faulty test ever again... without compromising
   the accuracy." (16 Dec 2026, testing chat)
2. The 5 points he read on 22 Dec (docs/CLAUDE-NOTES.md, R-1099): (a) passed means passed, only the failed test runs
   again; (b) a short must-pass list blocks, the rest goes on a fix list; (c) a red proven a faulty test, with a picture,
   does not block; (d) a new test passes twice before it can block; (e) release from the version that passed overnight,
   plus tests of what changed. Goal about 1 hour. Replace old gate code, add no layer.
3. He sees the must-pass list in plain words before it goes live.
4. Never release without his "release" (global rule 10). The tag guard does not change here.

## Out of scope

- His typed yes counting for one version (the 6th item): it changes a guard and needs his own yes by name.
- The admin panel deploy check, the landing robot's own rules, and the pre-push check.

## Roles and surfaces

Owner and Claude chats only. No member, gym or HQ screen changes. Nothing users see goes away.

## Gate

- Lane: Full (the check that protects every release)
- Source: new work
- Chat: 934d14cf-54bc-4a3a-b0ea-42336fae3446
- Critic review: goldfish-critic, 23 Dec 2026, 10 A, 11 B, 4 C; all answered (review.md)
- Owner yes: pending (the direction has his yes of 22 Dec; the must-pass list waits for his answer)
- No new design: no screen changes; scripts, workflows and one list file only
