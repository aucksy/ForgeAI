# Exercise pictures: decisions and run log

The one central record for the MettleUp exercise pictures (start + end stills of the drawn athlete for
exercises with no RepDB picture). Used by every chat and by the daily scheduled job
(`~/.claude/scheduled-tasks/mettleup-daily-exercise-pictures/SKILL.md`).

**Approved look:** D (drawn, main set): the drawn man of the main RepDB set (orange tank top, charcoal shorts, white shoes, thin dark outlines, flat two-tone shading, outlined grey equipment, floor ellipse on the dark card). Renders use FA_STYLE=drawn (the default); export with `--look D --theme dark`. Look A (grey 3D, red muscles) retired 13 Nov 2026, R-489; none of it is left in the app.

(Owner, 12 Nov 2026: look A approved, and "I will not need to approve them going forward. You can just review them
yourselves, ensure they are accurate, nothing incorrect and just finalize them yourself." So no owner step: every
picture that passes the three-way review goes into the app; any known miss stays out. Samples page:
https://claude.ai/artifact/1ZwD5CZb1LPZCK58DQ6huw)

## Where everything is (never copy the lists into this file: they are rebuilt from disk)
| What | Where |
|---|---|
| Which exercises have no picture, and each one's status | `python tools/exercise-anim/picture_status.py` (`--table` for all, `--next 20` for the next keys). Its top comment says how the list is derived. |
| Research per exercise | `tools/exercise-anim/research/<key>.json` (short form "v1-stills", research/FORMAT.md) |
| Recipe (poses) per exercise | `tools/exercise-anim/specs/<key>.json` (stills: poses `start`/`end`, a hold: `hold`) |
| QA result per exercise | `tools/exercise-anim/qa.json`: `rendered` (date + run id), `qa` pass/fail, `reason`, `tries` |
| Rendered stills (transparent PNG, no look) | GitHub release `exercise-stills` on aucksy/ForgeAI: `<key>__start.png`, `<key>__end.png` (QA-pass only) |
| Render in the cloud | `.github/workflows/exercise-clips.yml`, inputs `keys`, `mode: stills`, `publish: false` |
| Apply a look | `python tools/exercise-anim/export_pictures.py <stills_dir> <out_dir> --look <A/B/C> --theme dark` |
| App folder for our pictures | `apps/mobile/assets/exercise-pictures-own/` (committed; ours, CC0). `export_pictures.py --index` rewrites `apps/mobile/src/tracker/catalog/ownPictures.ts`; `picturesFor()` falls back to it (RepDB wins). Test: `EXPECTED`/`HOLDS` in apps/mobile/test/tracker/exercisePictures.test.ts. UAT: qa-device part `upic` (apps/mobile/qa/uat-rel-pics-own.yaml) |

## Rules the daily job follows
- Order: library order (docs/exercise-library part A..E), only keys the pipeline has equipment for
  (`picture_status.py --next N` does this). No usage data exists yet.
- A key that failed QA twice is not picked again; list it under "Needs review" below.
- When `--next` returns nothing, the queue for today's props is empty: build the next prop family in
  `pipeline/forgeanim/props.py` instead (order: barbell + plates, then cable column, then machines), add
  it to `READY_EQUIPMENT`/`NEEDS` in picture_status.py, and continue.
- Wiring into the app (only after "Approved look:" is filled): export with that look into
  `apps/mobile/assets/exercise-pictures-own/`, extend the app's picture list so these keys show Start/End like
  the RepDB ones (no RepDB credit for ours), add a test that every listed file exists, UAT the exercise page,
  then add "Exercise pictures: +N exercises (keys)" to PROGRESS.md "Waiting for release". Never release.

- One-sided moves: set `"highlight_side": "L"` (or `{"mask": "L"/"R"}`) in the recipe so only the working side is red
  (suitcase carry: forearm on the loaded side, obliques on the other side).
- The rig has only CLOSED FISTS. A move whose correct form needs flat palms on the floor (burpee, hindu push-up,
  push-up family) or cupped palms (waiter curl) cannot pass until the rig gets an open-hand pose. Do not retry them
  before that; build the open hand first. (25 Dec 2026: burpee, plank shoulder tap, handstand push-up and waiter curl passed
  with an open hand made in their own recipe.)
- A free hand must rest on something real (hip, belly, pad, wall, bench). A raised or open floating hand fails.
- Floor holds seen from straight above (side plank, Copenhagen plank) read as lying down: camera from the front-side,
  low, with the forearm under the shoulder.
- The fresh reviewer gets ONLY the look-D pairs (plus side check views) and the research one-liners. Check each claim yourself (it was right on 12 of 15 on
  12 Nov).

## Needs review (failed QA twice)
- hindu_push_up: needs an open-hand pose in the rig (see Rules). 
- chest_supported_reverse_fly, incline_y_raise: the "kneel on a flat bench" set-up reads wrong; needs an incline bench
  prop (chest on the pad, feet on the floor) and both arms keyed the same.
- copenhagen_plank: camera from above, straight support arm; re-pose with forearm under the shoulder, camera low.
- curtsy_lunge: back leg must cross BEHIND the front leg (to the other side), not step back to its own side.
- seated_dumbbell_calf_raise: both feet on the block in both pictures, the hand ON the dumbbell.
- seated_knee_tuck (3 tries): seat 2.8 cm into the floor; lift the root before anything else.
- weighted_russian_twist: second hand floats open; both fists on the handle or plates.
- zottman_curl (5 tries): the palms-up lift does not show with a closed fist. Needs an open-hand drawing or a third picture.
- neutral_grip_dumbbell_press: lying on a FLAT bench the head hangs off the pad and the back arches. Fit the body with
  probe_bench.py (RECIPES.md "Getting a body onto equipment") before the next try. tate_press and
  single_arm_lying_dumbbell_extension passed with rot -90 + spine -1, so copy their root and bones.
- knee_plank (taken out of the app 12 Nov): no muscle shows red; the abs sit under the body from this camera. Same fix
  as the other floor holds: camera from the front-side, low, so the abs show. Then the usual three-way review.
- rkc_plank: 5 cm into the floor. 12 Nov finding: it is the TOES, not the hands (feet fixed at ankle
  height 0.165 with the foot tipped 70 deg). Put the body back and set the ankle to 0.218.

- side_plank (13 Nov, 2 tries): forearm and top hand now right, but the floor-side obliques show only a small faint red
  patch from the front camera. Needs a camera that sees the floor-side waist (low, from the front-below or the feet) or
  a stronger mask there; keep the head in line with the spine.
- reverse_grip_bench_press, behind_the_head_skull_crusher (13 Nov, 2 tries each): on the FLAT bench the hands land
  ~15-20 cm further toward the head than the torso-frame arm maths says (bar at the collarbone instead of the lower chest;
  bar far past the head). Run measure_press.py in the cloud (add it to the stills checks) and set the angles from its
  numbers before the next try.
- decline_machine_chest_press, incline_machine_chest_press, iso_lateral_chest_press (13 Nov, 2 tries each): the
  plate-loaded press levers still pass in front of the face or through the chest/frame. Needs a real converging-lever
  layout: pivots BEHIND and ABOVE the shoulders, levers outside the shoulders, handles at chest height, plus a back pad
  on the decline seat. Check every lever against the head/chest with a clearance number in the log before rendering.
- standing_leg_curl (13 Nov, 2 tries): pose and roller placement read right, but the roller lever is 40 cm at the start
  and 54 cm at the end. Pin the roller on a fixed-length lever (bisect pivot at the knee axis) and use a camera from
  behind-left so the hamstrings show.
- treadmill_run, outdoor_run (13 Nov, 2 tries): the end picture is a two-footed flight with the same arm leading. Make
  the end the opposite stance (other foot down, other arm forward); on the treadmill also shorten the handrail or move
  the runner back so it does not end at his knee.
- walking (13 Nov, 2 tries): the start has both hands together in front of the belly; copy the end picture's arm swing,
  mirrored.
- Cable keys at 2 tries (13 Nov, cable helper; the reason and the next fix for each are in qa.json):
  rope_triceps_pushdown (rope must run down through the fist at lockout), single_arm_cable_curl and cable_shrug and
  cable_hip_abduction (camera makes the cable read as crossing the body or hides it), cable_front_raise and
  cable_reverse_curl and rope_cable_curl (put the column straight in front, not beside the foot; rope ends must hang),
  behind_the_back_cable_curl (elbow must go behind the torso), single_arm_cable_reverse_fly and
  cross_body_cable_extension (start hand in front at the far shoulder, not by the head), single_arm_cable_fly (side
  camera), lying_cable_curl (side camera; the post hid the legs).

## Run log (newest first)

### 25 Dec 2026 (the two T-bar machines, look D; openspec exercises-and-pictures, design D14)
- chest_supported_t_bar_row (run 51657782440) and plate_loaded_t_bar_row (run 51554884869), approved by the owner: 139 own pictures now, 406 of 422
  exercises have a picture, 16 have none (5 line drawing, 11 steps only).

### 25 Dec 2026 (8 more, 22 drawn again, look D; openspec exercises-and-pictures, design D13)
- 30 exercises (runs and tries in qa.json): 137 own pictures now, 404 of 421 exercises have a picture, 17 have none (5 line drawing, 12 steps only).
  8 had no picture: burpee, handstand push-up, plank shoulder tap, toes to bar, waiter curl, dumbbell leg curl, decline dumbbell skull crusher, decline oblique crunch.
- 9 replace a library picture that shows another movement or leaves the weight out (reasons under "dropped" in repdb-match.json). 13 own pictures are drawn
  again, because a hand, a face or the movement was not clear. Two library pairs change places: Barbell Hip Thrust and Seated Knee Tuck.
- Out again: zottman_curl. Five tries do not show the turn of the hands (a closed fist hides the palm). It keeps the old line drawing.
- Learned: set an arm by its elbow angle, not by a guessed hand place; a raised arm looks cut off at the shoulder in every camera and needs a local retouch,
  so a new cloud run needs the retouch again. A bent leg that opens to the side is clear only from behind, on the side of the lifted leg.
- For a coach's look: in Arnold Press the turn of the hand is small.

### 25 Dec 2026 (19 more pictures, look D; openspec exercises-and-pictures, design D11)
- 19 exercises (4 Smith machine, 8 free weights, 7 plate-loaded; runs and tries in qa.json) are in the app: 121 own pictures now, 397 of 421 exercises
  have a picture, 24 have none. 11 of the 19 had failed on 12 or 13 Nov and pass now.
- Three plate-loaded presses (flat, incline, decline) were drawn again the same day, because an arm or a hand was hidden. For a coach's look: the low
  pivot of the flat and the decline press is our pick (the maker's machine has it above). Pendulum Squat was compared with photos of two makers.
- Learned: on squat machines check the ankle, not only the knee (shin lean plus foot plate slope under about 35 degrees); an overhead press needs a low camera.
- The phone tests of "no picture" stand on Swimming and Single-Leg Seated Leg Curl now. A unit test is red when one of them gets a picture.

### 25 Dec 2026 (21 more pictures, look D; openspec exercises-and-pictures, design D10)
- 21 exercises drawn in three batches (runs and tries in qa.json) and put in the app: 102 own pictures now, 378 of 421 exercises
  have a picture, 43 have none. Zottman Curl, Cable Shrug, Cable Hip Adduction and 8 more had failed on 12 or 13 Nov and pass now.
- Learned: try 4 to 8 camera angles in a sketch before the first cloud run; a short low-pulley tower (1.35 m) makes the man larger.
- The phone test of the old drawing credit (qa/phase2-c.yaml) stands on Stomach Vacuum now. A unit test is red when that one gets a picture.

### 13 Nov 2026 (look D, R-490; renders 43473054345 all keys + fix round 43478713570)
- New look D: the drawn man of the main set, made in Blender (toon two-tone material, Freestyle body lines, an
  inverted-hull outline on equipment) plus 2D finishing in export_pictures.py (floor ellipse, dark halo edge). Look
  test: 5 rounds of six side-by-side sheets (3 main-set pictures + ours) to a fresh reviewer; the last round still
  spotted ours on 5 of 6, mostly with low or medium confidence, from equipment detail (ours is simpler and chunkier),
  hair and framing. Halo, ellipse, hair and outline width were fixed after that round; equipment detail is the known
  remaining difference.
- Re-made every key that has a recipe (105) in look D; 6 pose reviewers (fresh, high effort) judged each start/end
  pair against its research file. 81 pass and are in the app (ownPictures.ts, 81 exercises; 5 are holds). 24 fail,
  reasons in qa.json (look D). Removed from the app because they failed in look D: air_bike, barbell_21s,
  cable_hip_adduction, cable_skull_crusher, elliptical, high_knees, incline_bench_preacher_curl, iso_lateral_high_row,
  leg_press_calf_raise, smith_machine_incline_press.
- Pipeline fixes found by the review: body anchors measure the whole body (the drawn look masks the skin under the
  tank top, so chest-pad anchors failed); the camera frames the shoes too (feet were cut off); six cameras turned so
  plates stop covering the face. Overhead barbell extensions and the dead hang tear the tank top at the shoulders
  (skin pokes through when the arms go overhead): fix the tank shell before retrying them.

### 13 Nov 2026 (cable helper; render runs 43446766569, 43448776510, 43453523374, 43457778277)
- New prop family: the CABLE COLUMN (post, pulley box at any height, steel cable from the pulley to the handle; D-handle,
  rope, straight bar and ankle cuff). The log prints each cable's clearance from the skin at both stills, so a cable
  through the body is caught by number. `cable` is in READY_EQUIPMENT; preacher curls and the woodchop are in NEEDS.
- Research + recipes for 33 cable keys. ADDED (12): cable_hip_adduction, low_to_high_cable_fly, overhead_cable_curl,
  reverse_grip_triceps_pushdown, single_arm_high_cable_curl, single_arm_reverse_grip_pushdown (run 43448776510);
  cable_pullover, cable_skull_crusher, flat_bench_cable_fly, incline_cable_triceps_extension,
  lying_rope_triceps_extension, single_arm_cable_hammer_curl (run 43453523374). UAT upic now also opens Overhead Cable
  Curl (rel-pics-03c-cable); that part was NOT run (stopped, see below).
- The fresh reviewer's biggest lesson: a cable that is physically clear still FAILS when the camera lays it over a leg,
  the face or a shin. Put the column straight in front or behind and choose the camera so the cable runs over empty
  floor; a low clearance number is not enough.
- STOPPED 13 Nov ~21:45 IST (owner): our grey athlete does not match the RepDB set; every own picture is to be
  re-rendered in a new matching look from the same recipes. So round 4 (6 keys whose numbers and my close-up look
  right: bent_over_cable_rear_delt_raise, cable_concentration_curl, cable_y_raise, incline_cable_fly,
  seated_cable_rear_delt_fly, single_arm_overhead_cable_extension) was NOT exported and had no fresh reviewer: qa.json
  shows them as rendered. Review them in the new look.
- Not built: kneeling_cable_pulldown, kneeling_cable_triceps_extension, straight_bar_cable_row (queued; the kneeling
  pose has no proven body yet).

### 13 Nov 2026 (machine and cardio helper; render runs 43449175969, retry 43452963165)
- New prop family: plain MACHINE geometry built from the recipe (`"machine"` parts: boxes, cylinders, rods, a weight
  stack; levers whose pivot keeps their length the same at start and end, handles that follow the fists). The log prints
  each lever length at the key frames. Research (19 files, citations checked by PMID) + recipes for 19 machine/cardio keys.
- ADDED (12): incline_machine_fly, smith_machine_incline_press, stationary_bike, air_bike, stair_climber (first try);
  machine_lat_pulldown, iso_lateral_row, iso_lateral_high_row, iso_lateral_low_row, leg_press_calf_raise, elliptical,
  incline_treadmill_walk (retry: rows and pulldown shot from behind-left so the back shows; calf-raise plate under the
  balls of the feet; elliptical levers on the front column; treadmill feet on the belt). 45 exercises in the app now.
- DROPPED (7, at 2 tries -> Needs review): the three plate-loaded chest presses (levers across the face/chest),
  standing_leg_curl (lever changes length), treadmill_run and outdoor_run (end reads as a hop), walking (start arms).
- Cannot be shown honestly (picture_status NEEDS + qa.json): swimming (needs water), hiking (needs a trail). Not built,
  reason in NEEDS: assisted_chin_up, machine_pullover, chest_supported_t_bar_row, smith_machine_deadlift,
  smith_machine_good_morning, reverse_hack_squat, belt_squat, glute_kickback_machine, rotary_torso_machine.

### 13 Nov 2026 (daily job; render runs 43370176409, retry 43374536640)
- `--next` had only side_plank left, so per Rules the next prop family was built: a straight BARBELL
  (`props.barbell`, Olympic or short curl bar) held by both hands. `animate.place_bars` puts the bar through both fist
  centres, so it can never miss a hand (the log prints the hand gap and that each fist is square on the bar: 0.0 deg on
  every key). Barbell keys that need more than a straight bar are listed in picture_status.py NEEDS.
- Research (5 files, peer-reviewed first) + recipes for wide_grip_barbell_curl, barbell_21s, incline_barbell_skull_crusher,
  reverse_grip_bench_press, behind_the_head_skull_crusher; side_plank retried.
- ADDED (3): wide_grip_barbell_curl, barbell_21s, incline_barbell_skull_crusher. Fresh reviewer passed the two curls; it
  called the skull crusher a pullover, but the front view shows the upper arms vertical and the library step says
  "lower the bar behind your head", so it stays. 27 exercises in the app now. Release `exercise-stills` has their PNGs.
- DROPPED (3, all now at 2 tries -> Needs review): side_plank (main muscle red too faint), reverse_grip_bench_press and
  behind_the_head_skull_crusher (flat-bench arm offset, see Needs review).
- UAT flow upic now also opens Wide-Grip Barbell Curl (first barbell picture): green on both profiles (runs 43379493880
  owner, 43379496940 default). Pictures read: Wide-Grip Barbell Curl Start/End (whole athlete and bar, card colour
  behind), Tate Press, Hammer Curl, Wall Sit, no-picture case and RepDB Barbell Curl unchanged. CI 43379475365: mobile
  tests green in all 3 time zones; its only red step is the dashboard test from another session's R-480 site change.
- Next: jm_press, standing/seated_barbell_overhead_extension, barbell_step_up, seated_barbell_calf_raise (`--next`), then
  the cable column prop family.

### 12 Nov 2026 (second review by another helper)
- A separate fresh-eyes review of the first 25 found knee_plank shows no red muscle at all (confirmed by eye on the
  app file). Taken out of the app: 24 exercises in the app now. Everything else in the app matched what this review
  passed or had already been re-rendered with fixes.

### 12 Nov 2026 (daily job, first run after the look was approved; render run 43161740739)
- WIRED INTO THE APP: our pictures now show on the exercise page (ownPictures.ts fallback, test, UAT part upic).
- Re-checked the 25 earlier QA passes with close-ups + a fresh reviewer: 13 were clean and went in; 12 had a real
  miss (resting arm lit red on one-arm moves, free hand floating, wrong grip, camera hid the move) and were held back.
- Pipeline fixes: one-side lighting (`highlight_side`); the root's lean is now baked per pose (it was always the last
  pose's); upright / spine-aligned dumbbells no longer collapse; `prop_offset`; a dumbbell between the feet; the stills
  log WHERE the lowest point is.
- Rendered 25 (the 12 held back, 12 retries, new side_plank). Passed 12: incline_bench_preacher_curl,
  incline_neutral_grip_dumbbell_press, seated_rear_delt_fly, single_arm_dumbbell_curl, single_arm_dumbbell_lateral_raise,
  single_arm_dumbbell_upright_row, single_arm_lying_dumbbell_extension, single_leg_calf_raise, sissy_squat,
  suitcase_carry, two_arm_dumbbell_kickback, weighted_crunch. Failed 13 (reasons in qa.json; see Needs review).
- stomach_vacuum: research only, marked needs-prop (the rig cannot draw the belly in; no fake picture).
- In the app now: 25 exercises (13 + 12). Release `exercise-stills` holds exactly those 25.
- UAT part upic green on both profiles (runs 43167002827 default, 43166999620 owner; first try 43163437571 failed on a search-box script bug, fixed). Pictures read: Tate Press Start/End, Alternating Hammer Curl, Wall Sit one Hold picture, Iso-Lateral Chest Press none, Barbell Curl (RepDB) unchanged. CI green (43159906754).
- Next: only side_plank is left for `--next`; the rest need rig work (open hand) or props. Next prop family per Rules
  (barbell + plates), plus an incline-bench setting for the chest-supported moves.

### 12 Nov 2026 (first 40, main chat helper; runs 43079162675 + retry 43082982264)
- Picked 40 keys the pipeline can build (dumbbell, bench, box, bodyweight) in library order. 4 helpers wrote the
  research files (short form, 2+ opened sources each) and recipes; nothing rendered on the laptop.
- Pipeline: `make_clip.py ... stills` (transparent start/end PNGs + QA side views + floor numbers), a `mode` input on
  exercise-clips.yml, a plain box prop, bench `rot_z`. Fixed the cloud setup: the MakeHuman server sends ~40 KB/s and
  the old cache had expired, so setup_assets.py now reads only the ~18 MB it needs, once per run (new "assets" job).
- QA: 25 of 40 pass (19 first time, 6 on the retry). Stills of all 25 are on the `exercise-stills` release.
  15 fail; reasons per key in qa.json. 12 failed once (the daily job retries them): burpee, chest_supported_reverse_fly,
  copenhagen_plank, dumbbell_leg_curl, hindu_push_up, incline_y_raise, seated_dumbbell_calf_raise, single_leg_calf_raise,
  sissy_squat, waiter_curl, weighted_crunch, weighted_russian_twist. 3 failed twice: see "Needs review".
  Fix notes for the retries: weighted_crunch / weighted_russian_twist have no hands in the recipe (add arm angles
  holding db_L at the chest); dumbbell_leg_curl cannot show a dumbbell between the feet (needs a foot-held prop, or
  mark it needs-prop); chest_supported_reverse_fly / incline_y_raise legs splay sideways (feet under the hips,
  knees off the floor; camera more from the side); burpee end hands must reach the floor.
- Samples: 3 exercises in looks A/B/C (dark + light) published privately for the owner (link above). Nothing added to
  the app (no approved look). Export script ready: export_pictures.py.
- Next: only 2 keys left that the pipeline has equipment for (side_plank, stomach_vacuum) + the 12 retries. Then the
  daily job builds the next prop family (barbell + plates first: 19 exercises), see Rules.
