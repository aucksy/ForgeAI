# Design

**D1. Two pushes.** `python scripts/ci/quick_check.py <topic> [--to land|try|build|lab]` pushes the commit to `check/<topic>` (for the other kinds
`check/try/<topic>`, `check/build/<topic>`, `check/lab/<topic>`) and nowhere else. It waits for the answer and prints PASS with the push
command, or the failed part. The chat types the second push itself, so each laptop guard that reads push commands sees it.

**D2. The same checks.** `.github/workflows/quick-check.yml` starts on `check/**` only and runs `prepush_fast.py --cloud <topic>`. That is the
laptop's `check_push()` for the branch that the check stands for, over all commits since main. It is strict there: a crash, a time-out,
a step that did not finish or an unknown starting point is red. One limit: at most 6 changed vitest files run alone. The others are named in
the log only; for land/ the full build check runs them. The job may only read and gets no secret.

**D3. The proof.** A clean cloud check prints a note with the commit and its base (the point where the branch left main). On the second push
the hook asks GitHub for the newest quick check of that commit for that kind of branch. It skips the steps only when that check is
green and its note names the same commit and base.

**D4. No answer is never a yes.** `missing_proof()` returns a reason for each other case, and the steps then run on the laptop.

**D5. What always runs on the laptop.** `behind_main.py` (is the branch behind main), and the fault log's holds, also with a proof. For
main, `land/release...` and each other branch name, all steps.

**D6. The kinds differ.** For land/ the check only lists the journeys that a change reaches, because the landing robot runs them. For try/,
build/ and lab/ it is red on them. So a proof for one kind is no proof for another.

**D7. A log with colours.** gh refuses to print a log that holds colour codes. `gh_text()` asks once more with
`--allow-escape-sequences`, and `failed_part()` cuts the codes.

**D9. Names and sending.** A topic is one short name with no slash, and not land, try, build or lab: `land/land/x` would pass the laptop
guards that read a change's name. The tool's own push and the printed command use `--no-thin`.

**D10. Known limits, not changed.** The fault log's hold stops a check/ push in the cloud, not before the sending. The wait can read an older
run of the same commit; that costs time and never skips a check. A check/ copy stays on GitHub until somebody deletes it.

**D8. The upload log.** The hook writes one line for each push in a file on this laptop. `quick_check.py --report <day>` prints the minutes.

## What happens, by branch

| Push to | Checks on the laptop | Can a cloud proof skip them | What the cloud starts |
|---|---|---|---|
| check/ | behind main only | - | the quick check alone |
| land/ | behind main, fault-log holds, quick steps | yes | the full build check, then the landing robot, as today |
| try/, build/, lab/ | the same | yes, with a check made for that kind | the same as today |
| main | all of them, and the refusal of code | never | the same as today |
| land/release-..., tags | as today | never | the same as today |

## What happens, by case

| Case | Result |
|---|---|
| Red | The command names the failed part and prints no push command. A push without a repair runs the steps on the laptop |
| Cancelled (a newer push to the same check branch) | The same as red |
| Still running, or no answer in 15 minutes | No proof. The laptop checks |
| No internet, no gh, a strange answer from GitHub | No proof. The laptop checks |
| The commit changed, or main was joined in | It is a new commit: no proof. Check it again |
| Main moved, and the branch did not join it | The base is the same, so the proof counts. When main changed a test or check file, `behind_main.py` refuses the push first |
| Old base (the branch point is not the one in the note) | No proof. The laptop checks |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or run that proves it |
|---|---|---|---|
| `prepush_fast.py` check_push | every push of every chat | still works: a push without a cloud check | `test_no_proof_runs_the_steps_here_and_they_decide` |
| the same | pushes to main and releases | still works: main and a release | `test_main_and_a_release_never_ask`, `test_code_straight_to_main_is_refused_as_before` |
| the same | the fault log's holds | still works: the fault log's hold | `test_the_fault_log_hold_comes_before_the_proof` |
| `ci.yml` branch list | the full build check of land/, build/ and main | still works: the full build check | `scripts/ci/test_tryout_workflow.py` `test_shared_branches_still_match`, `test_lab_and_try_do_not` |
| `behind_main.py` source_gaps | lab/ phone runs (a branch made from another branch) | still works: a branch made from another branch | `scripts/ci/test_behind_main.py`, the R-993 cases and the new check/ case |
| `scripts/githooks/pre-push` | the laptop's shared hook | still works: a push without a cloud check | `test_the_hook_says_when_the_push_began`, `test_only_the_real_hook_writes_a_row` |
| check files on main (`ci.yml`, `scripts/ci`) | every open branch of the five chats | still works: a push without a cloud check | each branch joins main once after the landing (`behind_main.py` asks for it); task 4.2 |
| `land.py` (not changed) | the landing robot | still works: the full build check | it reads land/ branches only; run 51597968560 landed nothing |

## Who sees what

none: a tool for our own work, so the user states (new, returning, signed out and the others) do not apply; no member, owner, staff member, trainer, HQ user or visitor sees it.

## Other side

none: no person on another screen must know; the chat that pushes reads the answer in its own window.

Source of truth: GitHub's record of the run for that commit. The hook reads it fresh on each push and keeps no copy. Android and
iPhone: no difference, no app code.
