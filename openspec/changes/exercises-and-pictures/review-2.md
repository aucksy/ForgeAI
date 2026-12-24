# Review 2 by a fresh goldfish-critic, 24 Dec 2026, 13:01 IST (read in the code, nothing run)
Code paths under apps/mobile/. No find risks a member's workouts, routines or sets.

| No | Grade | Find | Proof | Repair | Answer |
|---|---|---|---|---|---|
| 1 | P1 | On a phone that updates, "t bar row machine" still opens Chest-Supported T-Bar Row first, and "neutral grip pulldown" opens Close-Grip Lat Pulldown first: search words are stored on the phone's row at insert, the update never rewrites them, so removed words stay. Certain on every updated phone. | src/tracker/catalog/catalogSync.ts:168, 229-242; src/tracker/services/exerciseSearch.ts:537-548, 799-807 | In `applyCatalogSync` remove exactly these two retired words from the stored words of those two rows, only where `muscles IS NULL`. Do not overwrite the list (a merge keeps the old name there, src/tracker/db/exerciseManage.ts:218-221). `phoneAtV2` puts the two old words back; a test searches the rows read from the database after the update. | Right. Design D4 `RETIRED_WORDS`, task 3.2, test in 1.2, spec "an updated phone finds the right machine first". |
| 2 | P2 | The chat coach can log "lat pull 40 kg x 12" onto Behind-the-Neck Lat Pulldown (first A to Z row that contains the words). | src/db/repos/exerciseRepo.ts:81-84; src/ai/tools.ts:172, 794, 1114 | A small wrapper in src/ai/tools.ts: result in `NEVER_SUGGESTED` and no "neck" or "behind" in the words = Lat Pulldown. Test "lat pull". docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md in the same commit. | Right (today "lat pull" even gives Cable Pullover). Design D3 `findForChat`, tasks 1.6 and 2.9, spec scenario. |
| 3 | P2 | A Hevy import made before the update ("Pendulum Squat (Machine)") does not join the new exercise; the member sees two. | src/tracker/catalog/exerciseCatalog.ts:49; catalogSync.ts:111 | Proven titles from the owner's Hevy export as `linkNames`; else Known limits with the way out (merge the two). Then the import test of task 1.3 uses another title. | Right. No real title of the 20 is in the fixtures or docs: Known limits with "Merge into…", test in 1.2, spec scenario. |
| 4 | P2 | High-to-Low Cable Fly is the exercise that Cable Fly already is (steps, alias "high cable fly", muscles, picture). | new-rows.json rank 12; src/tracker/catalog/catalogData.ts:65 | Replace rank 12 by the next missing exercise and give its words to Cable Fly (the owner saw the 20: needs his yes), or change Cable Fly to chest height with another picture. | Right. Place 12 = Smith Machine Front Squat (RepDB pair, seen); its old words go to Cable Fly (D4). Owner summary says so. |
| 5 | P3 | The swap repair D2b can put the same exercise in a routine twice (own "Pendulum Squat" and the library one). | src/app/routines/[id].tsx:393-396; src/tracker/components/ExerciseLogCard.tsx:521; src/tracker/db/routineRepo.ts:341 | In both places also leave out the key of a library entry whose `normName` equals the name of an exercise already there. One test each. | Right. Design D2b `keysInUse`, task 2.11, two tests in 1.3, spec scenario. |
| 6 | P3 | Smith Machine Bulgarian Split Squat says glutes and hamstrings; its three closest rows say glutes and adductors. | catalogData.ts:25, 59, 352 | Glutes and adductors. | Right. Glutes and adductors in `new-rows.json`. |
| 7 | P3 | An imported "Pendulum Squat" plus a raw-name row on the same phone: the imported one stays unlinked, the library one becomes "Pendulum Squat 2". | catalogSync.ts:101, 112 | Known limits, and the scenario says "when no raw row holds the key". | Right. Known limits, spec condition added, test in 1.2. |
| 8 | P3 | docs/exercise-library/LICENSES.md does not name RepDB, the source of most pictures. | scripts/build-exercise-pictures.py:12-13 | Task 2.5: a short RepDB section (source, commit d5e0934, terms, credit, "files never in git"). | Right. Task 2.5: RepDB section and our own pictures. |

