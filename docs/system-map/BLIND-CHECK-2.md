# Blind check 2

**Score: 0 found, 8 partly, 20 missed, out of 28 problems = 14% (partly counts as half). The first check scored 29%.**

The owner reported all of these after the audit finished (27 Nov 2026, about 04:15 IST), so the audit never saw them.
The audit did worst on the active workout screen (9 of 11 missed) and on training numbers (3 of 3 missed).
Most misses need someone to look at the screens, run the maths on example workouts, or compare with Hevy. More code reading would not find them.

Scored 28 Nov 2026. Same method and rules as the first check (BLIND-CHECK.md):
- **Found**: a finding names the same fault the member meets.
- **Partly**: a finding covers the same spot and a related fault (or says the exact thing is never tested), but not the fault the member meets.
- **Missed**: nothing close.

The findings file was searched with several words per item (synonyms, screen names, button words). Only matching lines were read.

## Step 1: what was scored

The set has 50 rows: O-01 to O-40, F280 to F288, and the rest timer before a drop set. Some rows hold more than one problem, so they make more than 50 parts. Each part is one of three things:

- **28 problems scored.** These are things already built that are wrong, broken, confusing or missing. Three rows hold more than one problem, and each part is scored on its own: O-36 (a and c), F286 (a and b), F287 (a, b and c).
- **23 new ideas, not scored.** O-03, O-04, O-06, O-13, O-14, O-17, O-19, O-21, O-22, O-23, O-24, O-26, O-27, O-29, O-30, O-32, O-33, O-35, O-37, O-38, F281, F282 and F288. These are wishes for something new, research, or marketing. Notes on some of them:
  - O-21 (member search): the Members page already has a search box, so this is a wish for a search on every screen.
  - O-23 (is the member in the app?): a "Using the app" tag already exists.
  - O-13 is already done.
  - The design wishes inside O-08 (a new look for the green "Previous set volume beaten!" box) and O-39 (a nicer poster) are left as ideas too.
- **Left out:**
  - O-34: not about MettleUp.
  - O-07: already built. Its redesign is O-36.
  - O-36 (b), "the rest timer does not look like a button": the first check already scored this as F223 (Missed).
  - O-40, heart rate stops when the watch screen dims: the first check already scored this as F224 (Partly).
  - O-40, the workout goes to the background: the same problem as O-05.

## Step 2: the table

