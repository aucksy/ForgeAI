# hq-numbers Specification

## Purpose

TBD - created by archiving change hq-true-numbers. Update Purpose after archive.

## Requirements

### Requirement: An empty limit box means the normal number
HQ MUST save an empty AI Assistant limit as "normal", never as 0, and MUST show the normal number that the gym has now.

#### Scenario: only the minutes are set
- WHEN HQ saves 30 spoken minutes and leaves the requests empty, for a gym with no paid plan
- THEN the gym has 20 requests and 30 minutes a day
- AND it has 50 requests from the day it pays

#### Scenario: switched off
- WHEN HQ saves 0 requests
- THEN the AI Assistant is off for that gym

#### Scenario: still works: the daily limit of a gym
- WHEN HQ saves 80 requests
- THEN the gym has 80 requests a day, and the change is in the log

### Requirement: System shows the whole AI cost
System MUST show the cost of the AI Assistant, the column matching, the help answers and the English helper, and their total.

#### Scenario: all parts are read
- WHEN HQ opens System
- THEN the total is the sum of the four parts

#### Scenario: a part cannot be read
- WHEN one part cannot be read
- THEN that part says so, and the total says "at least"

#### Scenario: still works: AI reads of a gym
- WHEN HQ opens the page of a gym
- THEN the column matching card counts only the reads of member lists

### Requirement: A clean-up that stops is told
HQ MUST show one line in "Needs you" when a part of the nightly clean-up failed on two nights in a row or more.

#### Scenario: two bad nights
- WHEN a part fails on two nights in a row
- THEN "Needs you" says which part, for how many nights and since when

#### Scenario: no night came to its end
- WHEN HQ has no record of a clean-up for 54 hours
- THEN "Needs you" says since when

#### Scenario: one bad night
- WHEN a part fails on one night and works on the next
- THEN there is no line

#### Scenario: still works: the nightly run
- WHEN the door, AI, test gym or keep-for part fails
- THEN the other parts still run, as before

#### Scenario: still works: other HQ lines
- WHEN the clean-up is well
- THEN "Needs you" shows the same lines as before
