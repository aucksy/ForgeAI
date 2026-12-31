# Tasks

- [x] 1.1 apps/mobile/test/tracker/importFileReader.test.ts: the repository holds one version of the library, 0.20.2 or newer, in the app, the panel and the lock file (red before 1.2); .xlsx, .xls and UTF-16 text give the same workouts as the .csv.
- [x] 1.2 apps/mobile/package.json, package-lock.json: version 0.20.3 from the maker's own address, with the check sum that the panel's copy already has.
- [ ] 1.3 CI: the import tests (importFileReader, auditC4Import, phase2Screens) and the panel's (sheets, importFixtures) are green. Proof: run id.
- [x] 1.4 `apps/mobile/qa/tools/csv_to_xlsx.py` (new) makes a real spreadsheet of `qa-r952.csv`; part `u952` in `apps/mobile/qa/run-device-qa.sh` puts it on the phone; `apps/mobile/qa/uat-rel-r952-b-target.yaml` chooses `qa-r952.xlsx`. No phone test read a spreadsheet before. Proof: a second reader (openpyxl) finds the same cells as in the .csv.
- [ ] 1.5 Part `u952` green on an Android phone in the round of the third batch: the same Previous and Target numbers as with the .csv (`apps/mobile/qa/uat-rel-r952-b-target.yaml`). The iPhone has the same shared code; its imports of a .csv stay green in the round. Proof: run id and the picture of the target box, written here.

## Open from build