| Item | What the owner found | Kind | Result | Closest audit finding |
|---|---|---|---|---|
| O-01 | Warm-up weight and reps do not sync reliably between phone and watch | Watch | **Missed** | FN-A8-watch-app-1-02 (S3): "How the watch takes in what the phone sends is never tested". It is a general missing test and does not mention warm-ups. |
| O-02 | The watch's tick (Done) goes dead on a warm-up set typed in by hand | Watch | **Partly** | FN-B-words-watch-app-03 (S3): "The watch's Done button goes grey with no word why". It names the cause (the phone sent no reps for the set). But it treats this as a missing explanation. It does not say a member cannot tick a warm-up. |
| O-05 | The watch workout screen goes to the background by itself | Watch | **Missed** | FN-L7-watch-app-01 (S4): "The dimmed watch keeps its processor awake for every whole rest". This is the same dim screen, but about battery, not about the workout leaving the screen. |
| O-11 | Rep suggestions for isolation moves (for example 15 reps) are often wrong | Training numbers | **Missed** | FN-B-switch-phone-tracker-services-2-a-02 (S3): "A shared routine shows different rep ranges from the ones the member sees". That is a different fault. |
| F285 | A move new to a routine shows blank Previous and blank next-set numbers under "Same routine", though it was done elsewhere | Training numbers | **Missed** | FN-B-run-phone-tracker-data-b-02 (S4): "Last time's numbers ... can quietly go missing". That finding covers a read that fails. Here the setting itself causes the blank. |
| F287 (c) | The finish screen compared Legs 1 with Leg 2, a different routine | Training numbers | **Missed** | FN-B-truth-phone-tracker-components-1-b-01 (S3): "'Lighter than previous' while every exercise under it says 'same'". It is the same card, but a different fault. Nothing checks which workout counts as "previous". |
| O-08 | Too many sets carry an "i" mark. One note at the top should cover a change to the whole exercise | Active workout screen | **Missed** | FN-L9-phone-tracker-components-2-01 (S4): "The small 'i' on a set ... is hard to hit". That is about its size, not how many there are. |
| O-09 | The text behind the "i" is too long and repeats the set list | Active workout screen | **Missed** | Nothing on that text. The nearest is FN-B-truth-phone-tracker-services-1-b-01 (S3), which says the Target words contradict each other after a long break. |
| O-10 | The "i" does not show whether it is open or closed | Active workout screen | **Partly** | FN-L9-phone-tracker-components-2-01 (S4): same control, and the look lens did check it. It found the touch size, not the missing open or closed look. |
| O-12 | Completed set cards repeat the same information lines | Active workout screen | **Missed** | Nothing close. |
| O-36 (a) | Too much empty space on the left of the row under the exercise name | Active workout screen | **Missed** | Nothing on that row's layout. |
| O-36 (c) | The date in that row ("5 Nov · Pull 1") does not say what it is | Active workout screen | **Missed** | Nothing close. |
| F280 | The exercise menu can add warm-up sets but not a drop set | Active workout screen | **Missed** | FN-B-switch-phone-tracker-services-2-a-01 (S4): "'Add warm-up sets' ignores the member's machine and cable step". The audit looked at this same menu and did not see that a drop set was missing. |
| F283 | Dragging an exercise does not scroll a long list, so the top cannot be reached | Active workout screen | **Partly** | FN-A3-notes-claude-1-04 (S3): "Dragging an exercise up in a live workout sometimes drops it at the bottom". Same drag, different fault, and it was taken from the project notes. |
| F284 | The KG and REPS boxes turn thin after the phone turns sideways and back | Active workout screen | **Missed** | No phone finding mentions turning the phone or coming back from a sideways app. |
| F286 (a) | The suggestion box shows its text twice (plain, then grey italics) | Active workout screen | **Missed** | Nothing close. |
| F286 (b) | The suggestion box repeats the next-weight advice the set rows already show | Active workout screen | **Missed** | Nothing close. |
| O-15 | "Check with WhatsApp" should be "Verify", and the result should say "verified" | Sign-in words | **Missed** | FN-L4-phone-screens-1-01 (S4) is about the same screen, but only about the privacy words. |
| O-16 | Nothing explains why a first name is asked when someone signs up without a gym | Sign-in words | **Partly** | FN-B-switch-phone-cloud-backup-ai-02 (S2): "types their first name a little differently loses their saved workouts". It notes that nothing on the name box says why the name matters. FN-L4-phone-screens-1-01 (S4): "Find my gym also sends the member's first name". |
| O-20 | A member can pause, but the gym owner has no rules or limits for pauses | Admin panel | **Partly** | FN-B-time-panel-logic-2-01 (S2): "Approving an app pause can hand free days ...". FN-A5-panel-ui-shell-1-01 (S3): "Front desk can freeze a plan by approving a pause request". Both are gaps in pause guardrails. Neither says the owner cannot set rules. |
| O-25 | The admin panel refreshes every three seconds | Admin panel | **Partly** | FN-L8-panel-logic-2-01 (S2): "Each admin panel on screen asks the server every minute". The audit saw the panel checking the server by itself, as a cost risk. It did not see a visible refresh every 3 seconds. |
| O-18 | One person with active plans in two gyms at once is not handled | Other | **Missed** | FN-L3-panel-auth-data-02 (S3): "A stranger can list your mobile in their own gym". It mentions one number in two gyms, but only as a security fault. |
| O-28 | Shared links carry only the app link, not the gym code | Other | **Missed** | Nothing close. |
| O-31 | An uploaded gym logo's background does not blend into the splash screen | Other | **Missed** | FN-L9-panel-brand-shell-04 (S4) is about the logo colour choice on the Branding screen. That is a different fault. |
| O-39 | The door QR does not take a new person all the way into their gym. After install, a second scan is needed | Other | **Partly** | FN-B-words-server-panel-worker-08 (S4): "... invite link will send iPhones to the App Store and drop the gym". FN-A3-notes-claude-2-03 (S3): the check-in poster page tells iPhone users something different. Both are related gaps. Note: the gap list in this row was written up by Claude after the audit. |
| F287 (a) | The protein tip ("a palm-sized portion") sounds old-fashioned | Other (words) | **Missed** | FN-B-truth-phone-tracker-components-2-b-02 (S4) is about when the tip shows, not how it reads. |
| F287 (b) | The sleep link is on, but sleep never shows on the finish screen | Other (health link) | **Partly** | FN-A8-phone-tracker-components-2-1-08 (S4): "The sleep and protein line on the finish screen is never shown in a test". It names the exact line. It does not say members never see it. |
| Rest before a drop set | A rest timer starts before a drop set, where Hevy skips it | Other (workout behaviour) | **Missed** | Nothing compares the rest timer with Hevy. The app did this on purpose under the owner's 13 Oct rule, and a test locks it in. The project's rule says every deliberate difference from Hevy goes on a list for the owner. No lens made that list. |

