## ADDED Requirements

### Requirement: Only the red phone tests run again after a test repair
When a push to a land/ branch changes only phone-test flow files, the landing robot SHALL keep every part that finished
green on the same app with unchanged flow files, and SHALL start only the other parts.

#### Scenario: One repaired test
- **WHEN** one part was red, its flow is repaired, and the app is unchanged
- **THEN** only that part runs, and the robot's summary names what was kept and what runs again, with the reason

#### Scenario: A shared flow is repaired
- **WHEN** the repaired file is used by several parts
- **THEN** all those parts run again and the others keep their pass

#### Scenario: The app or a phone tool changed on the branch
- **WHEN** the push changes the app, a phone-test tool or a flow that no part is known for
- **THEN** every part runs again

#### Scenario: A result cannot be proven
- **WHEN** a run was cut off, found a crash, or its log is gone
- **THEN** its parts run again

#### Scenario: An older run of the same app still goes
- **WHEN** the repair is pushed while that run goes
- **THEN** it is not cancelled, its untouched parts count, and only the changed parts start
