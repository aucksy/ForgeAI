# Hindi help videos in the gym panel (change id: help-videos-in-panel, card R-1212, panel part of R-1334)

Read against branch help-videos-panel, commit 20839d5e4 (25 Dec 2026).

## Mentor view

- **Right problem: yes.** New members do not understand how to join, and the front desk cannot explain it well in English. A short Hindi video that the desk can send is the cheapest help. It needs no new app version.
- **Simpler way taken:** one small card on the page "Help and feedback" that exists already. No new page, no video player in the panel, no message that goes by itself.
- **What not to build:** a count of who watched, a sender for all members at once, a Hindi panel.
- **Weak points:** (1) "Help and feedback" stands under More. A busy desk may not look there; the What's new card opens it once. (2) WhatsApp shows its own list of chats, and a new member is often not saved there. If either stops the desk, the next step is the same video in the WhatsApp box on the member's own page, where the number is known. That is not in this change.
- **My recommendation:** build it. It shows nothing until the videos are there, so it can go live early without harm.

## Owner summary

You asked (25 Dec 2026, 12:43): "I need these 2 videos to get ready, and then in the next release I do want placement of these buttons that will take them to YouTube to watch it, because the new members are struggling big time... the receptionist and the owner, they are also not that great with English".

**What changes:** the page "Help and feedback" gets a card "Hindi videos for new members" under the message box. It has two videos: how to join the gym in the app, and how to start the first workout. The big line is in Hindi letters. Under it stands the same in English, or in Hinglish when the panel is in Hinglish. Each video has two buttons:
- "Watch on YouTube" opens the video on YouTube.
- "Send to a member on WhatsApp" opens WhatsApp with a Hindi message and the link. The desk picks the member and taps send. We send nothing.

**You will notice:** until a video is on YouTube and its link is set, its row does not show. With no link at all, there is no card.

**Cost:** Rs 0. No database step, no app release. One panel deploy, on your yes.

**Questions for you:** none.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner, front desk, trainer | The card with the videos that are ready | Open a video; send it by hand on WhatsApp |
| The gym of "Start demo" on the welcome page, and a gym kept only in one browser | The same card | The same |
| The sales demo (/demo) | Nothing new: the page says "This works in your own gym" | As today |
| Nobody signed in | Nothing new (the page needs a sign-in or the demo) | As today |
| Member | A WhatsApp message with the link, when the desk sends it | Watch the video |
| HQ | Nothing new | As today |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The desk sends a video | The member | A WhatsApp message from the gym's own number | At once, when the desk taps send in WhatsApp |
| We put a newer video in place of an old one | Members with an older message | Their message opens the older video, so an old video stays on YouTube | - |
| We set or change a video link | Everybody with the panel | The card shows it the next time the page "Help and feedback" is opened | Within 10 minutes after the deploy (the answer is kept 10 minutes) |

## Root cause

Not a repair of a fault: new work.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| Only a YouTube link with https may reach a member | F148, form videos | The same check (`videoUrlOk`) decides if a row shows |
| WhatsApp messages go from the gym's own number, by hand | 15 Oct 2026 | The button only opens WhatsApp |
| "Your questions", MettleUp access and the message box stay as they are | R-319, R-449, F209 | Not touched; the card stands between the box and "Your questions" |
| Nothing that is not live is shown | release rule | No link = no row; the What's new line waits until the links are set |

## Not in it

- The address that gives the two links, the join page and the help article (Websites, night group).
- The member app (Mobile). The videos (Marketing).
- A second place on "Invite members" (see the weak point).

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| Page "Help and feedback" | The message box, its answer, "Your questions", MettleUp access | still works: asking for help | e2e feedback.spec.mjs, ai-questions-uat.spec.mjs, forgeaccess.spec.mjs, unchanged |
| `videoUrlOk` (read only) | Form videos of trainers | still works: a trainer's video link | test/crm (trainer videos), not changed |
| What's new, waiting list | What's new card and its rules | still works: the waiting news stays hidden | test/crm/whatsNew.test.ts, one id added |
| Hinglish list | Every panel page | still works: each key stands once | the Hinglish guard tests |
| Pretend server of the browser tests | Every browser test | They get "no video" unless a test sets links | whole code run |

## Gate

Lane: Standard
Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
Source: new work
Owner yes: "in the next release I do want placement of these buttons that will take them to YouTube to watch it" (25 Dec 2026 12:43, Marketing chat; a yes to build, not to a live panel)
Live yes: "YES" (Aakash, Websites chat, 25 Dec 2026, 18:10 IST) to the question "May the next gym panel go live?", with the changes listed in it. Taken as pick A: Saturday 26 Dec 2026, after 22:00, only if the last whole run is green.
No new design: one small card in the look of the cards on the same page; he gets real pictures of the build (help-videos-*.png) before the live deploy
Critic review: goldfish-critic, 25 Dec 2026, 4 A, 5 B, 3 C, all answered in review.md
Preview: no: the gym panel only, no change in the Android app
