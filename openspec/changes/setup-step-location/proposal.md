# A new step in "Set up your gym": check-in by location (change id: setup-step-location, card R-1424, row F664)

## Mentor view
- **Right problem: yes.** Check-in by location is only in Settings, under the gym timings. A new owner does not find it, and the first steps never name it.
- **The simple way was taken.** One more step, and its page shows the card that Settings has already. No second copy of the rules.
- **Pushed back on one thing:** a gym may not want this. Without a way to say so, its list would never be finished. So the page has "Skip this step".
- **My recommendation:** build it. It goes live with the next panel step after his yes.

## Owner summary
**Your words (30 Dec 2026, 08:21):** "Before I forget, we have to add the location configuration, or sorry, the location enablement in the admin user as part of the initial setup. So today we have like 9 steps in the set up your gym journey. So add the enable location, telling them the reason that it's for users to basically mark their attendance automatically when they log their workout in the gym."
**After:**
1. "Set up your gym" has 10 steps. The new one stands before "Print the check-in poster": "Let members check in by location". Its reason: "When a member works out at your gym and saves the workout in the MettleUp app, MettleUp marks their attendance. They allow location once."
2. A tap opens its page with 2 buttons: "Use this spot" and "Paste it from Google Maps". The long lines are under "How it works".
3. The step ticks itself when the spot is saved. "Skip this step" ticks it too, for a gym that does not want it.
4. The same card in Settings has the same new order: buttons first, details closed.
**Members need the newest app (0.89.0).** The page says so. Going live before it is public would show an owner "0 visits" and look broken; MAIN decides the day.
**You will notice:** an owner who had finished the list sees the ring again, with one step left. That is meant.
**Not shown:** in the demo gym, and for a gym with more than one branch (check-in by location is not made for them yet).
**Cost.** Rs 0. One small database file, only for "Skip this step". No app release.
**Questions for you.** None. The live step gets its own question.

## Root cause
The card was put where its setting belongs, and nobody asked how a new owner finds it. Stage: plan (first use). Type: NEW-SETTING-NOT-IN-THE-FIRST-STEPS.

## Added on 31 December 2026: the step waits for the app

**Why.** Google still shows app 0.87.0. The panel also holds the shorter Today page and the free offer numbers, which gyms can use now. They must not wait for Google.

**What changes.** The panel asks one more thing at GET /api/switches: `newApp`. It is true when HQ says that the new app is out (R-1408: from the tap "Start the offer" on, and it never goes back), or when LOCATION_APP_OUT is "live". LOCATION_APP_OUT goes back to "off". The news line about check-in by location goes back to the waiting list.

| Who | Before the signal | After the signal |
| --- | --- | --- |
| Owner, one branch, no spot | "Set up your gym" has 9 steps and no word about location. No news line, no help article. | The step is there 10 minutes after the tap at the earliest, 85 minutes at the latest: when the owner opens the list, or at the next opening of the panel. No deploy. |
| Owner with a saved spot (the card in Settings is live since 27 Dec) | The spot works as before. The card in Settings stays. The step stands in the list, ticked. | The same |
| Owner with branches, or a server without the calls | No step | No step |
| Desk, trainer | Nothing | Nothing |
| Member with 0.87.0 | Nothing changes | Nothing changes |
| HQ is slow or down | As "no": the panel opens as before, at most 1.5 seconds later for this one answer | A step that this browser showed stays |

**Impact.** /api/switches is also read for the gym web page, join payments and the AI credits: their values do not change. The help already reads the same signal.

**Known exceptions.** Before the signal, check-in by location still stands in the card in Settings and in the privacy notice (both live already), and at the typed address /setup/location (no link leads there; it holds the same card).

## Gate
- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8, taken over on 30 Dec 2026 (chat swap) by e2744821-a99c-4af6-b39c-9b21261fe330; section 4 of tasks.md (31 Dec 2026) is built by the Websites chat 3fd4e820-11e5-4fcb-9b52-4de593ef6f6c
- Source: his own request
- Owner yes: "Before I forget, we have to add the location configuration, or sorry, the location enablement in the admin user as part of the initial setup. So today we have like 9 steps in the set up your gym journey. So add the enable location, telling them the reason that it's for users to basically mark their attendance automatically when they log their workout in the gym." (30 Dec 2026, 08:21 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel and the server, not the Android app
- Critic review: see review.md
- No new design: the page is made like the phone number step, and it holds the card that Settings has; the new order inside the card follows his rule of 28 Dec (buttons first, details folded)
- Pictures of the real page go to MAIN before the live question
- The step is not SHOWN before app 0.89.0 is public. Since 31 Dec 2026 the panel itself may go live earlier: the step waits for the signal "the new app is out" (section 4 of tasks.md, order of MAIN 31 Dec 2026, 13:00, after his words of that day: "I want to be able to post marketing reels / For extra days by GYM / And free plus for first 200 members / Speed things up and give me eta"). These words are no yes for the live step: that is question 107
- Needs his own yes later: the panel deploy, and file 0235 on the live database

## Capabilities
### New Capabilities
- `setup-step-location`: the first steps of a new gym hold check-in by location, with a way to skip it.

## Impact
supabase/migrations/0235_setup_step_location.sql; apps/dashboard/src/crm/logic/getStarted.ts, setupState.ts, checkinSpot.ts, whatsNew.ts; setup/api.ts; shop/checkinSpotApi.ts; ui/GetStartedCard.tsx, CheckinSpotCard.tsx, useSpotStep.ts (new), ui/screens/LocationStep.tsx (new), CrmApp.tsx; lang/hinglish.ts; deploy/panel/helpArticles.js; docs/system-map.
