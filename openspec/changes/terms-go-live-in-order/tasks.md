# Tasks (scripts, docs)

- [x] 1.1 `scripts/ci/card_check.py`, `scripts/ci/test_card_check.py`, `docs/release/live-db.json`: design A1 and A2. Proof: `python -m unittest test_card_check` in `scripts/ci`: 94 of 94, 5 of them new.
- [x] 1.2 Run on the commit of this morning's deploy (a1c6e3f30) with the list without 0157. Proof: the check said "database change 0157 (terms date 2026-12-12) is not in docs/release/live-db.json".

No change in `apps`, `deploy`, `.github`, `apps/hq` or `supabase`.

## Open from build

None.