Checked and true: version 2, one transaction, repeats at the next start; an own exercise is never linked; the raw-row repair doubles the total of per-side exercises as the plan says; swap lists and `bestFor` are the only two places that suggest from the whole library; D5 has 29 rows; no fixed count of 402 in app code or phone flows.
Not checked: watch code, gym panel, website line, update_proof.py, qa shard numbers, the pictures, the RepDB credit on the About screen.

# Promises and words check, fresh reader, 24 Dec 2026, 13:03 IST (read, nothing run; the live store pages not seen)

| No | Grade | Clash | Proof | Repair | Answer |
|---|---|---|---|---|---|
| P1 | P2 | Store text "more than 400 exercises with steps and drawings" is false now (354 of 402 have one) and after (383 of 422). | branding/mettleup/store/listing-draft.txt:5; docs/ios/APP-STORE-LISTING.md:38; planning-notes.md:83 | A task: "more than 400 exercises with steps, most of them with pictures" in both files. | Right. Task 5.1, both files. |
| P2 | P2 | The website can say 422 before members have 422 (task 5.1 lands with 8.1; any panel deploy publishes it); "release is live" is not defined. | proposal.md:69; apps/dashboard/public/member-site/index.html:391; docs/release/store-truth.json:4-7 | 5.1 in its own commit at 9.2; "live" = public on Play and out on iPhone. | Right. The website number is its own commit in 9.2; "live" = public on Play and out on iPhone (D7). |
| P3 | P2 money | A member's own "Pendulum Squat" counts toward the 7 free own exercises, although the library has it. | apps/mobile/src/plan/planWords.ts:248; apps/mobile/src/plan/exerciseLimit.ts:35; proposal.md:48 | Own exercises with a library name do not count; test. Known limits: old apps count new names in a friend's routine file. | Right. Design D2c, tasks 1.6 and 2.10, spec scenario, Known limits. |
| P4 | P2 | Lat Pulldown says "not your neck"; Behind-the-Neck stands second for "lat pulldown" with its warning at the end. | docs/exercise-library/part_B.json:496; design D4 | Warning first (text 1). | Right. Warning first. Text 1 changed: the End picture has the bar at the neck, so "stop before it touches your neck". |
| P5 | P2 | The 4 new Smith exercises never say "hook the bar back"; 3 never say to unhook it. | part_D.json:326; new-rows.json:233, 272, 311, 541 | Text 2. | Right. Text 2 on five Smith rows (Front Squat too); test in 1.3, spec scenario. |
| P6 | P3 | Busy machines: 13 more of the 20 belong to listed machines, not only the 4 Smith ones. | deploy/panel/helpArticles.js:512; proposal.md:137; task 5.5 | List all 17 in the tracker row. | Right. Still 17 (5 Smith, 12 others), listed in task 5.5. |
| P7 | P3 | Credits and licence notes are wrong already: "start and end pictures", "Resized"; pictures are recoloured too, 13 are single; LICENSES.md:22-23 describes an old text. | apps/mobile/src/lib/credits.ts:39-45; docs/exercise-library/LICENSES.md:21-23 | "Exercise pictures", "Resized and recoloured for the app."; RepDB and our own pictures in the licence file. | Right. Task 2.5: credits and licence file; test in 1.3, spec scenario. |

