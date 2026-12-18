# test-trust (delta)

## ADDED Requirements

### Requirement: iPhone flows wait for the iPhone's "Open" question
Every iPhone flow SHALL open a forgeai:// or mettleup:// link only through apps/mobile/qa/ios-sub-open-link.yaml, which
waits up to 45 s for iOS's "Open in "MettleUp"?" question, taps "Open" and waits until it is gone (TF-116: the
question came 17.6 s late on the big iPhone). The iPhone flow lint refuses a bare custom-scheme openLink.

#### Scenario: the lint catches today's flows
- **WHEN** scripts/ci/test_ios_flow_lint.py runs on the tree before this change
- **THEN** it lists 36 lines in 15 files on 18 Dec 2026 main (task 0.5 re-counts after 1a lands), each "open custom
  links through ios-sub-open-link.yaml"

#### Scenario: the lint catches the 2-line form
- **WHEN** a flow has `- openLink:` and on the next line `link: "mettleup://qa-plan"`
- **THEN** the lint names the `link:` line as a problem

#### Scenario: the lint passes after the change
- **WHEN** every custom-scheme openLink goes through the subflow
- **THEN** the lint lists nothing

#### Scenario: the subflow file itself is allowed (negative)
- **WHEN** the lint reads apps/mobile/qa/ios-sub-open-link.yaml
- **THEN** its own openLink line is not a problem

#### Scenario: still works: every iPhone trial
- **WHEN** ios.yml runs the 15 changed iPhone flows on the big and the small iPhone
- **THEN** each passes, and the r950 gym link reaches "Sign in to join QA Invite Gym" on the big iPhone
