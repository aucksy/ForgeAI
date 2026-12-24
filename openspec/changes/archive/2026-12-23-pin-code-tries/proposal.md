# A sign-in code holds its limit of 5 tries, and the unused way to get one is closed (R-1184)

## Owner summary

**What went wrong (repaired, live since 23 Dec 2026).** Before "Verify with WhatsApp" we had another way: we send you a 6-digit code. No screen uses it now, but the server still answered it. Its limit of 5 wrong tries failed when many guesses arrive in the same moment. A stranger who knows an owner's mobile number could then guess a Forgot PIN code, set a new PIN and read the gym's records.

**What changes for you.** You see no change. The server takes each try in one step before it looks at the code, so 5 is always 5. And the old way is closed while "Verify with WhatsApp" is on.

**Cost.** Rs 0. No database change. One gym panel deploy, on your yes.

## Mentor view

- Right problem: yes. The chance was small, but the harm is the worst that we have.
- Simplest way: two small changes in one file. A full delete of the old way is not for today: it is the spare way if WhatsApp closes the new one.
- What not to build: a new limit for each internet address. It would not help, because the guesses can come from many addresses.
- Recommendation: put it live first, before every other waiting line.

## Root cause

**What people see:** nothing; that is why nobody told us.

**First stage that could have caught it: the tests of F187 (8 Nov 2026).** The test sent the 5 wrong codes one after the other. Each guess waited for the one before it. A real attacker does not wait. The code read the count, compared, and wrote "old count + 1", so guesses in the same moment all read 0.

**Why it was missed again:** when "Verify with WhatsApp" took its place, the plan said "this file's send path stays". Nobody asked who can still call it. The audit found it before (A-34), and it waited with no owner.

**Type:** LIMIT-COUNTED-AFTER-THE-ACT: a limit is read first and written later, so parallel calls all pass. The one-use step in the same file is right, because it is one database step.

**Fix to the stage, for the whole type:** one line for the plan checklist, for his yes: "Each limit (tries, times a day, places) names the one database step that takes the place, and its test sends many calls in the same moment." Checked in this change: the PIN sign-in on the gym server holds a lock for each number (0048, 0121), so it is right.

**Proof on the old case:** the first new test sends 40 wrong codes and then the right one in the same moment. On the code before this change the right one was accepted.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| Forgot PIN never tells if a number has an account | F187 | Unchanged: the closed answer is the same for every number |
| A right code works one time, 10 minutes, 5 tries | F187 | Unchanged, and now true for calls in the same moment |
| "Verify with WhatsApp" for owners, new gyms and members | F465, R-458, R-513 | Unchanged: its own routes |
| The old way answers when "Verify with WhatsApp" is off | 8 Nov 2026 | Unchanged |

## What Changes

- deploy/panel/phoneCode.js: `/send` and `/verify` answer NOT_AVAILABLE while the inbound way is set up; `/send` counts an ask, and `/verify` takes a try, in one database step.

## Out of scope

- Other points of the review: their own changes.

## Capabilities

- sign-in-code (new): the 6-digit code that proves a mobile number.

## Impact

deploy/panel/phoneCode.js and its test. No screen, no words, no database file, no member app, no app release. No "What's new" line and no help article: no user can notice it, and a public line would show the hole.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Critic review: goldfish-critic, 23 Dec 2026: 9 findings, 2 of them block; all answered in review.md
- Preview: no: it changes the gym panel's server, not the Android app
- No new design: no screen and no word changes
- Deploy yes: 23 Dec 2026, 20:43 IST; live since 22:20 IST
- Needs his own yes later: the one line for the plan checklist
