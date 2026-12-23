# The gym panel warns when a device is full (R-947, panel part of D-14)

## Owner summary

**What you asked:** "A full phone or browser warns early, instead of losing data" (tracker R-947, D-14). On 10 Dec 2026
you put it on hold until you approve its screens. This plan is the gym panel only. The phone app is planned in another chat.

**What goes wrong now.** Sunita's desk computer is full. The panel keeps a copy of the gym on that computer, so the desk
can work without internet. When the computer is full, that copy is deleted and nobody is told. The internet goes, she
opens the panel, and it does not open. If it was already open and she takes ₹1,500, the payment may not fit. She is told
it was not saved, but only then.

**What I found today**
- The part that protects the data is built and tested, but switched off because of your hold. It has one gap: with one
  kind of "full" answer from the browser it would not help the payment. This plan closes it.
- No panel screen is built. The board you have from 9 December is a drawing, not the real panel.
- Its warning, "less than 200 MB free", would never show in Chrome. Chrome no longer tells websites how much space is
  really left. So the warning must come from the first copy that does not fit.

**My view:** build it, in two switches.
- **Switch A, protection, no new screen.** The desk's waiting payments always come first, and an old copy is never deleted
  before the new one is saved. I would turn this on as soon as you say yes. It does not need the pictures.
- **Switch B, three new screens.** They wait for your yes on real pictures.

| Who | What they see with switch B |
|---|---|
| Owner and front desk | A line at the top of every page while the device is out of space, and a button with the steps to fix it |
| Owner only | On Today: receipts made without internet that never arrived, by number, with what to do |
| Owner of a gym kept only in one browser | A line that the browser is almost full, with a button to put the gym online |
| Trainer | The same line at the top as the desk |
| Member and HQ | Nothing changes |

**Who is told, and how fast**

| Action | Who must know | What their screen shows | How fast |
|---|---|---|---|
| The device has no room for the copy | The person at that device | "This device is out of space." at the top | 15 seconds |
| They make room and tap "Try again" | The same person | "There is room again." | At once |
| A receipt made without internet never arrives | The owner, on any device | "1 receipt did not arrive" in "Needs you" | 24 hours after a later receipt of that device was made. Sooner would be a false alarm while the desk is still sending. |

**Needs your yes, by name**
1. Switch A: protection on, no new screen.
2. Switch B: the three screens, after you see real pictures from the real panel.

**Questions:** none.

## Mentor view

- Right problem? Yes. It is payment data. But a full desk computer is rare, so the screens must be small and quiet.
- Do most gyms need it? Few will see the line at the top. The receipts list matters more: it finds money taken on a
  device that was lost or cleared, and today nobody would know.
- Simpler way? Yes, and this plan takes it: no measuring of free space. The panel already learns that a copy did not fit.
- What not to build: a space meter in Settings, an automatic clean-up, or a warning on a guess.
- What it costs: about one build day, no monthly cost, no database change.
- Recommendation: switch A first, on its own. Then the pictures.

## Agreed-behaviour lock

| Agreed | Where |
|---|---|
| "R-808/R-947 design boards: ON HOLD, he reviews tomorrow" | his words, 9 Dec 2026, docs/CLAUDE-NOTES.md |
| R-947 must not reach gyms until he approves its designs | his hold of 10 Dec 2026, comment above `R947_FULL_BROWSER` in outbox.ts |
| A payment taken offline is never refused for lack of space; the offline copy gives way | outbox.ts `roomyOutbox`, docs/designs/R-947.md |
| Waiting payments, members and check-ins are never removed by the panel itself | outbox.ts, same comment |
| A missing receipt counts only after 24 hours | deskGaps.ts `GAP_AFTER_MS` |
| The warning stands at the top of every desk page; a gym kept in one browser is warned at 4 of its 5 MB | board G, 9 Dec 2026 |
| Pictures of the real build, never drawn | his rule of 19 Dec 2026 |

Changed against board G, for his yes with the pictures: the trigger (a copy that did not fit, not "200 MB free"), the
words, and the link (it opens the steps, because Settings has nothing about free space).

## Root cause

Found by the audit (family D-14), not by him or a gym.
- What was wrong: a failed save of the offline copy was only written to the browser's log.
- Why the first plan missed: it trusted the browser's own number for free space, and no test ran against a real full browser.
- Type: a warning built on a reading nobody proved. Task 1.5 runs a real browser with its space cut to almost nothing.

## What Changes

- Two switches instead of one: A for protection, B for screens. Both stay off on main until his yes to each.
- The desk knows when its offline copy could not be kept, and shows it (B).
- Steps to make room, with "Try again" (B).
- The owner sees receipts that never arrived, and can mark them done (B).
- A gym kept only in one browser is warned at 4 of 5 MB (B).
- The panel asks the browser to keep its data for good, without a question on screen (A).
- The reading of free space is removed from the code, because Chrome's answer is not true.
- Help article, What's new and Hinglish words.

## Out of scope

- The phone app: its warning line, backup lines and settings backup (boards F and H). Another chat plans them.
- Payments on a device that is lost before it sends them. The list names the missing numbers; it cannot bring them back.

## Removals (his yes needed first)

None. The removed reading was never on any screen.

## Capabilities

### New Capabilities
- `panel-full-browser`: what the gym panel does and shows when a device or browser has no room left.

### Modified Capabilities
None.

## Impact

Panel only: offline copy, waiting list, the line at the top, "Needs you", Today, help article, What's new. No database
change. No member-app file.

## Gate

- Lane: Full (waiting payments and member data)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: my find
- Preview: no: only the gym panel changes; nothing in the Android app changes
- Critic review: not yet
- Design board: not yet: the new screens wait for his yes on real pictures (tasks 4.1 to 4.4 make them)
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Not covered by that yes: turning on switch A, turning on switch B. Each waits for his own yes that names it.
