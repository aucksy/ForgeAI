# HQ also rings Aakash's phone through the MettleUp app (R-1245)

HQ alerts reach his laptop but not his phone. Google took the alerts for his phone 3 times on 24 Dec 2026 (12:09, 12:39, 13:09), and he saw nothing. Chrome on Android also covered one with a spam warning. We cannot repair Chrome from here. The gym's messages reach the MettleUp app on the same phone with a ring. HQ uses that way too.

What people see (only Aakash, in HQ > Needs you > Alerts):
- A new part "Your phone, through the MettleUp app". He adds his phone one time: he sends any message in the app and picks it in HQ.
- "Send me a test" rings everything at once: the phone app and his browsers.
- The card says only what is known: when an alert last went out to this device. It says "This phone is not reached any more" when the address is dead.
- Alerts have short, clear words: "The gym panel does not answer since 12:38 pm."

It costs nothing: the app's way is live already. No app release. No database change.

## Mentor view
Good idea. An alarm must not depend on Chrome's guess about spam. Three ways then stand next to each other: email, browser, app. Not built: a phone number or a text message (money). Not built: an own app for HQ (weeks of work). Not built: more tests of the Chrome way on him. Weak point: when he deletes the MettleUp app or gets a new phone, the address ends; the card and the email still tell him.

Root cause of the miss: R-1238 called an alert "rang" when the push company took it. Nobody asked the person if the phone showed it. In this change the phone counts only after he says "Yes, my phone showed it".

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: his words of 24 Dec 2026, 12:10, 12:16 and 12:18 IST; the main manager's order of 13:18 and 13:36 IST (ANSWERS.md)
Owner yes: "I have the HQ app installed, so it'll be better to do it there as well so that anywhere I am, I can just see it." (24 Dec 2026, 12:10 IST) and "It should ring and vibrate and show it as a real notification that like pops up." (24 Dec 2026, 12:18 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). The live deploy waits for its own yes.
Critic review: openspec/changes/hq-rings-the-app/review.md
No new design: one more part in the Alerts card of HQ, with the card's own words, notes and buttons; pictures from the cloud go to the main manager before the live step
Preview: no: no change in the Android app
