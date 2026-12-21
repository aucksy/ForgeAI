# Critic review: previous-not-last (goldfish-critic, 20 Dec 2026)

| Id | Find | Answer |
|---|---|---|
| A1 | apps/mobile/qa/phase3-d.yaml:245 waits for "· last trained", so the MuscleSheet change would turn part D red; apps/mobile/qa is on hold | Fixed: MuscleSheet.tsx left out; owed with the flow line after the hold (design.md) |
| A2 | "Previous weigh-in: 171.1 lb · 2 Aug 2025" crushes the "Body weight" label at font 1.3, 360 dp | Fixed: "Previous: ..." (old length + 4 letters) |
| B1 | "Previous best" is false: the value is the previous workout's top set | Fixed: "Previous: 60 kg × 8" |
| B2 | MuscleSheet "trained never" / "trained null" | Gone with A1 (MuscleSheet not changed); noted for the owed change |
| B3 | "You trained it" is wrong for plural muscles | Fixed: "Trained 3 days ago." |
| B4 | Test 2.4 "no Last in a string" would flag kept "Last 7 days" | Fixed: scan for `Last:` and `Last trained` only |
| B5 | "Previous workout: 12 Oct 2025" is cut on the one-line Profile row | Fixed: "Previous: 12 Oct" (R-637 pattern) |
| B6 | "Previously in another workout" is close to R-637's banned "Previous in another workout" | Fixed: "Done before in <routine>" |
| C1 | last_word_check.py is not on this branch | Task 2.5 fetches it from e9a1d8095 |
| C2 | Old "Last" words in comments and test names | Test names in touched tests updated; other comments left (the check skips comments) |
| C3 | features.json F-phone-1110 says 'Last: date'; the picker does not pass the date | Fixed: task 1.1 updates the row; impact map corrected |
| C4 | No iPhone picture | Noted: the same shared code; Android picture only |
