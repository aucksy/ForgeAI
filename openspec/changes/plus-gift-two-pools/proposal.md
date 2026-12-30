# Proposal: two pools of 200 places for MettleUp Plus for life (F652, R-1409)

## Owner summary

**What you asked (29 Dec 2026).** "I want to mention separate pool for the first 200 users to claim Metal Up Plus, because iPhone users will feel like it's
unfair that only first 200 get the Plus membership and iPhone is not even ready." And: "there will have to be a logic in place if a user who claimed the
Plus membership as part of first 200 members, but later connected the gym, then the spot for the Plus membership as part of the promotion gets free."

**The answer.** Both are possible with one small addition on our server. No app change is needed.

**My view, in 3 lines.**
1. Two pools are fair, and they cost nothing today: nobody can buy Plus yet.
2. A freed place is a good idea too, but alone it has no end: a gym with 500 members can bring 500 gifts for life, and none of them counts.
3. So I add one upper limit: at most 400 gifts for each phone type, for all time. You said yes to 400. You see the number in HQ and can change it there.

**What changes.**
- **Android and iPhone members:** each phone type has its own 200 places. The phone that sends the 4th workout decides.
- **A member with the gift who has a running gym plan:** the gift sleeps. The member has Plus from the gym, and the place is free for another member.
- **When that member leaves the gym or the plan ends:** the gift wakes up at once. The member keeps Plus for life, also when all places are full. We
  promised it for life.
- **When all places are full:** no new gifts, until members join a gym and places come back.
- **You, in HQ:** the card "Plus for life" shows for each phone type: places in use, places free, paused gifts, and gifts given in all. New button: "Change the gift limit".
- **Your alerts:** at 180 and at 200, for each phone type. Two new alerts: "30 places are free again" and "20 of 400 gifts are left".
- **The words:** we say "200 places", not "the first 200 members", because a place can go to a second person. This changes the page, the terms and the reel now, and one line in the next app version.
- **The page "Get the app":** the iPhone card "iPhone members get their own 200 places" shows when the offer runs.
- **Gym owners, staff, trainers:** no change.

**Who sees what** (full table in design.md).
| Who | Sees |
| --- | --- |
| Android member, Android places free | As planned: the quiet line, then the celebration |
| iPhone member | Nothing in the app yet; the iPhone place is kept |
| Gift member who joins a gym | No change on the phone; the place is free for another member |
| Gift member who leaves the gym | Keeps Plus for life |
| You | One card with both phone types, one switch for both |

**Other side.**
| What happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| 180 or 200 places in use on one phone type | You | Phone alert and email | 10 minutes (180 not at night) |
| 30 places are free again after "all given" | You | Phone alert and email | 10 minutes (not at night) |
| 380 and all 400 gifts of one phone type are given | You | Phone alert and email | 10 minutes (380 not at night) |

**Design:** no new screen. Three lines of text on a card that only you see, and one card on "Get the app" that is built already.

**Time and money.** Rs 0. It can go live while the offer runs. The gifts that exist at that moment count as Android.

**Your answer (29 Dec 2026, 22:44:18 IST): "A".** At most 400 gifts on Android and at most 400 on iPhone, for all time. The biggest number is 800 gifts = Rs 19,99,200 at the list price of Rs 2,499. (B was: no upper limit.)
The live step of the database file needs one more yes from you, later.

**NOT in this plan:** a word about the pools in the app; choosing the number of places (200) in HQ; giving Plus to one person by hand.

## Mentor view

- **Right problem?** Yes for the pools: the iPhone app comes later, so one shared pool would be empty before it opens.
- **Is "the place gets free" right?** Yes: a gym member already has Plus from the gym and costs us nothing extra. But the gift must wake up later, because
  the app and the terms say "free for life". So a freed place is a second promise for one place. That is why the total needs a limit.
- **Simpler way?** (a) Gym members get no gift at all: then a member who leaves the gym loses the promise of the reel. (b) Move the place for good when the member joins a gym,
  and take the gift away: this breaks "for life". (c) Count the sleeping gifts at the moment of the ask: nothing to keep in step, so nothing can go wrong between two
  lists. This plan takes (c).
