# gym-records-speed Specification

## Purpose

The gym database finds the records of a gym fast, also when it is busy: the lookups that the panel and the app ask most have an index of their own.

## Requirements

### Requirement: A check-in and a receipt read only the member's own rows
The database SHALL find one member's plans and one plan's receipts through an index, not by reading all records of the gym.

#### Scenario: one member's plans
- **WHEN** a check-in looks for the plans of one member
- **THEN** the index `crm_records_member_plans` is used

#### Scenario: one plan's receipts
- **WHEN** a receipt is saved and the money already paid on its plan is added up
- **THEN** the index `crm_records_plan_payments` is used

#### Scenario: the file runs two times, or is undone
- **WHEN** the file runs again, or its undo runs
- **THEN** no table, record or other index changes
