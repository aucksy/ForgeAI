# A video button beside each page title of the gym panel (F685)

## Owner summary

**What you asked (31 Dec 2026):** "the video help link will be added to each page so it's easily visible for the user to see, and they can just watch it and understand how to use the functionalities on the given page."

**My view:** Build it. People look for help on the page where they are stuck, not on a help page. It stays small, so a busy page does not get busier.

**What changes**
- Beside the page title stands a round play button. On a computer it also has the words "Help videos".
- A tap opens a short list: the videos about this page, with the Hindi title, one line, and the length.
- A tap on a video opens YouTube in a new tab. The panel stays open behind it.
- A page with no video has no button.
- "Help and feedback" gets one card with all the videos.

| Who | Sees | Why |
| --- | --- | --- |
| Owner | The button on every page that has a video | The owner uses every page |
| Front desk, and a trainer who signs in with a desk sign-in | The same button, only on pages they can open, and only videos of work they may do | A video about a locked job only confuses |
| A visitor in the demo gym | No button | The demo gym may not ask our server for anything |
| Member | Nothing | It is help for the gym |
| HQ | Nothing | It is help for the gym |

| Action | Who must know | What they see | How fast |
| --- | --- | --- | --- |
| We add a new video | Owner and front desk | The button or a new row; no message | At once on a new opening; in a panel that stays open, at the next page after one hour |
| A person watches a video | Nobody | Only YouTube counts it | - |

**Picture:** real pictures of the build come from the branch try/f685-design.

**Your answer (1 Jan 2027, 18:50):** "Look is good". One question is left for later: may it go live?

**NOT in this plan:** the button in the demo gym; a form in HQ to add links; videos that play inside the panel.

## Mentor view

- **Right problem?** Yes. New gyms ask how to do one job on one page. The video is about that job.
- **Simpler way?** One link to a YouTube list for everything. It is cheaper, but the person must search in 36 videos. The button is better.
- **What we do not build:** a player inside the panel (slower, needs a change of the security rules, and YouTube shows its own cookies); a form in HQ (see design D6).
- **Cost:** about one day of build and test, no money. Risk: one shared title bar is on about 45 pages, so a fault there shows everywhere. The tests cover that.

## Agreed behaviour (lock)

| His words or a decision | Where | Requirement |
| --- | --- | --- |
| "the video help link will be added to each page so it's easily visible" | Aakash, 31 Dec 2026, Marketing chat | The button stands beside the title |
| "I have allowed the files, and yes, keep them unlisted for now." | Aakash, 1 Jan 2027, about 12:45 | Unlisted stays unlisted |
| For the member app he picked the small round button with a play sign, not a big bar (question 96 = B) | Aakash, 31 Dec 2026 | The same family of look |
| A button opens a short list of videos for that page; no link = no button | MAIN, 1 Jan 2027 | List; no empty button |

## Roles and surfaces

Owner and front desk, gym panel only. The server of the panel gets one new address. Member app, watch, HQ, database: no change.

## Out of scope

Demo gym, HQ form, a player inside the panel, other languages than Hindi, the making of the videos (Marketing).

Nothing that people see today goes away.

## Gate

Lane: Standard
Chat: e2744821-a99c-4af6-b39c-9b21261fe330
Source: new work
Owner yes: "Look is good" (Aakash, MAIN chat, 1 Jan 2027, 18:50 IST, after both picture sheets, phone and computer). It covers the look and the build. Live: WAITS for his own yes.
Critic review: goldfish-critic, 1 Jan 2027, 3 A, 8 B, 1 C, all answered in review.md
Preview: no: the gym panel only, no change in the Android app