- **What we do not build:** a list of who sleeps, a message "your gift sleeps", a switch for each pool, a form for the number of places.
- **What it risks:** the server looks at the gym's own list to see a running plan. If that look misses members, places come back too slowly; no member loses the gift. So it uses the same rule as "My membership", and the test holds the two against each other.
- **What it pushes aside:** nothing; it comes after version 0.89.0.
- **Recommendation:** build it with the limit of 400. The offer does not wait for it (MAIN, 29 Dec 2026, 22:41).

## Agreed-behaviour lock

| Agreed | Where |
| --- | --- |
| A separate pool of 200 for iPhone, named on the same page where it says that iPhone is coming soon | His words, 29 Dec 2026, 09:45:31 IST |
| The place of a gift member who later connected the gym gets free | His words, 29 Dec 2026, 09:46:31 IST |
| Two pools, 200 and 200; an app that sends no platform counts as Android | MAIN, 29 Dec 2026, 10:00 IST |
| Free places = places - taken + gifts that sleep now, counted at the ask | the same |
| The gift wakes up when the member leaves the gym, also when the pool is full; no new gifts until the number is under 200 again | the same |
| HQ shows for each pool: in use, sleeping in a gym, free | the same |
| 0228 and version 0.89.0 do not change; this is an additive file after it | the same |
| MettleUp Plus free for life for the first 200 members who finish 4 workouts; it stays after leaving a gym | plus-for-life (R-1405), 28 and 29 Dec 2026 |
| The offer starts off; only his tap in HQ starts it | plus-for-life, D18, D21 |
| iPhone: no word about Plus in the app until its switch is on | R-899, plus-for-life D17 |
| A deleted account does not give its place back | plus-for-life, D4 |
| At most 400 gifts for each phone type, for all time | His word "A", 29 Dec 2026, 22:44:18 IST |
| The limit is a number that can be changed in HQ | MAIN, 29 Dec 2026, 22:41 IST |
| The offer starts when 0.89.0 is on Google Play for everyone and does not wait for this change; HQ and gym panel first, the database file last | the same |

## Why

One pool of 200 for both phone types is empty before the iPhone app opens. And a gym member holds a place that the member does not need now.

## What Changes

- Server: file 0231, additive: the second pool, the phone type of each gift, the count of sleeping gifts, the limit. Three present functions get a new body with the same names and the same answers for the phone.
- HQ: the card, the alerts and the public answer read both pools.
- Website: "Get the app" shows the iPhone card when iPhone places are free.
- Papers: terms 3a, privacy 4A, the list of data flows.

Nothing that users see goes away.

## Capabilities

### New Capabilities
- `plus-gift-two-pools`: two pools, the sleeping gift, the wake-up, the limit, the page, the papers.
- `hq-plus-gift-two-pools`: the HQ card, the alerts, the rights.

### Modified Capabilities
- none (the plans `plus-for-life` and `app-page-for-everyone` are not archived yet, so openspec/specs has no spec for these areas).

## Impact

Roles: member (Android, iPhone), visitor of the website, Aakash in HQ. Owner, staff and trainer: none. Areas: supabase, deploy/hq, apps/hq, deploy/panel, docs/legal and the website copies. Impact map: design.md.

## Order

Part 1: the database file and its tests. Part 2: HQ, the page and the papers (needs R-1408 on main). Live: his yes → HQ → gym panel (page and papers) → database file, in one go.
The offer may be on.

## Gate
Lane: Full
Chat: 3fd4e820-11e5-4fcb-9b52-4de593ef6f6c
Source: new work
Critic review: BUILD AFTER REPAIRS, 15 finds, all repaired or named (29 Dec 2026, review.md)
Owner yes: "A" (29 Dec 2026, 22:44:18 IST, chat "Needs you", d9120985-f3e5-4682-b7d8-0f0617e270ad, question 87: at most 400 + 400 gifts for all time). No yes yet for the live step of 0231.
Preview: no: the member app does not change
No new design: three text lines and one small form on the present HQ card (only Aakash sees it); the page's iPhone card is built and pictured in R-1408
