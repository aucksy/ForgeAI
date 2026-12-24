# "See request" opens that person's request

## Owner summary

You said, 22 Dec 2026: "clicking on see request does not open their own card to start actioning. It just goes to the
today page of the admin panel, and then they have to kind of find where to go."

You are right. The fix is in the admin panel only.

**Before:** "See request" opens the Today page. For "Become a member" the page stays at its top, and the desk searches.
**After:** "See request" opens that person.

- "Become a member": the page goes to that person, and their form "Membership request" opens, filled in. The form stays
  closed when a free trial runs, when an online payment is still open, or when the panel does not know the payment yet.
  Then the desk sees the row with the ring and taps the button itself.
- "Ask the desk to add me": the page goes to that person's row, with a coloured ring. The row has its buttons: "Add as
  member", "Update number on this record", "Close as not a member". The form does not open by itself here, because the
  row has more than one possible answer and may carry a warning.
- "Confirm number" and "Review" (pause or renew) had the same fault. They now go to that person's row with the ring.
- The alert on the phone or computer does the same as the bell.
- "Needs you" at the top of Today now also counts people who asked to join online (not a running free trial, and not a
  person the desk moved to a later day).
- The tap approves nothing. Only the buttons on the form or the row do.

### Mentor view in short
1. Right problem: a request at the counter is the panel's most urgent job, and the button did not keep its word.
2. Better than a new page: the form and the rows exist, so the button opens them. No new page to learn.
3. Do not build: approving straight from the alert. The desk must see the plan and the money first.

### Who sees what
| Who | What they see | What they can do |
|---|---|---|
| Owner | That person's form or row | Approve, make member, decline, update number |
| Front desk (also a trainer: every trainer sign-in is a desk sign-in) | The same, without the owner-only "Update number on this record" | As today |
| Member | No change | No change |
| HQ | No change | No change |

### Other side
| Action | Who must know | What they see | How fast |
|---|---|---|---|
| The desk opens a request | Nobody | Nothing: opening is not an answer | - |
| The desk answers it | The member | The same messages as today | As today |

### Words
| Where | Words |
|---|---|
| While it looks | "Opening the request…" |
| Already finished | "This request is already finished." then what happened, then "Open Enquiries" or "Open Members" |
| Not found | "We could not find this request. It may be old, or from another branch. Look for the person in Enquiries." then "Try again" and "Open Enquiries" |
| The read failed | "We could not load your requests. Check your internet, then tap "Try again"." |
| No internet | "You have no internet, so we cannot open this request. Connect to the internet, then tap "Try again"." |
| Needs you | "1 online join request to review" / "3 online join requests to review" |

No questions for you.

## Mentor view

The ask is right. The bell verb "See request" promises one request and opened a page of cards. The same fault is in every
kind whose alert opens Today: online_join, phone_link and plan_request have no place at all, and desk_ask only has its
section, not its person. So the fix is one rule for the family, not one more special place. The cheap version (add three
section names to the old list) would still leave the desk to find the person among several, so it is not enough. A new
"request" page would copy two cards and a form: more to learn, more to keep the same. Recommendation: one address per
alert, resolved to the person on Today, using what exists.

## Root cause

- What he saw: "See request" on a "Become a member" alert opened the top of Today; the person was far down the page.
- Stage that should have caught it: the critic and the impact map of change desk-adds-missing-member (1b, item E15). That
  change gave desk_ask a place on Today and left online_join, phone_link and plan_request without one, and a unit test
  even wrote it down as right ("Other kinds keep their old landing (the top of their page)").
- Why it missed: wrong judgement. The plan asked "does the new kind land well?" and not "does every kind with this verb
  land well?". Why: the impact map lists files and words that are touched; it does not ask for the other members of a
  list when one member gets a special case. No test tapped the button for online_join and looked at what was on screen.
- Gap type: SIBLING-LEFT-BEHIND (a fix for one entry of a list, while the other entries with the same promise keep the
  fault). New type in the gap register.
- The fix to the stage: a special case for one entry of a list names every other entry in the plan with "same fault: yes
  or no". Here the test goes over ALL verbs of the bell: a kind that opens Today must be a kind that opens its request.
- Re-run on the old plan: the new test (every kind with a verb whose alert opens "/" is in REQUEST_KINDS) fails on
  today's main for online_join, phone_link and plan_request.

## What changes

- One address for a request, `/request/<alert id>`; Today finds the person by the alert, lands on their row, rings it,
  and for a join request opens the form that its button opens.
- The bell, Today's "Latest from your members", the in-page notice and the push alert use it.
- "Needs you" counts online join requests.
- The old special place for desk_ask goes away (the new rule covers it).

Out of scope: the member app, HQ, the database, the receipt, the words of the alerts, other bell verbs (they open the
page that lists the job; see design "Other verbs").

Nothing that users see is removed.

## Agreed-behaviour lock

- "ideally, when they click on see request, it just opens the card for them to start actioning somehow" (22 Dec 2026).
- R-1007 (12 Dec 2026, bell design A): one button per job, and the button never does the job by itself.
- R-1097 E15 (18 Dec 2026): the desk request opens Today at "Members not on your list".
- R-978: a paid request opens the one member form with Plan and Payment locked.
- R-542: a request with an online payment still open is closed on purpose only when the desk taps "Make member".

## Gate

- Lane: Standard
- Chat: da2bd8d6-4fa9-4712-b806-20785852a706
- Source: his test (22 Dec 2026)
- Critic review: goldfish-critic, 22 Dec 2026, 12 findings (4 A, 7 B, 1 C), every one answered in review.md, plan changed before any code
- Preview: no: admin panel only, nothing in the Android app changes
- Owner yes: "please have a nested chat to plan that and fix that, and get it out as soon as possible" (22 Dec 2026, about 09:10 IST, chat eec228c8-e94a-48f6-8dff-0b7f449d46f0)
- No new design: the existing form, rows and ring are reused; the only new thing is one small notice card in the panel's own card style
