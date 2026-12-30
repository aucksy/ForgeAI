# Design: setup-step-location

- **D1. The step.** Key `location`, path `/setup/location`, between "Let people ... online" and "Print the check-in poster". `getStartedSteps` gets one more input: `null` (no step), or `{ saved, notNow }`. Done = saved or notNow. Never "Mark done" by hand. NOT the path /settings (path clash, see PHONE_PATH).
- **D2. When it shows.** Only for the owner of a gym that is online (never the demo), when the gym's server answers `owner_checkin_spot` and the gym has one branch. The answers: no spot = open; a spot, on or off = done; more branches or no such call = no step.
- **D3. No jump.** This browser keeps the answer for each gym (`mettleup.spotStep.v1.<gymId>`: open, saved, none). The list and the ring use it at once. The server is asked one time in each opening of the panel, and only while the kept answer is not "saved". A failed read changes nothing. The first opening ever learns it with the first answer: the count changes from 9 to 10 one time.
- **D4. One source.** Every answer about the spot (read, save, on, off; from the card, from the offer page) passes `checkinSpotApi.ts`, which tells its listeners. So the step ticks at the same moment as the card says "Saved", with no second read.
- **D5. "Not now".** It is one more hand tick, `location`, in the choices that the server keeps (0155). 0235 adds the name to the list and puts `locationTick: true` in both answers. The panel shows "Not now" only after such an answer. Without 0235 (or without internet) the button is not there; the step still works. The button stands under the card, so it moves nothing when it comes.
- **D6. After "Not now".** The page says "You chose “Not now”. You can turn it on at any time." and the bar on top offers the next step. The list says the same words under the step. Saving a spot later is stronger: the words go.
- **D7. The page.** Title and reason in the page head; below it the SAME card as Settings (`CheckinSpotCard`, with `page`). With `page` the card leaves out its own title and reason (they stand above it), says "Loading…" while it waits, and says "We could not load this" with "Try again" after any failed read. No server call, or a gym that is not online: back to "Set up your gym".
- **D8. The card, new order** (rule of 28 Dec: buttons first, details folded). No spot: the reason; "When this is on, the newest member app has no check-in button."; "Stand inside your gym ..."; the 2 buttons; then "How it works", closed, with the two long texts of before. A spot is set: its line, the map, its buttons, "How it works". No word of the two long texts is lost.
- **D9. File 0235** gives the three functions of 0155 again, with 3 changed places. No table changes, no row changes. Safe to run twice. Order live: the file and the panel in any order. Undo: run the three functions of 0155 again; a kept tick `location` is then left out at the next read.

## Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| Owner, one branch, no spot | 10 steps; the new one open | Save the spot, or "Not now" |
| Owner with a saved spot (on or off) | The step is ticked | Open it: the same card as in Settings |
| Owner who said "Not now" | The step is ticked, with "You chose “Not now”. ..." | Save the spot later |
| Owner who had finished 9 steps | The ring again, "9/10" | The same |
| Owner with more than one branch | 9 steps, as before | Settings says why |
| Owner of a gym kept in one browser, demo gym | 8 steps, as before | No change |
| Front desk, trainer | Nothing; /setup is the owner's | No change |
| Member | Nothing until the spot is on; then as before | No change |

## Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner saves the spot | Members with the newest app | The app asks for location at the first workout, as before | Within 12 hours |
| The owner taps "Not now" | Nobody | His other phone shows the tick too | When it opens the panel, or comes back to it after a minute |

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| logic/getStarted.ts, ui/GetStartedCard.tsx | The other steps, the ring in the menu | still works: the other steps tick and move as before; still works: the ring in the menu shows the count | apps/dashboard/e2e/getstarted.spec.mjs |
| logic/setupState.ts, the three functions of 0155 | The ticks of an older server | still works: ticks of the other steps are kept with the gym | supabase/tests/0155_setup_ticks.sql, apps/dashboard/e2e/r1000-setup-ticks-uat.spec.mjs |
| ui/CheckinSpotCard.tsx | Settings | still works: the owner sets, moves, turns off and turns on the spot in Settings | apps/dashboard/e2e/checkin-spot.spec.mjs |
| shop/checkinSpotApi.ts | The workout offer | still works: the workout offer names location only when the gym uses it | apps/dashboard/e2e/checkin-spot.spec.mjs |
| CrmApp.tsx | The phone number step | still works: the phone number step saves the number | apps/dashboard/e2e/getstarted.spec.mjs |
| The demo gym | none: the step is never made there | none: the count of the demo stays 8, proven by apps/dashboard/e2e/demo.spec.mjs | apps/dashboard/e2e/demo.spec.mjs |
