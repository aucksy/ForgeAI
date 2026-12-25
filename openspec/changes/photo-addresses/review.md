# Review of the plan (24 Dec 2026)

A fresh critic read the plan `photos-come-back` and the code. This part was D1 of that plan. The critic did not read this folder; it was cut out afterwards. "Checked" is what the builder read in the code.

| # | Find | Checked | Answer |
|---|---|---|---|
| B5 | The undo of a Drive restore puts old addresses back and then clears every exercise photo that it cannot read | True: `backupStore.ts` ran `clearMissingExerciseMedia` right after the snapshot. The restore itself does the same with an old backup | The step runs first in both; a failure clears nothing (D4) |
| C1 | An open workout keeps the old address of an exercise photo | True: the draft holds `mediaUri` | `withPresentMedia` (D5) |
| C3 | Compare file names, not full addresses | Belongs to the clearing of exercise photos at the start, which this change does not have | Stays in `photos-come-back`. Here the address is built again from the file name |

Found while building, not by the critic:

| # | Find | Answer |
|---|---|---|
| N1 | When the address step fails, the bring-back and the profile check of the same start put a small copy in the place of the full photo, which then stays unseen on the phone | They look in the present folder first (D3) |
| N2 | When the step fails, the sweep removes the row of a deleted workout's photo and leaves its file for ever | The sweep waits for the next start (D2) |
| N3 | The undo copy also holds the addresses of the files that the restore brought; after a move they stayed on the phone | They are looked for in the present folder (D4) |

# Review of the code (25 Dec 2026, a fresh reader)

No way to lose a photo, a file or a backup copy was found. The reader read the code and ran nothing.

| # | Find | Answer |
|---|---|---|
| K1 | The proof that the iPhone test can fail also passed when the app never opened | The step now asks for the picture of the Profile page and four old addresses, else it says "NO PROOF" |
| K2 | No test of an Android backup on an iPhone, or the reverse | One case each way in `r1152PhotoAddressesReal.test.ts` |
| K3 | A restore whose address step fails leaves empty exercise pictures until the next restore. No photo is lost | Not in this change: `photos-come-back` clears exercise photos at the start (C3) |
| K4 | Still to prove: the iPhone trial and its red proof, the six neighbour tests, an Android update with photos | Tasks 3.0, 3.2 and 3.3 stay open |
