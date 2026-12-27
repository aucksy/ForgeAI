# Tasks: share-always-names-gym

Read design.md first. Nothing heavy on the laptop. Area: apps/mobile.

## 1. Code, apps/mobile
- [x] 1.1 D1 and D2: `src/tracker/components/ShareSheet.tsx`, `src/tracker/components/BeforeAfterShare.tsx` (comment), `src/tracker/share/gymBrand.ts`, `src/tracker/store/trackerPrefsStore.ts`, `src/backup/backupFormat.ts`. Proof: test/tracker/f146Share.test.ts, new cases, red before: the source of ShareSheet.tsx does not match `/>\s*Your gym\s*</`, does not contain 'Your gym on the picture' and does not contain 'shareGym' (case-sensitive); it takes the name only with a link; `useTrackerPrefs.persist.getOptions().merge!({ shareGym: false, shareSize: 'story' }, now)` has no key `shareGym` and has 'story'; the year picture (`yearShareScene`) gets the gym as the month picture does (this one case is a guard, it is green on the old code too). test/backup/backupFormat.test.ts, new case: a backup with `shareGym: false` and `shareSize: 'story'` is read as `{ shareSize: 'story' }`.

## 2. Phone tests, apps/mobile/qa
- [ ] 2.1 `uat-rel-f146-share-gym.yaml`: the "Hide" and "Show" steps go. After the note "The picture shows your gym. It never shows your name or body weight." is seen: `assertNotVisible` of "^Your gym$" and "^Hide$", picture rel-f146-21-workout-share-gym; the same two lines after the note of the before and after sheet. Head comment of the flow and the comment in `run-device-qa.sh` part_uat_f146 corrected. Proof: the run id, pictures read.
- [ ] 2.2 `phase3-d.yaml` (demo data, no gym yet): the see-through note is asserted whole, with "The picture never shows your name, your gym or your body weight."; then close the sheet, open it again, and see the same note (Size and Background are remembered). Proof: the run id.
- [ ] 2.3 `uat-rel-f146-share-gym.yaml` and `phase3-d.yaml` run first in one try-out round on a lab/ branch, then in the next shared round. iPhone: the same shared code; ios-share-r858-b stays as it is. Proof: run ids.

## 3. Close
- [x] 3.1 The system map: `docs/system-map/features.json` F-phone-807, F-phone-1132 and F-phone-1024 no longer name the choice; `docs/system-map/journeys/F-phone-807.json` J-F-phone-807-06 and `docs/system-map/journeys/F-phone-1132.json` J-F-phone-1132-04 become "chose Hide before, the gym shows now"; the other lines of these two files that name the choice are corrected. What's new: no line. No help article names the choice (searched 24 Dec 2026). Proof: the map test in CI, and `git grep -n "shareGym" docs/system-map/features.json` finds nothing.
- [ ] 3.2 Push for ci.yml, a fresh review of the code, land/, main. Proof: run ids.
- [ ] 3.3 A fresh helper writes verify.md, one row for each scenario with its exact title and PASS. Then archive. No version, no tag. Proof: verify.md.

## Open from build
(none)
