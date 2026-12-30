# True words in the phone app, and the price of each plan when you renew

## Owner summary
**What you asked (23 Dec 2026, 17:23, and "clear the audit issues"):** repair the faults of the audit list. This is card R-1301: small ones in the phone app that need no new decision from you.

| Moment | Before | After |
|---|---|---|
| A member taps "Renew my plan" and the gym takes money only at the desk | The list shows "Gold, 3 months". No price | "Gold, 3 months · ₹4,500": the gym's own plan price, and "The desk sets it up and tells you the total." |
| Someone with no plan yet taps "Become a member" at such a gym | No price | The price, and the line "The desk may add a joining fee." |
| "Download my data", and the member closes the phone's save window without saving | "Saved mettleup-backup..." | "Your file is ready: ... If you did not choose where to keep it, tap "Save the backup file" again." |
| A backup is damaged and cannot be restored | "Make a new backup with Back up now" (there is no such button) or "Save a new backup" (a new phone has nothing to save) | "Nothing was changed. For help, write to contact@mettleup.fit." |
| Setup asks "Kilograms or pounds?" | "You can change it in Profile" | "You can change it in Settings" |
| Workout sounds | "A bell when rest is over": it is a chime, unless you pick the bell | "A sound when rest is over" |
| The phone's own page for workout reminders | "the time you chose in Profile" | "the time you chose in Settings → Reminders" |
| "Saved as a routine" when the plan you follow is itself called "My routines" | "It is in My routines": it is in "Other routines" | the real folder |
| A help message fails because our server has a problem, the page "We couldn't find this gym", a screen that crashes | no other way to reach us | one more line: write to contact@mettleup.fit |

**My view:** build them. A member who renews must see what they agree to. The rest is a word that sends people to a button or a place that is not there.

**Who it reaches:** the price: each member of a gym that takes money at the desk, which is each gym today. The others are small.

**Cost:** 5 tasks, code runs in the cloud, and a part of one phone run later. No database, nothing removed.

**Not here:** a button to "Manage or cancel" MettleUp Plus (nobody can buy Plus now), and a help line on the "Couldn't save" notice (it repairs itself).

## Mentor view
- **Right problem?** Yes for the price: to ask the desk for a plan without its price is to sign without reading.
- **Is it safe to show the price?** The phone gets this price from the gym already, and shows it at a gym that takes money online. At a gym with online joining, the join page shows it to strangers too. A price the gym left empty shows nothing.
- **Could it promise too much?** The desk can give a discount or add a joining fee. A first plan can get a joining fee, so that list says it. After a day pass or a personal training pack the desk can add one too, so for all others the list says "tells you the total".
- **A member with a lower price of their own** sees the list price first. The desk still sells at its own price. The owner reads in the help and in the news that members see this price.
- **Risk:** low. Words, and one condition that goes away.

## Root cause
Found by our own audit (Nov 2026), not by a member.

| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| No price in the desk list | P3 | R-950 added the price only for the new online way and kept the old list "exactly as before" | User states: the member who pays at the desk was "no change", not a state to look at | STATE-NOT-LISTED |
| "Saved" when nothing was saved | P3 | The phone's save window gives no answer when it closes; the words took that for a yes | Test cases: the flow closes the window and then expects "Saved" | WORDS-BEHIND-THE-CODE |
| Words that name a button, page or folder that is not there | P3 | The button or page moved, the words in another file did not | Test cases: no test compares the two | WORDS-BEHIND-THE-CODE |
| No way to reach us after a failure | P3 | Each error line was written alone | User states: "it failed two times" was not a state | DEAD-END |

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | The online renew list: prices, "How you pay", "No joining fee." | Owner, R-950, 9 Dec 2026 | not touched |
| L2 | "Become a member" opens the plan list, titled "Choose a plan" | Owner, R-1014 and R-917 | not touched |
| L3 | "We could not confirm this was sent. Try again." | Owner, R-946 | not touched |
| L4 | A new routine never goes into the followed plan by itself | RP-08 | not touched: only the words name the folder |
| L5 | No large-text tests | Owner's rule | none here |

## Who and what
- **Roles:** member. **Surfaces:** the Android and iPhone app.
- **iPhone:** the same shared code. Workout reminders and Drive exist only on Android.
- **Removed or hidden:** nothing.

## Gate
- Lane: Full (a price that a member reads)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb, 9590f02e-b3e7-4cf6-b396-f38b60197bd3 (new Watch chat since 30 Dec 2026)
- Source: new work (the audit list, small words of the phone app)
- Critic review: done 30 Dec 2026 03:40 (goldfish-critic, fresh reader): 13 finds, 1 blocker and 4 major; each has its answer in review.md
- Preview: no: each change is a line of words or a price on a row that exists
- No new design: words, and the price that the same row shows at other gyms; before and after are in the owner summary
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
