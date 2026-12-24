# Design

All line numbers: `scripts/ci/prepush_fast.py` on main 4a24c6cb9.

**D1. One place decides what a crash means.** New pure function `crash_code(ref)`: 1 when `to_main(ref)` or when `ref` is empty
(not known), else 0. New function `guarded_push(p, python, node, fetch)` calls `check_push` inside `try`; on any `Exception` it
prints one of two lines and returns `crash_code(p["ref"])`:
- main: `prepush_fast (R-993) CRASHED: <type>: <text>. The push to main is stopped: run it again. If it crashes again, push to land/<topic>.`
- others: `prepush_fast (R-993) CRASHED, push allowed: <type>: <text>. Land CI runs the checks before main moves.`
`main()` calls `guarded_push` for each push line; the worst answer wins, as today (line 870). Finding node (line 869) moves inside it.

**D2. A crash outside a push** (`__main__`, line 876: reading the push lines, `--ci-steps`, `--plan`,
`--after-merge`) exits 1 with `CRASHED: ... run it again`. We do not know where the push goes, so it is treated as main. The
post-merge hook ends in `|| true`, so a merge is never held. `parse_pushes` (line 188) reads a push line from its end (a local name may hold
spaces) and raises on a line that it cannot read; today it skips that line, and with it every check.

**D3. The folder step** (line 795). New function `make_copy(tmp, sha)`: `git worktree add` with a limit of 300 s (`COPY_TIMEOUT`),
through `run_capture` (it kills the whole process tree; `git()` cannot tell a good answer from an error). Good only when git answered 0 (today a half-made folder counts as good). A folder step that fails or takes over 300 s: on main
the push stops with exit 1; on another branch the warning and exit 0, as today. Both run through D1: `make_copy` raises
`RuntimeError("could not make a clean copy of the pushed commit")`. The call moves inside the `try` whose `finally` cleans up.

**D4. Clean-up never changes the answer** (line 825). New function `drop_copy(tmp)`: `rmtree`, then `git worktree remove --force --force`
through `run_capture` with 120 s (git's own remove empties the target of a junction, so the folder goes first), inside `try/except Exception`; if the folder still stands it prints `(could not remove <tmp>; remove it later)` and goes on.

**D6. A git error is a crash too.** New function `must_git(...)`: like `git()`, but it raises when git answers an error. Used for: the list
of changed files (773), the message of the commit and the pushed fault log (780-784), HEAD and the dirty check (792-793), the tree in
`cache_key` (708). An empty base (766) raises; on main an error of `merge-base` raises too. Today an error there means "no files changed", so no check runs and the answer is "clean",
and `remember` keeps that answer.

**D7. A pushed fault log that cannot be read** stops a push to main; on another branch it stays a line of text, as today. It is read before main's own copy, which
stays, when it cannot be read, a line of text everywhere.

**D8.** `remember` (734) never crashes on a full disk: it prints nothing and goes on; the next push checks again.

**D5. Not changed:** a quick step that takes over 60 s is still named and left to the cloud, also on main (ci.yml runs on main too); the direct-to-main check and its exit code 2; each check, its limit and its words; the 60 s limit of the other git
questions (a timeout there is a crash, and D1 answers it).

## Impact map

| What it touches | Today | After | Still works check |
|---|---|---|---|
| Push to land/ from a full laptop | allowed on a crash | allowed on a crash, clear warning | still works: a crash on a land/ push |
| Clean push of notes to main | allowed | allowed | still works: a clean push to main |
| Code pushed straight to main | refused, exit 2 | refused, exit 2 | still works: code straight to main is refused |
| Check mode `--ci-steps` (run by hand; no workflow calls it) | a crash ends green | a crash ends red | none: nobody waits for it; its own scenario proves it |
| After-merge hook | never blocks | never blocks | still works: the after-merge hook |
| Old work folders | the old script | the laptop's hook refuses a branch whose check files are behind main (behind_main.py) | none: that check exists and does not change |
