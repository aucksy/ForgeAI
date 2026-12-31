# "What's new" is one closed line in the notifications (change id: folded-news, card R-1393)

Source: tracker row F644, his own words of 28 Dec 2026. Read in the code of 28 Dec 2026 (44571228f).

## Mentor view

- **Right problem: yes.** On a phone the news takes about 170 points under the jobs of the gym, each time that the bell opens, also when nothing is new.
- **Simpler way:** take the news out of the bell. Not good: he asked for it there (R-245), and then nobody sees an update.
- **What not to build:** a memory of "open or closed" for each person. Closed each time is the calm state that he asks for.
- **My recommendation:** the same closed line as "History" in the same panel, with the small dot of our design system.

## Owner summary

1. In the notifications, "What's new" is one closed line. A small dot stands beside it when there is an update that you did not see.
2. Tap the line: the short news opens as before, with "See what's new". The dot goes.
3. When no job waits, the bell shows the same dot until you open that line or the "What's new" page. When jobs wait, the bell shows their number, and the dot is only at the line. News never adds to the number.
4. The same for the owner, the front desk and the trainer, on a phone and on a computer.

**Cost.** Rs 0. No database step. One panel deploy, on your yes. No app release.

**Questions for you:** none.

## Root cause

- **What was missed:** the panel got three groups and a history. Nobody asked which of them must be open.
- **First stage that could have caught it:** the picture review of R-561, question "what is too much?".
- **Type:** TOO-MUCH-ON-SCREEN.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-245 (Aakash, 31 Oct 2026): the news is a part of the notifications, a short summary, then "See what's new" | the bell | The words, the summary and the button stay; they now stand behind one tap (his words, 28 Dec 2026) |
| R-561 (Aakash, 15 Nov 2026): the order Your gym, From MettleUp, What's new | the bell | Kept |
| R-604: History is folded at the top; nothing moves while the panel is open | the bell | Kept |
| R-1007: the bell's number is the gym's number; MettleUp's news is a dot | the bell | Kept, and now also for a gym that works without the server's list: news is only a dot |
| R-1320: the dot for a reply of the team | the bell | Kept |
| R-243: a message from MettleUp counts and shows open | the bell | Kept |

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: his own request
- Owner yes: "For the notifications area, keep the what's new section collapsed by default. And whenever there's something new, let there be just a dot or something that tells them there's something new. If you have something in the design system already, let's use that, because it's getting too busy with what's new expanded by default." (28 Dec 2026, 08:54 IST, the "Needs you" chat)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: done 28 Dec 2026, 6 points, all answered in review.md (5 repaired, 1 kept with a reason and the words corrected)
- No new design: the closed line of "History" and the dot of F198, both in the panel already
- Needs his own yes later: the panel deploy

## Capabilities

### New Capabilities
- `bell-news`: how an update of the panel shows in the notifications.

## Impact

apps/dashboard/src/crm/ui/WhatsNew.tsx; apps/dashboard/src/crm/logic/whatsNew.ts; docs
