# gym-code-box-room: the gym code box and its "Next" button stay above the keyboard (R-1156, the gym code box only)

## Owner summary

**What happens today:** a new member with a gym code taps "Type a gym code" in the Gym tab. The keyboard opens and covers the
"Next" button on every phone, and also the code box itself on an iPhone and on an Android phone with large display and text settings.
**What changes:** the page moves by itself. The code box and "Next" both stand above the keyboard, on Android and iPhone.

**My view:** build it now. This release tells new members to type the code in the Gym tab, so the box must be easy to see.
It is a small repair of this one card. The wider iPhone repair for all pages (plan iphone-typing-room) follows in the next batch.

**Cost:** none. **Questions for you:** none.

## Mentor view

- Right problem: joining is where new members stop (his words, 25 Dec 2026).
- The keyboard's own "go" key joins too, but a new member looks for a button.
- Not chosen: the wide iPhone part for every page in this release. It touches every page and needs the whole phone set.
- Not chosen: a fixed bar over the keyboard. It is a new look for one box.

## What changes

Member app, Android and iPhone, the same shared code: the card "Join your gym" (JoinGymCard) and the shared page part (Screen).
What does not change: every word, button, colour, order and gap of the card; every page that does not ask for the new room; the welcome pages.
The page of a joined gym gets one small thing: the first tap on "Next" there sends the code (today it only closes the keyboard). Nothing users see goes away.
Out of scope: the line "No internet" that stays on the join page after the internet is back (it needs more than one line; B13).

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | One way in: the join card (R-782) and the code box behind "Type a gym code" | R-782, 2 Dec 2026 | still works: joining with a code |
| L2 | An opened card scrolls into sight, never up, never under the clock | F438, 21 Dec 2026 | still works: the body part card |

## Gate

- Lane: Standard (only the place of a page on the screen changes; no data, no sign-in rule, no join rule). The page part is shared, so the
  landing runs the whole phone set on Android and iPhone (task 2.2).
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: new work
- Critic review: done 25 Dec 2026, go after repairs, 8 finds: 6 taken in, 2 answered (review.md)
- Preview: no: a repair with no new look
- No new design: the page only scrolls; nothing is drawn anew
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
