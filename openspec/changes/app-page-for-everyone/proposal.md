## Owner summary
**What changes:** on mettleup.fit, "Get the app" opens a page on every phone and computer. The page has a big Google Play button and says that the iPhone app is coming soon. Today the button jumps: an Android phone lands in Google Play, an iPhone lands in Apple's test app.
**What does not change:** a gym's join link, a gym's WhatsApp message, the check-in poster and the QR posters. They keep the straight jump, so a gym's member never meets one page more.
**A picture of the app** (the one that is on mettleup.fit) stands under the buttons, on a computer next to them.
**Hidden for now:** a card "MettleUp Plus, free for life". It shows when you start the offer in HQ, and it goes away by itself when you stop the offer or when fewer than 10 places are left. The iPhone's own card waits until the iPhone has its own 200 places.
**Cost:** nothing. No database step. The panel asks HQ if the offer runs; HQ asks the database at most once in 10 minutes. It needs one HQ deploy and one gym panel deploy.

## Mentor view
Good for the website: a visitor who is not sure yet sees what they get, and an iPhone owner gets an honest answer. It costs an Android visitor one tap more. So only the website, ads and reels use the page; links from a gym keep the jump.

## Why
F651 (R-1408). The owner, 29 Dec 2026, 09:44 IST: "And for the website where they go and click on get the free app, I feel like they should be redirected to a page which, gives them a button to go to Google Play Store, and for iPhone it says coming soon." 09:45 IST: "And on the same page where it says iPhone coming soon, I want to mention separate pool for the first 200 users to claim Metal Up Plus, because iPhone users will feel like it's unfair that only first 200 get the Plus membership and iPhone is not even ready."

## Root cause
One address, /app, serves two kinds of people: a visitor of the website, and a member who got the link from a gym. The first one needs a page, the second one needs the store.

## What Changes
- A new address of the page that exists: `https://app.mettleup.fit/get-app`. It never jumps by itself. `/app` stays as it is.
- The two buttons "Get the app, free" and "Get the app" (the bar at the bottom) of the member website open it. The button "Get it on Google Play" keeps the straight way: its words promise Google Play, and an iPhone never shows it.
- Android: Google Play button first, then "iPhone: coming soon". iPhone: "iPhone app coming soon" first, then what the person can do now, then Google Play. Computer: the two stores first, then the QR code, which opens the same page on the phone.
- A campaign code (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`) goes with the visitor from the website to the page and to Google Play. It is also kept on `/app`; until now it was lost there.
- The card for Android follows HQ: `GET hq.mettleup.fit/plus-life/status` says only `open: true` or `false` (`deploy/hq/plusLifeStatus.js`, hq_plus_life of 0228). open = the offer runs and 10 or more places are left, the same line as the app's promise. No answer = no card. The card for the iPhone has one switch in `deploy/panel/appLink.js` (PLUS_ON_IPHONE, false) until F652 exists. The label "New Year offer" ends by itself on 1 February 2027.
- The app's picture: /member-site/shot-last-time.webp (32 KB), asked for only at /get-app.

| Who sees what | |
|---|---|
| Android visitor of the website | the page, one tap to the Google Play app |
| iPhone visitor of the website | "iPhone app coming soon", and what they can do now. No jump to TestFlight |
| Visitor on a computer | Google Play, "iPhone: coming soon", a QR code |
| Member with a gym's link (/j/..., /app in the gym's WhatsApp message, /c/... poster) | no change |
| iPhone tester with the TestFlight link | no change |

| Other side | |
|---|---|
| The person taps Google Play | nobody waits for anything; Google Play's own report shows the campaign |

## Who uses /app today
| Link | Where | After this change |
|---|---|---|
| 2 buttons "Get the app" | member website, member-site/index.html | the new page |
| "Get it on Google Play" (not on an iPhone) | member website | /app, no change |
| "Get it with TestFlight" (2 notes and 1 line, iPhone only) | member website | taken away in an own commit (question 79); the second note leads to the new page. /app keeps working |
| The gym's WhatsApp message to a member | invite.ts, APP_LINK | /app, no change |
| Google Play button of the check-in page | checkin.html, #download | /app only as a spare address, no change |
| Gym link and QR posters | /j/<CODE>, /c/<CODE> | never used /app |
| Emails of the server | none has /app | - |

## Impact
Pages: get-app.html, the member website. Server: the address in the panel's Worker; one yes-or-no answer in the HQ Worker, no person, no number. Still works: /app on Android, iPhone, computer and in link previews; the gym links; the "Desktop site" phones of F480; the switch English / Hinglish.

## Gate
Lane: Light
Source: new work
Owner yes: "Yes, both" (29 Dec 2026, 10:32 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217, question 79 with pictures PHONES.png and 3-computer.jpg). It covers: the page goes live, and the 3 places about TestFlight on mettleup.fit go away. It covers R-1408 only.
