# The two websites say what is true today (R-1237)

About a dozen sentences on the live websites are old. This change makes them true. Only words change.

What people see:
- gyms.mettleup.fit, tile "Kept in India: Your member data is stored in India." The nightly backup copy can be in other countries. New: "Main copy in India", with the backup copies named.
- The same page, small print of the member app: it says a member's own copy exists only "if they sign in". Each member signs in now.
- The same page, "Every time someone looks, you see it." New: "Every time MettleUp support opens your gym's records, you see it, with the reason."
- The same page, "Free messages to everyone". A message reaches members who joined the gym in the app. New: "Free messages to your app members".
- The same page, founding gym box: "When the AI Assistant comes". It is live since 13 Nov 2026.
- mettleup.fit, two places: "Backup to your own Google Drive". The app does not do that now. New: "Saved in your MettleUp account".

- Not changed: the line for an iPhone visitor ("coming soon"). The order of 24 Dec 2026, 04:13: the public website keeps it until the App Store version is out.
- Small ones: "every member" in the price card, "type your name and start", "You see every look", photos "only" on the phone.

English and Hindi both change. It costs nothing.

## Mentor view
Good idea. The first gyms and members come this week, and a gym owner reads the promise about data before he pays. A promise that is not true costs trust, and India's data law asks for true words. Not changed: the data agreement and the terms, because a new version asks each owner to accept again.

Root cause: the app changed (sign-in, AI Assistant, backup), and no test tied the website's sentences to the product. An older draft of these words (docs/designs/R-631-words.md, W1, W3 to W6, W8 to W10) waited.

## Gate

Lane: Light
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: audit rows FN-B-words-web-pages-01, FN-A3-website-1-05, FN-A3-website-1-06, FN-A3-website-2-01 (card R-631)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/website-says-today/review.md (goldfish-critic, 24 Dec 2026 04:15, plan and pages: 13 finds, all answered)
No new design: the same tiles and lines with other words
Preview: no: no change in the Android app
