# A busy answer to a sign-in gets one second try (change id: busy-sign-in-panel)

## Owner summary

| No | Today | After |
| --- | --- | --- |
| 1 | The gym server is busy and answers a sign-in with "too many". The desk sees an error, or the open panel asks the desk to sign in again | The panel asks one time more, at the gym server's own address. Most desks see nothing at all |

**Cost.** Rs 0. No database change, no app release, no new screen, no new words. It goes with the next panel update, on your yes.

## Mentor view

- Right problem: yes. A desk that is signed out in the middle of the day cannot take money or check people in.
- Smallest way: one more try, only for sign-in calls, only for this one answer. A request that was answered "too many" was not done, so nothing can happen two times.
- What it does not do: it does not make the limit bigger. When the second address is busy too, the desk sees the answer as today.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner, front desk, trainer | The panel stays open; a sign-in works | As today |
| Member | The app has the same repair in its own change (R-1298) | As today |
| HQ | Nothing: HQ signs in with Google at its own address | As today |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A sign-in is asked a second time | Nobody | - | - |

## Impact map

| Connected journey | Still works because |
| --- | --- |
| A payment, a check-in, a new member | They are never sent again (scenario "never a save") |
| A wrong code or password | It is never sent again (scenario "a wrong sign-in") |
| "Anything new?" of an open panel (R-1264) | Its way is not touched |
| Our address refuses before our code runs (R-1264 D3a) | That branch comes first and is not touched |
| Sign out | It is never sent again (scenario "never a save") |

## Out of scope

The member app (R-1298). The size of the limit.

## What goes away

Nothing.

## Root cause

- Stage that should have caught it: the test plan of R-1264. It named the answer "too many" of the gym server for a save, and did not ask the same for a sign-in. Repair of the stage: the test file now has one case for each kind of path.

## Gate

- Lane: Full (sign-in)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit FN-L3-server-panel-worker-01 (its second part)
- Row: R-1318
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c)
- Critic review: review.md
- Preview: no: it changes only the admin panel
- No new design: no screen changes
