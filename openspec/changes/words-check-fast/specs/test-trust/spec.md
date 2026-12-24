# test-trust (delta: words-check-fast)

## ADDED Requirements

### Requirement: The words check gives the same answer with less work
The check that phone-test words, test ids and exercise names are still in the app SHALL give the same text and the same exit code as
before the speed-up. The test-id index and the variant notes SHALL share one read of the app files, and each phrase SHALL be looked up once in
one run. The one exception: an Android flow that only the slow YAML reader refuses is refused by the scroll lint of the same push.

#### Scenario: the same answer on three old commits
- WHEN the old and the new check read the same tree with `--all`, on two green commits and one red commit
- THEN the printed text is the same byte for byte, and the exit code is the same

#### Scenario: the fast reader cannot read a flow
- WHEN the fast YAML reader raises an error on a flow
- THEN the slow reader decides, and its error is the one that is printed

#### Scenario: a Python without the fast reader
- WHEN PyYAML has no C reader
- THEN the check runs with the slow reader and gives the same test ids

#### Scenario: a phrase that only looks like it is there
- WHEN a phrase has 4 or more words, each word is in the app, and three runs of consecutive words cannot build the phrase
- THEN the phrase is still refused

#### Scenario: still works: three words that stand apart
- WHEN a phrase has 3 words and each word is in the app, in another order
- THEN it still passes, as today (two cuts are allowed)

#### Scenario: a phrase that many flows look for
- WHEN the same phrase is looked up again in the same run
- THEN the answer comes from the memory

#### Scenario: a flow that only the slow reader refuses
- WHEN a changed Android flow holds a text that only the slow reader refuses
- THEN the scroll lint of the same push refuses it
- AND WHEN the flow is an iPhone flow, THEN this check refuses it, as before

#### Scenario: one read for the ids and the notes
- WHEN the check runs with `--all`
- THEN the app files are read one time for the test-id index and the variant notes together

#### Scenario: still works: a missing word is refused
- WHEN a flow looks for a word that the app no longer has
- THEN the check names the flow, the line and the word, and exits 1

#### Scenario: still works: a missing test id is refused
- WHEN a flow looks for a test id or an exercise name that the app no longer has
- THEN the check names the flow, the line and the id or the name, and exits 1

#### Scenario: still works: the notes of a word with two forms
- WHEN a flow looks for a word that the app picks by state
- THEN the note names the other form, its condition and its place, in the same order as before

#### Scenario: still works: the flows that use a word
- WHEN someone asks `--uses <word>`
- THEN the same flows are printed

### Requirement: No self-test is lost when the step is split
Every self-test line of the old step SHALL still run in the check job, after the same changes, and SHALL still stop a push that it refuses.

#### Scenario: still works: every self-test still runs in the check job
- WHEN the step list of ci.yml before and after the split is compared
- THEN each `unittest` line and `selector_check.py --all` stand in exactly one step, and both steps have the READS and the `if:` of the old step

#### Scenario: a tools self-test that does not finish
- WHEN the new step takes over 600 seconds before a push
- THEN the push is stopped, as with the old step

#### Scenario: still works: self-tests are left out when no script changed
- WHEN a push changes no file in scripts/ci
- THEN both steps say that their self-tests are left to the cloud

### Requirement: A step that comes near its limit says so
The check before a push SHALL print one line for a step that may never be skipped and that used more than half of its limit.

#### Scenario: a step uses more than half of its time
- WHEN a step with a limit of 600 seconds ends after 301 seconds
- THEN one line names the step, the seconds and the limit, and the answer of the push does not change

#### Scenario: a step with time to spare
- WHEN the same step ends after 299 seconds
- THEN no such line is printed