Texts:
1. Behind-the-Neck Lat Pulldown (see if the End picture stops at ear level): "Choose a light weight. If your shoulders or neck are stiff or sore, do Lat Pulldown instead." / "Sit with your thighs under the pads and hold the bar with a wide grip." / "Bend your head a little forward. Pull the bar down behind your head and stop at ear level." / "Let the bar up slowly. Stop if anything hurts."
2. Four Smith exercises: start of the first three "Turn the bar to unhook it."; end of all four "Hook the bar back when you finish."; Bulgarian Split Squat first: "Put the bench behind you before you unhook the bar."
3. T-Bar Row, V-Squat, Pendulum Squat: "platform", not "foot plate" (also spec.md:63 and task 6.1 step 5).
4. T-Bar Row, end (suspected, depends on the machine): "Put the bar back on its rest before you step off."
5. Three plate-loaded presses: "Load equal plates on each side".
6. Single-Leg Seated Leg Curl: "Sit with your back on the pad and lock the thigh pad. Put one lower leg on top of the roller."
7. What's new: "The app has 20 new exercises, like the Plate-Loaded T-Bar Row. 21 more exercises now have new pictures. To see them, open Profile and tap Exercises."
8. Help: "Search by name, like "smith" or "plate loaded". You can also filter by equipment and muscle."
No clash: personal data, terms, MettleUp Plus (new exercises and pictures are free), help counts.

Texts, answer: 1 used with the change named at P4; 2, 3, 5, 6, 7 and 8 used; 4 used as "Set the bar down before you step off.", which is true with or
without a rest on the machine. In text 2 "Turn the bar to unhook it." stands after the bar is on the back, not before.

# Changes of 24 Dec, 16:00

By a helper, papers only, after two new facts from the main manager. No critic has read them yet.
- The owner's machine: "the T-bar machine that he uses is the chest-supported one (24 Dec 2026, about 15:30, through the main manager)". Plate-Loaded T-Bar Row stays one of the 20, but not as his machine.
- Search: "plate loaded", "chest supported" and "t bar machine" go to Chest-Supported T-Bar Row, and it keeps "t bar row machine". The standing row keeps only "plate loaded t bar row" and "standing t bar row machine": with "plate loaded" it would win, because its name starts with these words. D4 table proven with the app's own search file.
- Find 1 above changes: "t bar row machine" is no longer a retired word. "neutral grip pulldown" is the only one left.
- Updated phones: `applyCatalogSync` writes no words on rows that are there already. The search finds new words anyway (it reads the app's list too); the chat coach does not. New list `ADDED_WORDS` beside `RETIRED_WORDS` (D4, tasks 1.2 and 3.2, two spec scenarios).
- Pictures: the chest-supported row gets its own. With both T-bar pictures: 422 exercises, 31 new pictures, 359 with, 63 without (25 old grey line drawing, 38 steps only). Part 2 draws 23.
- D9 is new: chest-supported picture late = the row ships without it, with the new words; standing picture late = that one new exercise waits. "Ready" = three finished files with fixed names plus an "Approved pictures:" line. The builder makes no picture.
- The old way in task 2.8 (make the app pictures from the `.png` files in the folder) is out: `round3-start.png` and `round3-end.png` have the dark card in them already, and task 1.1 did not find them by name.
- Steps: the 29 better texts of the movement cards are in `new-rows.json`, unsafe ones first. `lower_back` is a helping muscle of the standing T-bar row.
- Card against text 2 (Bulgarian Split Squat): the card wins, it is safer: "Finish the reps and hook the bar back. Then change legs."
- Card against P4 (behind the neck): the card wins, it is safer: "stop at ear level". The End picture shows the bar a little lower: known limit (D8). "Neck long" became "Do not push your head forward."
- Card against text 3 (V-Squat): both kept. The row has 4 steps now, with "Stand on the platform".
- Card against text 6 (Single-Leg Seated Leg Curl): the card's order wins (leg on the roller, then lock the thigh pad); "back on the pad" and "on top of the roller" stay. The row has 4 steps now.
- Card texts made clearer for a first visit: "your lowest point" became "the lowest point the bar will reach"; "Set the safety stops low" (reverse lunge) became the same exact line; the close-grip press says to lie down again and has 4 steps; "machine's joint" became "machine's pivot", the word the library uses.
- What's new line, phone flows, the owner's test steps, the tracker text and the "his words" table follow the new fact.
