# Design

A1. `scripts/ci/card_check.py`, `terms_problems(read_file, paths, live_text)`: reads TERMS_VERSION of `apps/dashboard/src/crm/auth/terms.ts`, finds the last database change that writes `_terms_versions()`, and wants (a) the date in it, (b) its number live in `docs/release/live-db.json`. Called only for `--release --deploy panel`. The live list is read from `--cards-ref` (the newest), else from the commit.
A2. `docs/release/live-db.json`: 0157 is added; it is live since 12 Dec 2026.

## Who sees what

| Who | Sees |
|---|---|
| The chat that deploys | one line with the number of the database change that must go live first |
| Owner, desk, member | nothing |

## Other side

| One side | The other side |
|---|---|
| A new terms date on main | the panel deploy waits until the database change is live and written down |

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| Deploy the gym panel | none when the terms did not change | still works: the panel deploy check (`scripts/ci/test_card_check.py`) |
| Deploy HQ, app release | none, it is not asked there | none: the new check runs for the panel only |
