# Tasks: second-tap-stays

Area: apps/mobile. Files (the lock): apps/mobile/src/components/ui/TapShield.tsx, apps/mobile/src/components/settings/SettingRow.tsx, apps/mobile/src/app/_layout.tsx,
apps/mobile/test/components/ui/tapShield.test.ts, docs/changes/R-1353.json, docs/system-map/features.json.

- [x] 1.1 `apps/mobile/src/components/settings/SettingRow.tsx`, ToggleRow: `if (locked || sheetWaitNow() > 0) return;` before the change. Proof: tapShield.test.ts reads it.
- [x] 1.2 `apps/mobile/src/components/ui/TapShield.tsx`: a `View` with `flex: 1` and `onStartShouldSetResponderCapture={() => sheetWaitNow() > 0}` around its children. Proof: `apps/mobile/test/components/ui/tapShield.test.ts` draws it with a pop-up that closes.
- [x] 1.3 `apps/mobile/src/app/_layout.tsx`: `<TapShield>` around `<Stack>` only; the hosts after it stay outside. Proof: phone parts U436 (two quick taps) and UH (the question after a pop-up), see verify.md.
- [x] 1.4 Card docs/changes/R-1353.json, and TapShield.tsx in feature F-phone-1405 of docs/system-map/features.json. Proof: the paper checks of the quick check.
- [x] 2.1 Phone round of the branch at the large text size: U436 green (52759425270, first try). It was red 2 of 2 tries before (52691893959).
- [x] 2.2 Fault row TF-612 in docs/qa/test-faults.jsonl. Proof: `python scripts/ci/test_faults.py check`.
