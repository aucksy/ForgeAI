# Design: setup-step-location

- **D1. The step.** Key `location`, path `/setup/location`, between "Let people ... online" and "Print the check-in poster". `getStartedSteps` gets one more input: `null` (no step), or `{ saved, skipped }`. Done = saved or skipped. Never "Mark done" by hand. NOT the path /settings (path clash, see PHONE_PATH).
- **D2. When it shows.** Only for the owner of a gym that is online (never the demo), when the gym's server answers `owner_checkin_spot` and the gym has one branch. The answers: no spot = open; a spot, on or off = saved; more branches or no such call = none (no step).
- **D3. No jump.** This browser keeps the answer for each gym (`mettleup.spotStep.v1.<gymId>`: open, saved, none). The list and the ring use it at once. The server is asked in each opening of the panel, and again when the tab comes back to the front (at most once a minute) while it is not "saved". A failed read changes nothing. When this browser learns for the first time that the step exists, the menu does not move under the finger: the step shows when the owner opens "Set up your gym" (or the page of the step), else at the next opening.
- **D4. One source.** Every answer about the spot (read, save, on, off, and the refusal BRANCHES) passes `checkinSpotApi.ts`, which tells its listeners the key that asked. A listener takes only a key that it knows, and gives the answer to that key's gym. A read that started before a save of the same key is not told. So the step ticks at the moment when the card says that the spot is saved.
- **D5. "Skip this step".** One more hand tick, `location`, in the choices that the server keeps (0155). 0235 adds the name to the list and puts `locationTick: true` in both answers. The mark is kept outside `SetupState` (a value in setup/api.ts); when it arrives, the page draws again. The page of the step reads the choices again when the mark is not known yet. Without 0235 (or without internet) the button is not there; the step still works. The button stands under the card, so it moves nothing when it comes.
- **D6. After it.** The page says "You skipped this step. You can turn it on here at any time." and has "Back to Set up your gym"; the list says "You skipped this step. You can turn it on at any time." Saving a spot later is stronger: these words go. After a save the page says "✓ This step is done. You can come back here at any time." with the same button. So there is a way on also when it was the last step and the bar on top is gone. The page calls `rememberOpened('location')`, as the online step does.
- **D7. The page.** Title and reason in the page head; below it the SAME card as Settings (`CheckinSpotCard`, with `page`). With `page` the card leaves out its own title and reason (they stand above it), says "Loading…" while it waits, and says "We could not load this" with "Try again" after any failed read. No server call, or a gym that is not online: back to "Set up your gym". In the card, directly under the two buttons, while the step is open: "Not at your gym now? Leave this step open and do it there." (30 Dec: under the card, the round QR button hid this line on a phone.) Under the card: "Skip this step", on the left line of the page.
- **D8. The card, new order** (rule of 28 Dec: buttons first, details folded). No spot: the reason; "When this is on, the newest member app has no check-in button. Members can still scan your QR poster or check in at the desk."; "Members need the newest MettleUp app."; "Stand inside your gym ..."; the 2 buttons; then "How it works", closed, with the two long texts of before. A spot is set: its line, the map, its buttons, "Members need the newest MettleUp app.", "How it works". "Members need the newest MettleUp app." stands once: it left the second long text (30 Dec). No other word of the two long texts is lost.
- **D9. File 0235** gives the three functions of 0155 again, with 3 changed places. No table changes, no row changes. Safe to run twice. Order live: the file and the panel in any order. Undo: run the three functions of 0155 again; a kept tick `location` is then left out at the next read.

## Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| Owner, one branch, no spot | 10 steps; the new one open | Save the spot, or "Skip this step" |
| Owner with a saved spot (on or off) | The step is ticked | Open it: the same card as in Settings |
| Owner who skipped it | The step is ticked, with "You skipped this step. ..." | Save the spot later |
| Owner who had finished 9 steps | The ring again, "9/10" | The same |
| Owner with more than one branch | 9 steps, as before | Settings says why |
| Owner of a gym kept in one browser, demo gym | 8 steps, as before | No change |
| Front desk, trainer | Nothing; /setup is the owner's | No change |
| Member | Nothing until the spot is on; then as before | No change |

## Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner saves the spot | Members with the newest app | The app asks for location at the first workout, as before | Within 12 hours |
| The owner saves the spot on the phone | His computer that is open | The step ticks | When he comes back to the tab, after a minute at most |
| The owner taps "Skip this step" | Nobody | His other phone shows the tick too | When it opens the panel, or comes back to it after a minute |

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| logic/getStarted.ts, ui/GetStartedCard.tsx | The other steps, the ring in the menu | still works: the other steps tick and move as before; still works: the ring in the menu shows the count | apps/dashboard/e2e/getstarted.spec.mjs |
| logic/setupState.ts, the three functions of 0155 | The ticks of an older server | still works: ticks of the other steps are kept with the gym | supabase/tests/0155_setup_ticks.sql, apps/dashboard/e2e/r1000-setup-ticks-uat.spec.mjs |
| ui/CheckinSpotCard.tsx | Settings | still works: the owner sets, moves, turns off and turns on the spot in Settings | apps/dashboard/e2e/checkin-spot.spec.mjs |
| shop/checkinSpotApi.ts | The workout offer | still works: the workout offer names location only when the gym uses it | apps/dashboard/e2e/checkin-spot.spec.mjs |
| CrmApp.tsx | The phone number step | still works: the phone number step saves the number | apps/dashboard/e2e/getstarted.spec.mjs |
| The demo gym | none: the step is never made there | none: the count of the demo stays 8, proven by apps/dashboard/e2e/demo.spec.mjs | apps/dashboard/e2e/demo.spec.mjs |
