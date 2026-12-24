# Design

Line numbers: main 77c48004c. "The step" = ci.yml, job `check`, step "Phone-test words still in the app (TF-031)", lines 213 to 244.

## What was measured (24 December 2026)

| Part | Cloud (Linux) | Laptop |
|---|---|---|
| The whole step, a script changed | 56 s | 320, 391, 431, 441, 448, 472, 512, 517, 527 s (9 pushes) |
| The whole step, no script changed (`selector_check.py --all` and test_ios_tool_died, whose line ends with a comment) | - | 42 s |
| `test_selector_check.py` (its last test runs `--all` again) | 14.4 s | about 45 s (its `--all`) |
| `selector_check.py --all` | 14.3 s | 43 s on a half-busy laptop: reading files 19, the slow YAML reader 10, looking words up 8, the variant index 5 |
| `test_lint_files.py` (starts 7 checks) | 9.0 s | 31 s |
| `test_tryout_plan.py` | 4.7 s | 33 s |
| `test_tryout_results.py` (27 tests; 23 of them make 2 small repos with 10 git starts) | 1.9 s | 166 s |
| `test_tryout_copy.py` | 0.8 s | 9.5 s |

## D1. `selector_check.py` and `stale_flow_words.py` do the same work once

- **Fast YAML reader.** New function `_docs(yaml, text)` in `selector_check.py`, used by `flow_ids` (line 133): `yaml.CSafeLoader` when this
  Python has it, inside `try`; on any error, or without it, `yaml.SafeLoader` as today, so its words and its errors stay. The `try` holds
  `list(yaml.compose_all(...))`, because `compose_all` reads only when somebody asks. `flow_ids` uses only the node types, `value` and `start_mark.line`.
  The one exception to "the same answer": a text that the fast reader takes and the slow one refuses (a tab after `tapOn:`; an unquoted `?`
  inside braces). No flow of today holds one (task 1.4). For an iPhone flow (`.maestro/`, about 20 small files) the slow reader stays the only
  reader, so nothing changes. A broken Android flow is refused in the same push by "Phone-test scroll lint", which reads each Android flow
  with the slow reader and is a check that a push must pass; in the cloud also by "Phone-test files check (flow syntax)". (Review find 1:
  this laptop has no Maestro, so its syntax check before the push only prints a note.)
- **Words.** `stale_flow_words.present` (memory: `lru_cache(maxsize=None)`, key = phrase and corpus; one run makes 2 corpus texts, so the memory stays small) first asks a set of all words. New function
  `_word_set(corpus)` (`lru_cache(maxsize=4)`) = `frozenset(corpus.split(" ")[1:-1])`: exactly the words that have a space on both sides, so `w in _word_set(c)`
  is `f" {w} " in c`. When every word is there, the old two lines decide. A phrase can only stand in the corpus when each of its words
  does, so the new order gives the same answer.
- **Variants.** `literal_index` made one compiled pattern for each text of the app (line 369), and `variants_of` used only those with
  a sibling (line 380). The pattern is now made in `variants_of`, with `lru_cache(maxsize=None)` on `_to_regex`. The key "rx" goes; nothing else reads it.
- **Files.** `main` (lines 471 to 474) reads the app files one time: `LITERAL_DIR` is the first of `ID_DIRS`, so the variant index gets the
  files of that dict whose path starts with `apps/mobile/src/`, in the same order (the first match wins there). `read_corpus` still reads its own files: it wants other file types and other folders.

## D2. `test_tryout_results.py` makes its small repos once

`Repo.setUp` makes a bare repo and a work repo for each test (10 git starts, about 230 in the file). Now a module function
`_template()` (memory: `lru_cache`) makes them one time in a `tempfile.TemporaryDirectory()` that the module keeps (its clean-up can remove the
read-only files of git on Windows); `setUp` copies the folder with `shutil.copytree`. The remote must stay an absolute path, because
`tryout_results.add` pushes from a linked work folder somewhere else: after the copy, `setUp` changes the path of the template to the path of the
copy in `work/.git/config`, as text with forward slashes, with no git start. Each test still has repos of its own. `tearDown` removes read-only files
too (`onerror`: make it writable, try again). `CodeRecords.setUp` stays: its second commit goes on the copy.

