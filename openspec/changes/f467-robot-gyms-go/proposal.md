# f467-robot-gyms-go: fake gyms made by test robots clean themselves up (tracker F467)

## Owner summary

**What he asked:** "okay do all that" (23 Dec 2026, about 08:00 IST), his answer to my three questions. He picked: the
server deletes the robots' fake gyms by itself once they are 7 hours old.

**The problem.** Our phone tests make fake gyms on the live server (438 in the busiest day, 22 Dec; about 160 a day since
3 Dec) and nothing removes them. They made the nightly backup too big, which is why it failed from 18 Dec. They also fill your HQ gym list: 81 "new gyms to check"
on 23 Dec were all robots.

**My mentor view.**
- Do it now. Without it the backup is likely to fail again within days (my estimate: from 25 Dec).
- The server does the cleaning, with the same strict rules that removed about 3,200 fake gyms on 22 and 23 Dec and left
  both your gyms untouched. No secret key is needed, and old test branches are covered too.
- Do not build a new count or warning on HQ. If the clean-up ever stops, the fake gyms show up in your list again after 14
  hours by themselves, and the backup warning you already have still works.

**What changes for each role**

| Who | Before | After |
|---|---|---|
| You on HQ | Robot gyms fill the gym list and "new gyms to check" | They are hidden at once. "Show test and demo gyms" still shows them. The System page still counts them, as today |
| You, the backup | Grows every day | Stays small: fake gyms go 4 times a day, the last time 10 minutes before the backup |
| Gym owners, staff, trainers, members | Nothing | Nothing |

**Which gyms can be deleted.** Only a gym that passes every rule: one of the 12 exact robot names; made by a robot (a robot
owner number, or the tests' own key); no phone number of a real person anywhere in it (staff, members, the desk's member
list, enquiries, join requests); no plan and no payment to MettleUp, also not a lifetime plan; no person's app account; not
part of a group; over 7 hours old. RAM Fitness Club and Crispy Curves are also protected by their own codes. The code of every
deleted gym is written down. A deleted gym cannot be brought back.

**Other side**

| What happens | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| A robot makes a gym | Nobody | HQ hides it | Not needed | At once |
| The server deletes old robot gyms | You, if you look | One line in HQ's log: "Deleted 80 fake gyms made by our test robots" | Not needed | Same minute |
| The clean-up stops working | You and Claude | Robot gyms show in HQ's gym list and "new gyms to check" again | HQ "Needs you" count | 14 hours after a gym was made |

**Words before and after:** no words on any screen change.

**One yes from you covers these four points:**
1. HQ hides robot gyms from your list and from "new gyms to check". My pick: yes, they are never real customers.
2. A gym's name becomes one of the rules. On 29 Nov we agreed that the name plays no part. My pick: yes, because the
   name alone is never enough; a real "QA Fitness" with a real owner stays.
3. The clean-up runs by itself 4 times a day, with no yes from you each time. Our rule so far is that every gym delete needs
   your yes; this is a standing yes for fake gyms only. I first told you every hour. My pick: 4 times a day, because the
   backup is the same size and the log stays 6 times shorter.
4. The "daily count of test gyms" in the tracker row is dropped. My pick: drop it, the backup warning covers it.

The live database change is asked for separately, by name, after the tests pass.

## Mentor view

Right problem? Yes. It is the cause behind F463, and it returns by itself. Live read 23 Dec 2026 02:45 UTC: 91 gyms, all
but 2 made by robots, 0 marked as tests.

Ways looked at:
- **A, picked by him: the server cleans by the 0172 rules.** Covers every robot and every branch. Removed 3,053 (22 Dec)
  and 159 (23 Dec) gyms by hand; both real gyms stayed.
- **B, the tracker row's plan: every robot marks its gyms with a secret key.** Safest in theory. It needs a secret in two
  places and changes in 8 iPhone test steps, and one forgotten mark brings the problem back, which is what happened.
- **Robots on the staging server.** The test app is built for the live address, so the tests would stop proving the real
  thing.

What not to build: a new HQ line or count, a new table, a change to any phone test's steps.

Cost: one database change, one code check. Risk: deleting a real gym. Held by the rules (tightened after two reviews), the
21 neighbour cases in the 0172 test, 10 more in the 0174 test, and the double check inside the delete.

## Agreed-behaviour lock

