# Alerts start again for the next person on a shared computer (change id: alerts-start-again)

The part "Restart" of the R-1200 plan. R-1200 was built without it, because the question was still open.

## Owner summary

| Today | After |
| --- | --- |
| The front desk computer is shared. The owner turned alerts on and signs out. The next person signs in, and this computer gets no alerts any more. That person must turn them on again in Settings | Alerts start again by themselves when the next person of the same gym signs in. That person gets only what their own role may see |
| The question "Sign out of this device?" says nothing about alerts | It also says: "Alerts start again on this device when somebody from your gym signs in here." It says so only when it is true |

**What stays.** Somebody of the gym tapped "Turn off on this device": alerts stay off there, also for the next person. The browser blocks alerts: nothing starts. Another gym signs in: nothing starts and nothing moves.

**Cost.** Rs 0. No database change, no app release, no new screen. One panel deploy, on your yes.

## Mentor view

- Right problem: yes. A desk computer changes hands every shift, and a join request that nobody hears is a lost member.
- Simpler where possible: the browser already remembers for which gym alerts were on (R-1200). This change only reads it.
- Risk: a person gets sound that they did not ask for. So the sign-out question says it, and one tap in Settings stops it for the whole gym on that computer.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner, front desk, trainer who signs in next | Alerts of their own role on this computer | Turn them off in Settings |
| The person who signs out | One more line in the question | Sign out or cancel |
| Member, HQ | Nothing | Nothing |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The next person of the gym signs in | That person | Settings says "Alerts are on for this device." | Within 10 seconds |
| The start fails and the internet works | That person | Today says "Alerts are off for this device." with the button | At once |

## Out of scope

What a device does between two people. A device of a removed person.

## What goes away

Nothing.

## Root cause

- The plan of the alerts listed "turn on" and "turn off", not "sign out, then the next person". Stage: user states. Type: SHARED-DEVICE-NEXT-PERSON (repaired in the R-1200 plan; this is its last part).

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit FN-B-alerts-panel-shop-a-01 (named in card R-850), and the open part "Restart" of R-1200
- Row: R-1315
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c). The answer "alerts start again = yes" was decided by the main manager on 25 Dec 2026, under the owner's words of that day that normal scope questions are not put to him.
- Critic review: goldfish-critic, 24 Dec 2026, in the review of the R-1200 plan, which had this part in it (its finds about the sign-out wait, a failed start, two gyms on one computer and "one person's turn off" are repaired in D1)
- Preview: no: it changes only the admin panel
- No new design: one more line of text in a question that exists today
