# ai-assistant

## ADDED Requirements

### Requirement: One owner has one share of the trial money, whatever the number of gyms
All trial and unpaid gyms of one owner number together SHALL use at most one tenth of the monthly money for trial gyms.

#### Scenario: two gyms under the share
- **WHEN** an owner asks from two trial gyms
- **THEN** both get an answer, and the cost of both is added to one row that holds no phone number

#### Scenario: the owner's gyms used the share
- **WHEN** the owner asks from a third trial gym that has asked nothing yet
- **THEN** the assistant says that it rests till next month, and the AI is not asked

#### Scenario: not held
- **WHEN** another owner, a paying gym of the same owner, or a gym with HQ's own allowance asks
- **THEN** it gets an answer, and the paying gym and the gym with an allowance are not added to the owner's share

#### Scenario: an old owner key
- **WHEN** the sign-in has no person and so no number
- **THEN** only the gym's own share counts, as before

#### Scenario: next month
- **WHEN** a new month starts
- **THEN** the owner can ask again, and the first night removes the owners' rows of the old month
