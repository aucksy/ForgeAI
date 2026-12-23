# The gym QR works on every phone (F480, R-1220)

## Owner summary

**What you told us (23 Dec 2026, gym launch):** "when they scanned it, it went to a web page which I've not seen before, and
it had options to get the app from Google Play or get the Apple app from the App Store." "once they tapped on get it from
Google Play, it opened the Google Play Store on the Chrome browser itself and not the Play Store for some reason." "So they
couldn't install it." "which really broke the QR journey."

**Likely cause (made again on cloud phones; which app the member used is not known):** the page with both stores is our page for
computers. A scanner app that shows the page itself and calls itself a computer gives both faults together: the computer page, and
Google Play as a web page. Chrome with "Desktop site" on gives only the first fault. An old Chrome (69) gives only the second.

**My view:** a clear bug that stops new members at the door. Fix the whole family: every phone gets the phone way.

| Person | Today | After |
|---|---|---|
| Android member, browser in computer mode | The computer page with a QR and two stores | The page with one button, "Join in the app". It opens the Google Play app with the gym kept |
| Android member with an old Chrome | Google Play opens inside the browser, no install | The page with one button; it opens the Google Play app |
| Android member, the scanner app shows the page itself | One button that can end on an error page | The same button. It opens the MettleUp app or the Google Play app. The page stays |
| On that page, Google Play does not open | A small link after 2 seconds | The link, plus what to do by hand, plus the gym code. In a scanner's own view no link, because it ends on an error page there |
| On that page, the member comes back because Google Play refused the old phone | Nothing | "ask your gym's front desk to add you" |
| Gym code steps on that page | Wrong: they name a "Join" button that the app does not have | The real steps: "Gym", "Type a gym code", "Next" |
| Android phone in normal mode, Chrome 100 or newer | Straight to Google Play, no page | The same. This help shows only on phones in computer mode, with an old Chrome, or in a scanner's own view |
| iPhone or iPad in computer mode | "iPhone app coming soon" (wrong now) | The same TestFlight page as every iPhone |
| A real computer | The QR page | The same |

**Old apps and more Google accounts (your question):** the button now opens the Google Play app, which uses the account
that is already on the phone. If Google Play does not open, the page says how to install by hand and shows the gym code.

**Questions for you:** none. No new screen.

## Mentor view

Right problem: the first step of every join. Most phones work (one real phone joined by QR on 22 Dec), but each phone that
fails is a lost member in front of the desk. A better way than guessing more browser names: ask the phone itself (touch,
pointer, chip), because the name that a browser sends can be changed by the member. What not to build: our own scanner, a
short code by SMS, or a direct APK download. Cost: 3 web pages and 1 server file. Risk: a touch computer must keep its QR page.
My recommendation: build it now, alone, and put it live first.

## Agreed-behaviour lock

- Owner, 6 Dec 2026 ("Yes to all"): "the QR and the WhatsApp link skip the web page. They open the app, or Google Play / the
  App Store, straight away. The page stays only as a back-up." A phone in computer mode cannot skip it: Chrome starts another
  app only after a tap. So it gets the back-up page with one button.
- Owner, 5 Dec 2026: the gym code is off this page: "I still don't understand the purpose of the gym code. On this screen at
  least." It shows only behind "Gym not showing in the app?" (his yes, 5 Dec, about 13:30 IST). Kept. New: that same help
  opens by itself only when the button did not work. After a return to the page it stays closed, as he decided.
- Owner, 17 Dec 2026: iPhones go to the TestFlight public link until the App Store. Now also in computer mode.
- One language at a time, English or Hinglish (5 Dec 2026).

## Root cause

Two things went wrong on his phone: (1) our computer page came up; (2) a tap on Google Play opened the store inside the browser.
(1) is explained below. (2) comes from a scanner's own view, or from an old Chrome:
WHAT TODAY'S PAGE DOES (run 51337929530, cloud phones, Android 9, 14, 16): Chrome with "Desktop site" on shows the computer page, but a tap on Google Play opens the Play app. A scanner that shows the page itself and calls itself a computer shows the computer page AND opens Google Play as a web page in the same view: both faults together. Chrome 69 in normal mode opens Google Play as a web page after the scan. Which app the member used is not known.
What he saw: a new Android member got our computer page from the gym QR and could not install from there.
Stage that should have caught it: the plan, user states (stage 2). docs/designs/R-1013.md (12 Dec) listed "Computer | any |
page with QR + stores | unchanged" and no row for a phone that says it is a computer. onboarding-signup-fixes/design.md
(17 Dec) copied the same list of states.
Why it missed: wrong judgement. The plan took the name that a browser sends (User-Agent) as the truth about the device. The
sign was on the page itself: "An iPad asking for the computer site says "Macintosh" but has a touch screen." Nobody asked the
same for Android. Why did nobody ask? Each plan wrote its own list of phones from memory. No shared list existed.
Later stages could not see it: appLink.test.mjs used names typed by hand, none of an Android phone in computer mode;
first-day-fixes/verify.md passed on made-up names and one real phone.
Gap type: PLAN-STATE-MISSING, already in the gap register on 16 and 19 Dec 2026. The fix of 16 Dec ("Plan grid by machine")
was never finished, so this is a repeat.
Fix to the stage: one shared list, deploy/panel/phoneVisitors.mjs: every kind of phone and browser, and for every gym link
the answer that it must get. The existing test appLink.test.mjs crosses the whole list with every link. A missing answer is
red. A phone that gets the computer page is red. The system map rows of the gym links point to the list, so the next plan
starts from it.
Proof that the fixed stage flags it: the new test runs on the old code first and must fail on "Android phone, browser in
computer mode" x "/j/". The run is quoted in tasks.md 1.3.
Second type, same family: STILL-NOT-A-REAL-PHONE. The cloud phone proof (tasks 4.x) uses a real Chrome with "Desktop site"
switched on by the real menu, not a typed name.

## Out of scope

- F483 (the QR journey is lost when the app is opened from the home screen) and F481, F482: Mobile Apps.
- `get-app.html:7` and the member app's invite text still say that the iPhone app comes later. Told to the main manager.
- Instagram, Facebook and the Google app keep today's button. No fault is known there.
- The check-in page's words for iPhone ("Android phones for now"): Mobile Apps has the web words. Told to the main manager.
- Android browsers in normal mode from Chrome 100 on: they already go straight to Google Play. No change.

## Removed or hidden

Nothing that a person can use goes away. An Android phone in computer mode no longer sees the QR code and the "App Store coming
soon" box, which were made for computers.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: his test
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: the page with one button exists since 5 Dec 2026; two help lines are added, one line is corrected, and an existing help block opens by itself after a failed tap
Preview: no: web pages of the panel Worker, no change in the Android app
Critic review: 23 Dec 2026, goldfish-critic, 3 serious, 11 A, 4 B, all answered in review.md and in this plan
