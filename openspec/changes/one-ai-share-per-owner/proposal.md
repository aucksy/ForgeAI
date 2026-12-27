# All trial gyms of one owner share one part of the free AI money (change id: one-ai-share-per-owner)

## Owner summary

| Today | After |
| --- | --- |
| All gyms on a free trial share $15 of AI money each month. One gym can use at most $1.50 of it. An owner with ten trial gyms can use ten parts, and then no trial gym has the AI Assistant until the next month | One owner number can use at most $1.50 a month, with one trial gym or with ten |

**Cost.** Rs 0. No database change, no app release, no new screen or word. It goes with the panel update that brings check-in by location (F221), on your yes: both change the privacy notice, and the notice then changes once.

## Mentor view

- Small risk: with 20 questions a day it needs well over ten gyms in one month, and paying gyms are never held. It is worth it only because the repair is about 20 lines and needs no new table.
- An honest owner with two or three trial gyms does not feel it: 20 questions a day for a whole month cost about $0.50.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner on a trial, under the share | Nothing new | As today |
| Owner on a trial, over the share with all trial gyms together | The line of today: "The AI Assistant is resting till next month. Everything else works as usual." | Everything else; MettleUp HQ can give a gym its own number of questions, and then it is not held |
| Paying owner | Nothing new | As today |
| Front desk, trainer, member | Nothing: they do not have the assistant | As today |
| HQ | The same totals | As today |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| An owner reaches the share | That owner | The line in the assistant, as today | At once |

## Impact map

| Connected journey | Still works because |
| --- | --- |
| A paying gym asks | No money limit is read for it, and it is not added to the owner's row |
| An old owner key with no person | It has no number: the gym's own share counts, as before |
| Speaking to the assistant | The same check, before the clip is heard |
| Writing a workout plan, new words for a message | The same check and the same count |
| HQ's own allowance for a gym | It lifts the share, and the gym is not added to the owner's row |
| Help (its own limits) | Not touched |

## Out of scope

Someone with many phone numbers. And a number that nobody has proven: while a new gym can be made with a typed number, a person can use up the share of another number, or have one share for each number. Both are slow (about 1,800 questions for one share, 20 a day for each gym). The $15 for all trial gyms together stays the last stop.

## What goes away

Nothing.

## Root cause

A-03 gave one gym a share and did not ask "and one person with many gyms?". Stage: the plan's list of who can use it too much.

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit FN-L19-panel-assistant-03 (its second part)
- Row: R-1327
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c)
- Critic review: review.md
- Preview: no: it changes only the panel's server
- No new design: no screen changes
