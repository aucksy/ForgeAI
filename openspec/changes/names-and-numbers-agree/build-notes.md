# Build notes (R-1147, 24 Dec 2026)

- One weight rule: `wNum` in `src/lib/units.ts`. `showW`, `showWU`, `fmtWeight`, `kgText`, `kgNum`, `kgToTyped`, `setW` and
  `targetKgText` all call it. An absent `dp` means 2 decimals in kilos and 1 in pounds. Body weight and an estimate pass 1,
  a plate passes 2.
- A new file that turns kilos into the member's unit and rounds by itself fails `test/tracker/a32WeightWords.test.ts` part D.
  Add it to the list there only with its reason.
- `weightChangeShown` uses the two weigh-ins when it gets them (`fromKg`, `toKg`), so the pill of the old Progress tab and
  `weightChangeText` follow the same rule.
- `renameWorkout` does not wait for Health Connect. The send starts after the name is saved, and a failure is only logged.
- The word "started" in the AI text comes from the first workout in the log (`MIN(date_iso)`), so an imported history counts
  as a longer log.
- Laptop runs use a small runner, not vitest; the CI run is the real proof of the tests and of the types.
