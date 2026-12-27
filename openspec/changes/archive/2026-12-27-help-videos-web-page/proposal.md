# help-videos-web-page (R-1269, server and website part of R-1334)

## Owner summary

New members do not understand how to join. Two short Hindi videos on YouTube will explain it: A = how to join your gym in the app, B = the first workout and how to make a routine. This part makes three things. (1) One address that gives the two links to the member app and to the gym panel. (2) One quiet row on the web page of the gym link that opens video A. (3) A help article with both videos. Nobody sees anything until a link is set. A new link needs one small panel deploy and no new app. It costs nothing. No question for you.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Anyone, no link set | nothing new | nothing new |
| A person on the web page of the gym link, on an Android phone | under "Join in the app" one row: play sign, "जिम कैसे जॉइन करें? वीडियो देखें", small line "Hindi video on YouTube" | tap: YouTube opens |
| The same page on a computer | the same row under the store buttons | click: YouTube opens in a new tab |
| The same page, the gym server does not answer | the row stands under "Try again" | the same |
| The same page, a wrong link | no row, because there is no gym to join | nothing new |
| The same page, an iPhone while the iPhone app is not out | no row, because the video shows an app that this person cannot get | nothing new |
| A member or the desk that asks the help "is there a video in Hindi?" | the article with the link or links that are set | copy the link (the answer is plain text today; the rows on the Help pages of Mobile and Admin are the ones to tap) |
| Member app and gym panel | the two links from the address; their own rows are in the parts of Mobile and Admin | - |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| We set or change a link | member app, gym panel, join page, help | the row with the new link | they ask the address | the next time the app or the page asks, up to 10 minutes after the deploy; an answer "" takes the row away |
| A person opens a video | nobody | nothing; we keep nothing about it | - | - |

## Mentor view

Right problem: yes. The place that helps most is the app, not this web page: with today's settings an Android phone goes from the QR code straight to Google Play and does not see this page. The page is seen by phones with a scanner that shows pages itself, phones in computer mode, an old Chrome, the browser inside Instagram or Facebook, and computers. The row costs little there, so it is built, but the rows in the app must not wait for it.

## Agreed-behaviour lock

- "Join in the app" stays the first and biggest button. The row never stands above it.
- The page opens the app or Google Play as before; no gym code is shown until it is asked for.
- One language at a time (R-911). The row's big line is the one exception: it is always in Hindi letters, because it is for the person who does not read the page's language.
- Nothing about the caller is kept.

## Root cause

- Stage that missed it: the join journey was planned in English and Hinglish text only; nobody asked if new members can read it.
- Type: the words are right, the reader cannot use them.

## Impact map

| Neighbour | Still works |
|---|---|
| Join page: the button, "did not open" help, gym code, "Become a member" | the same; the row stands after the help lines |
| Check-in page, friend page, "Become a member" page, app page | no change, no row |
| `/api/links`, `/api/switches` | no change |
| AI help and help pages | no new article while both links are empty |
| join.mettleup.fit | refuses `/api/videos`, as every other address that is not its own |
| Older app versions | they do not ask the address |
| HQ's helper for replies | no change: it reads the articles with nothing switched on |
| Help without AI, a question in Hindi letters | finds this article; before, no question in Hindi letters found anything |

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: F618, his words of 25 Dec 2026 in the Marketing chat
Owner yes: "We want to create a tutorial video. With voiceover to show the member onboarding journey [...] in the next release I do want placement of these buttons that will take them to YouTube to watch it, because the new members are struggling big time." (25 Dec 2026, 12:43 IST). It is a yes to build; the panel goes live only with his own yes.
Live yes: "YES" (Aakash, Websites chat, 25 Dec 2026, 18:10 IST) to the question "May the next gym panel go live?", with the changes listed in it. Taken as pick A: Saturday 26 Dec 2026, after 22:00, only if the last whole run is green.
Critic review: openspec/changes/help-videos-web-page/review.md
Design: one row made of parts that the page has already (the surface, line and round corner of its cards); pictures of the real build r1334-*
Preview: no: no change in the Android app in this part