## Step 3: the score

**0 found, 8 partly, 20 missed, out of 28 = 14%** (partly counts as half). The first check scored 29%, on 7 items.

The audit did not find a single item outright. All 8 partly results are near misses: the audit was in the right place and saw a different fault, or said the exact thing is never tested.

| Kind | Problems | Found | Partly | Missed | Score |
|---|---|---|---|---|---|
| Training numbers | 3 | 0 | 0 | 3 | 0% |
| Active workout screen (look and controls) | 11 | 0 | 2 | 9 | 9% |
| Watch | 3 | 0 | 1 | 2 | 17% |
| Sign-in words | 2 | 0 | 1 | 1 | 25% |
| Admin panel | 2 | 0 | 2 | 0 | 50% |
| Other | 7 | 0 | 2 | 5 | 14% |
| **All** | **28** | **0** | **8** | **20** | **14%** |

## Method holes: why each group of misses happened

1. **Nobody looked at the active workout screen. 9 misses: O-08, O-09, O-12, O-36 a and c, F280, F284, F286 a and b.**
   The first check found this hole (F223), but its fix waits for Phase C, so this audit still read code file by file. Code reading cannot see that a text shows twice, that there are too many "i" marks, that a row has empty space, or that a date has no label. The audit also hunts for things that are missing or wrong, never for things that are repeated or too much.
   *Hole:* the look lens must start from pictures of the 5 most-used screens during a real workout. It must ask "what is repeated, crowded or unexplained?" as well as "what is wrong?".
2. **No lens ran the training maths on example workouts. 3 misses: O-11, F285, F287 c.**
   This is the same hole as the first check's F225 and F227, and it is still not fixed. In code, each rule looks right on its own. The faults only show with real combinations: an isolation move's rep range, the "Same routine" setting with a move that is new to the routine, and which workout counts as "previous" on the finish screen.
   *Hole:* run the suggestions and comparisons on a small set of example histories, under every setting, and check the answers by hand.
3. **Normal phone and watch life never happened in the audit. Misses: F284, F283, O-05, O-01, O-02, O-25.**
   Things like turning the phone, coming back from another app, a watch screen going dark, typing a warm-up on the watch, dragging near the edge of a long list, or leaving the admin panel open for a minute. No lens covered them. Each is invisible in code and obvious after five minutes of real use.
   *Hole:* each audit needs a list of life events (turn the phone, switch apps, screen off, leave the screen open, long list) and drives the main screens through every one.
4. **Nobody compared the app with Hevy. Misses: the rest before a drop set, F280 (no "Add drop set"); O-06 nearby.**
   The project rule says to check behaviour against the real Hevy app and list every deliberate difference for the owner. No lens did. So a choice made on 13 Oct, now reversed by the owner, sat unquestioned.
   *Hole:* one lens builds a side-by-side table with Hevy for the workout flow and hands the differences to the owner.
5. **The words lens checked whether words are true, not whether they are clear. Misses: O-15, F287 a, O-36 c; O-16 only partly.**
   The audit compared words with code and with the privacy notice. It never asked how a first-time reader feels: "checked" sounds weaker than "verified", a tip sounds old-fashioned, a bare date says nothing, a name is asked for with no reason given.
   *Hole:* the words lens must read each sign-in and finish-screen line as a first-time member and mark anything unclear or dated.
6. **A missing test was reported, but nobody looked for the fault behind it. Partly results: F287 b (sleep), O-02, O-20, O-39.**
   Like F224 in the first check, the audit often stopped at "this is never tested". Nobody went on to check whether members actually see the sleep line or can tick a warm-up on the watch.
   *Hole:* when a feature switched on in the app has no test, one quick real run must follow (for example, does sleep from Health Connect reach the finish screen?) before the finding is closed.

## What this means for the report

The second blind set is larger (28 problems against 7) and scores lower (14% against 29%). The weak spots match the first check, only more clearly: what members see on the workout screen, training numbers, and real-life device behaviour. The audit is still good at promises, privacy, money and missing tests, but members rarely notice those. The method fixes from the first check (screen pictures, example-data runs, a recent-changes drive) would have caught most of these misses. They are still waiting in Phase C. This check adds two more: a side-by-side with Hevy, and a clarity pass on member words.