- "Only keep CripyCurves and RAM Fitness Club" (owner, 22 Dec 2026): 3A9DE2 and DAB8DE are never touched. Kept in the
  rules by join code.
- Server cleaner, delete once 7 hours old, strict 0172 rules (his "okay do all that", 23 Dec 2026, answer 1A).
- R-653 C-01 (owner, 29 Nov 2026: "start fixing the most dangerous issues found ... let's start with that plan"):
  nothing recognises a test gym by its name. CHANGED by 1A: the name is one of many rules, never enough alone. A real gym
  called "QA Fitness" or "T5 Gym" is still a real gym on HQ and is never deleted.
- A gym that paid MettleUp is never deleted by a clean-up (0120, G2). Kept, and now true for a lifetime plan set by hand in HQ
  too, which has no end date and no payment row (0030).
- docs/launch/GYM-DELETE.md: a gym delete "runs only with the MettleUp owner's yes, every time". CHANGED for robot gyms only: a
  standing yes, point 3 of the summary. Real gyms: unchanged.
- HQ hides test and demo gyms unless "Show test and demo gyms" is on (R-653). Kept.
- Tracker row F467 says every robot marks its gyms, and a daily count goes on the backup page. Both REPLACED; his yes is
  point 2 and point 4 of the summary.

## Roles and surfaces

Roles: HQ (the owner). Surfaces: the Supabase database (three functions, one timed job), HQ's gym list and "Needs you"
(their data; one comment and one log phrase in HQ code, no deploy), CI (one check), three test scripts. Member app, panel, website and
watches: not touched.

Hidden from what he sees: robot gyms on HQ's gym list and count. Needs his yes (point 1).

## Out of scope

- Left behind by deleted robot gyms: sample logos in file storage, and payment rows in the web database (live read 23 Dec: 3
  requests in all, 0 connected payment companies). Not in the gym copy. `trial_phones` rows: robots make none (0 on 23 Dec).
- HQ's System page still counts robot gyms; two of its four tiles already say so. Unchanged from today.
- Someone who types a robot gym name and a robot phone number when signing up loses only that new gym. Accepted: both are
  made up and written nowhere for the public. The same holds for a website demo gym or a "turn on the shop" gym with exactly a robot
  name and no real phone (design, "Risk taken").
- The try-out planner leaving out flows when the test key is empty: a separate idea.
- The page-by-page backup (F463 task 6.4).

## Root cause

**Gap: 3,000 robot gyms on the live server, none marked, for 19 days.**
- What he saw: the backup failed from 18 Dec (F463); HQ said "81 new gyms to check".
- Stage that should have caught it: verify of R-653 (29 Nov to 1 Dec).
- Why it missed: the fix worked only after a hand step, written in the notes as "then set GitHub secret QA_GYM_KEY and add
  its hash row on live". Nobody did it, and nothing checked it. A run without the key prints a line and goes on. The code
  check that every robot marks its gym looked only at the Android scripts, never at the iPhone workflow, which marks
  nothing.
- Why a process cause: a change could be called done while its outside setup step was still open.
- Gap type: OUTSIDE-SETUP-NOT-CHECKED. The register already has it (19 Dec 2026, Google sign-in in the Preview app), so
  this is a repeat and the stage needs a redesign.
- Fix to the stage: this change removes the outside step altogether (no key), and its check reads the workflows too. For
  the stage itself, proposed for his morning yes list: a change with an outside setup step has a task that reads the
  outside system and quotes the answer, and it cannot be archived without that line.
- Re-run proof: that question asked of R-653 gives "qa_gym_key has 0 rows live, no GitHub secret QA_GYM_KEY", so R-653
  would have stayed open.

## Gate

- Lane: Full (deletes gyms and their member rows on the live database)
- Chat: OpenCode session (21 to 23 Dec 2026, F463 and F467)
- Source: my find (F463, 21 Dec 2026; tracker F467)
- Critic review: done 23 Dec 2026, goldfish-critic and goldfish-promises (review.md): 0 blockers, 13 + 12 points, all answered
- Owner yes: "YES and YES" (23 Dec 2026 08.57 IST), to the four points of the summary and to the playbook line. The live database change is asked for separately
- Preview: no: nothing in the member app changes
- No new design: no screen or word changes; HQ's list only stops showing robot gyms
