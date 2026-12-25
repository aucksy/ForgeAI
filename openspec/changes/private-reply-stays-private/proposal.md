# private-reply-stays-private (R-1258)

## Owner summary

When a gym replies to a complaint, or to feedback without a name, the member's phone shows a pop-up: "Your gym replied to your message. Tap to read it." The member taps it and reads the reply in the app.

A question keeps its words in the pop-up, because the quick answer is useful there ("Are you open on Diwali?"). This is also true for a question to a trainer, which can be about a knee or a weight. R-319 was built so that the trainer's answer stands in the pop-up, and my pick is to keep that.

It costs nothing. The gym sees no change. One small database step, with your yes. The step gives the notes that are there already the same sentence. No question for you.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member who sent a complaint | "Your gym replied to your message. Tap to read it." | Tap it, read the reply |
| Member who sent feedback without a name | the same | the same |
| Member who sent a question, or feedback with a name | "Reply to your message: ..." with the words, as today | the same |
| Owner, front desk, trainer | no change | no change |
| Member with an older app | the new words too: the server writes them | the same |
| Member whose phone missed the pop-up | the app's own pop-up within 15 minutes, with the same sentence, as today for each kind | the same |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| The gym replies | the member | the pop-up, and the unread mark in the app | as today | as today, about 1 minute |

## Mentor view

Right problem: yes. Simpler way: one sentence for every reply. I do not pick that: most messages are questions, and the answer in the pop-up saves the member a tap. Not to build: a setting for it. The phone has one of its own.

## Agreed-behaviour lock

- 0069: every reply makes one pop-up, and a tap opens "Message your gym". This stays.
- R-319: a trainer's reply shows its words, on purpose. This stays for questions.

## Root cause

- What happens: the wording rule of the pop-up did not look at the kind of the message.
- Stage that missed it: the plan of 0069 had no row for the words of the pop-up, for each kind of message.
- Type: one wording rule for messages of different kinds. The gym's own alert (0096) was read too: it stays as it is.

## Out of scope

The page "Message your gym", the panel, the phone apps.

Nothing that users see is removed, other than the wording of these two pop-ups.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find (audit list, C-101); tracker card R-1258
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list" (23 Dec 2026, 17:23 IST)
Live yes: "YES" (Aakash, Websites chat, 25 Dec 2026, 18:10 IST) to the question "May the next gym panel go live?", with the changes listed in it. Taken as pick A: Saturday 26 Dec 2026, after 22:00, only if the last whole run is green.
Live: the database step 0203 waits for the owner's own yes
Critic review: openspec/changes/private-reply-stays-private/review.md
No new design: one sentence of a pop-up
Preview: no: no change in the Android app
