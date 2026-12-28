# The demo gym shows what the gym panel has now (R-1395, F646)

## Owner summary

**What you asked (28 Dec 2026):** "Hey, so we have not updated our demo gym since so many days. We have made so many changes since then to the admin app. So have an subagent analyze everything and update the demo gym to show all the latest features accurately."

**My view**
- Right ask, and the right time: the demo is what an owner sees at a gym visit and from our web page.
- 47 parts were compared. 8 are full, 16 are partly there, 18 are hidden and 5 are wrong.
- We bring them in by what sells first, in parts that each go live alone. A machine check then keeps the demo up to date.

**What changes for each role**
- A visitor who opens the demo as the owner sees the bell with 13 things (12 once the bell was opened, because its one news line is then seen), and "Latest from your members" on Today. A finished job leaves the list.
- A visitor who opens the demo as the front desk sees the same bell without complaints and workout questions: 10 things, then 9.
- A new owner who tries the practice gym ("Start demo" in the panel) sees the same gym as now. WhatsApp opens with the text only, and "Call" says that it does nothing here. The practice gym can never be put online by mistake.
- Real gyms, members and trainers: nothing changes. WhatsApp, calls, "Verify with WhatsApp" and "Put gym online" stay as they are.

**Before and after (parts 0 and 1A)**

| Place in the demo | Before | After |
|---|---|---|
| Top right | No bell | The bell with a number, "Do now", "Do today", "For your info" and "History" |
| Today | No news from members | "Latest from your members" with the newest 5 lines |
| Needs you | A button "Turn on alerts" that cannot help in a demo | No such button |

**In every part of the demo:** the made-up numbers are all of one kind, WhatsApp opens with the text only, and a call button says that it does nothing here.

**Who sees what** and **Other side:** the two tables in design.md.

**NOT in this plan yet:** parts 1B, 2, 3 and 4 (see "Parts"). Their tasks are written before their build starts.

No question for you.

## Mentor view

- The problem is real. A part that the demo does not know hides itself, so nobody saw that the demo fell behind.
- A simpler way was looked at: one long update of everything. It is not better. It would be live only after the last part, and the best-selling parts would wait for the smallest ones.
- What we do not build: made-up AI answers, a payment that looks real, or anything that is still switched off for real gyms.
- Cost: no money. The demo stays one page in the browser with no server.
- My recommendation: part 0 first, then the practice gym (0B), then the bell (1A), then the rest in the order of "Parts".

## Agreed behaviour (lock)

1. "enough data so all the functionalities can be shown in all its glory" (14 Nov 2026, R-540). Requirement "The bell works in the demo".
2. "update the demo gym to show all the latest features accurately" (28 Dec 2026, F646). Requirement "The demo says only what is true".
3. The demo never opens, changes or signs out the gym of this device (24 Oct 2026, R-119). Requirement "The demo stays locked in (today)".
4. "opening the notification panel is considered it read but it probably should not go away until the user has acted on it ... anything that they have done should go away" (16 Nov 2026, R-604). The demo's bell follows the same rule.

## Root cause

- What he saw: the demo did not have the features of the last six weeks.
- Stage that should have caught it: the plan. The demo is a second server, but no step of a plan asks about it.
- Why the tests did not see it: the browser test opens a fixed list of 22 pages and checks that they open. A missing feature is never red.
- Why nobody saw it: the code hides what the demo does not know, and says nothing.
- Gap type: "a second copy of the product that no plan names". Wider than the demo: each pretend server or sample.
- The fix to the stage: one small test in the normal panel tests. It is red when the panel gets a new server call, a new demo lock or a new update note that the demo neither shows nor lists with a reason. It is part 1B, together with its three lists.
- Proof on the old plan: tried as a script on 28 Dec 2026. It found 40 silent calls and 30 locked files, so it would have been red since November.

## Parts (each lands alone)

| Part | What | State of its plan |
|---|---|---|
| 0 | The demo's made-up numbers are all of one kind. WhatsApp opens with the text only | Ready to build |
| 0B | The practice gym that "Start demo" opens in the panel: WhatsApp opens with the text only until the person leaves it, and it is never put online | Ready to build |
| 1A | The bell, "Latest from your members", the desk's own message count, the sales script lines for them | Ready to build |
| 1B | "Due amount reminders", a discount with a reason, "Pay the rest by", "Booked, not started", messages to send, numbers to confirm, the workout offer, challenges that count visits, the new dates after Approve, who a message is for, one measurement a day, no questions from a gym web page, and the check test | Tasks not written yet |
| 2 | Import from Excel, Invite, Branding, Settings, Help and feedback, the UPI QR, Hinglish in the demo bar | Tasks not written yet |
| 3 | AI Assistant (real ideas, and an honest line for typed questions), the trainer's own view, app-only members, workout of the day, busy machines, a guardian for a member under 18, pass visits, closed days, India time | Tasks not written yet |
| 4 | Entry machines, gym report, all branches, member photos, 12 months of training, the private receipt link, Set up your gym | Tasks not written yet |

## Roles and surfaces

Roles: a visitor as owner, a visitor as front desk; in part 0B a new owner in the practice gym. Surfaces: the gym panel's demo page, and in part 0B the practice gym inside the panel with its card in Settings, "Sign-in & data". The member app, HQ, the website, the database and messages do not change.

## What goes away

In the demo only: the button "Turn on alerts" in "Needs you". It asks this device for permission, and the demo has no alerts to send. Real gyms keep it. In the practice gym only: "Finish going online" is not shown while the practice gym is open; it is back after "Erase and start fresh". This is a repair of a button that cannot work, not a removal of a feature.

## Update note and help article

None. No gym, member or staff person sees a change in their own panel; the practice gym has its words on the screen.

## Gate

- Lane: Standard (part 0B: Full, because it touches "Put gym online")
- Chat: a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217
- Source: his test
- Critic review: done on 28 Dec 2026 (goldfish-critic, extra high), 18 points; every point and its repair is in review.md
- Preview: no: only the gym panel changes, nothing in the Android app
- Owner yes: "Hey, so we have not updated our demo gym since so many days. We have made so many changes since then to the admin app. So have an subagent analyze everything and update the demo gym to show all the latest features accurately." (28 Dec 2026, about 09:18 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- No new design: the bell and the cards are the panel's own; the demo only fills them. Pictures before and after come from the cloud run
