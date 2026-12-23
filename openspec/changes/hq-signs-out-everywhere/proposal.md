# HQ: "Sign out of all devices", and "Needs you" reads less (R-1231, F561 and F554)

## Owner summary

**What is missing today.** You stay signed in to HQ for 30 days on each phone and computer. If you lose one, you cannot sign it out from
another one. "Sign out" works only on the device in your hand.

| | Today | After |
|---|---|---|
| You lose a phone with HQ on it | It can open HQ for up to 30 days | On another device: System, "Sign out of all devices". In a minute or two the lost phone is out |
| The lost phone is still signed in to your Google account | It can sign in to HQ again | The card says it first: remove the phone from your Google account, with a link to the right Google page |
| Your own devices | Stay signed in | You sign in once more on each of them |

Second part, nothing to see: "Needs you" counts help questions every minute. It looks through all messages, also the finished ones. Now
it looks only at the open ones.

**Cost:** nothing. **Questions for you:** none. It needs your yes for one HQ deploy.

## Mentor view

Right and small: one button on a page that exists. A list of all devices with a button for each would be nicer, but one person uses HQ, so it is
not worth its price. What stays: the 30 days (your words, 25 Oct 2026). My recommendation: build it, and send it with the next HQ deploy.

## Out of scope

- The gym panel's own "Sign out of all other devices" (0178 has its server part).
- A limit in front of the server for a stranger's calls: nobody without a sign-in reaches "Needs you".

## Removed or hidden

Nothing.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: main manager, ANSWERS 23 Dec 2026, 18:07, Websites point 2 ("Add 'Sign out of all devices' on the HQ screen that has the account settings. One button, no new screen."); F554; ORDER.md, Websites
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/hq-signs-out-everywhere/review.md (goldfish-critic, 24 Dec 2026 01:20: 10 finds, all answered in the plan)
No new design: one card with one button on HQ's System page, in the look of the cards beside it; listed for the owner's morning review
Preview: no: no change in the Android app