**Two files (24 Dec 2026, 07:26).** The push check also runs each changed test file alone, with 120 seconds (`TEST_TIMEOUT`). The one file took 67 s on a
quiet laptop and 120 s or more beside other work, so the push was refused. The classes `RoundNumber`, `WholeAndroid`, `CodeRecords` and
`CodeInputs` (14 tests) now stand in `test_tryout_results_rounds.py`; it takes `Repo`, `git` and `write` from the first file, which keeps
the other 13. 32 s and 45 s. Same 27 tests; the new file has its own line in the tools step.

## D3. The step becomes two steps that run side by side

`prepush_fast.py` runs 4 steps at the same time (`WORKERS`), but the 27 lines of one step one after another. The step keeps its name and
the lines that check phone flows; a second step directly after it gets the lines that check the tools of the phone runs.

- Stays, in this order: test_stale_flow_words, test_selector_check, test_tap_lint, test_flow_syntax, test_step_reads,
  test_lint_files, `selector_check.py --all`, test_r951_doing_now_labels.
- New step "Phone-run tools self-tests (R-1174)": test_tryout_workflow, test_called_rights, test_tryout_plan, test_tryout_copy,
  test_tryout_soften, test_tryout_ios, test_tryout_mask, test_tryout_report, test_tryout_results,
  test_tryout_results_rounds, test_tryout_imports,
  test_tryout_soft_specs, test_tryout_journeys, test_app_key, test_ios_switches, test_ios_tool_died, test_kept_app,
  test_cache_budget, test_tool_pins, test_versions_note.
- Both have the same `if:` line and the same `READS:` as the step today, so each line runs after the same changes as before. A test in
  `test_step_reads.py` keeps it so: equal `READS` and `if:`, `selector_check.py --all` in exactly one step, no `unittest` line in both.
- The comment behind the line of test_ios_tool_died goes on a line of its own above it. Until now the push did not see that line as a self-test and ran it
  also when no script changed; now it is left to the cloud like the others (on Windows it skips itself anyway).
- Pass mark: on the laptop each of the two steps stays under 300 seconds in a push that changes a script.
- `MUST_RUN` in `prepush_fast.py` gets the new name with the same 600 seconds: a self-test that does not finish stops the push, as today.

## D4. A step that comes near its limit says so

`run_steps` in `prepush_fast.py`: after a `MUST_RUN` step that ended and took more than half of its limit, print
`  NOTE <name>: used <seconds> of <limit> s; make it faster before it stops a push`. New pure function `near_limit(name, took)` gives that line or None.
It never changes the answer of the push.

## Not changed

The limits (600 seconds), what a push runs, the other slow steps (R-895, the scroll lint, the tap lint), `flow_syntax.py`.

## Who sees what

| Who | What they see | What they can do |
|---|---|---|
| Members, gym owners, staff, trainers, HQ | Nothing changes | Nothing new |
| A Claude chat that pushes | Two step lines where one was, and a NOTE line when a step comes near its limit | Make that step faster before it stops a push |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The step is split | The other chats | The new step name in the push log and in the cloud check | One line in CLOUD-SLOTS.md | When it is on main |
| A step uses over half of its limit | The chat that pushes | The NOTE line | In its own push log | In the same push |

## Impact map

| What it touches | Today | After | Still works check |
|---|---|---|---|
| A flow that looks for a word the app no longer has | refused | the same text | still works: a missing word is refused |
| A flow with a missing test id or exercise name | refused | the same text | still works: a missing test id is refused |
| The variant notes | the notes of a word with two forms | the same lines, same order | still works: the notes of a word with two forms |
| `selector_check.py --uses` and `--base` (used by hand and by the try-out) | works | the same | still works: the flows that use a word |
| The cloud check of a land/ branch | 1 step | 2 steps, every line still runs | still works: every self-test still runs in the check job |
| A push that changes no script | self-tests left to the cloud | the same, for both steps | still works: self-tests are left out when no script changed |
| The iPhone and Android phone rounds | read nothing of this | nothing changes | none: no phone-test tool changes (`is_phone_tool`) |
