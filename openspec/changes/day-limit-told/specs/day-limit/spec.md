## ADDED Requirements

### Requirement: The owner hears of a busy day on that day
HQ SHALL look at today's requests every 10 minutes and tell the owner once at 80%, once at 95% and once past the free limit. HQ SHALL say when it cannot read the count.

#### Scenario: a normal day
- WHEN today is below 80%
- THEN no email goes and no line shows; the System page has the count with its time

#### Scenario: 80%, then 95%
- WHEN today passes 80%, and later 95%
- THEN one email and one alert go for each, and HQ has one line with the newest count

#### Scenario: 80% at night
- WHEN today passes 80% between 10 pm and 8 am in India
- THEN the email goes with no alert; at 95% both go

#### Scenario: the limit was passed fast
- WHEN the day passed 100% and no email about it went
- THEN the first look after 5:30 am sends one email about yesterday

#### Scenario: HQ cannot read the count
- WHEN no look worked for 3 hours, or the key is missing
- THEN Needs you and the System page say so

#### Scenario: the email did not go
- WHEN the email service refuses
- THEN HQ has the line, and the next look sends the email

#### Scenario: the next day
- WHEN it is after 5:30 am in India
- THEN the line of yesterday is gone, and a new busy day is told again

#### Scenario: still works: the Monday look
- WHEN it is Monday at 3 am
- THEN HQ looks at the week before as today

#### Scenario: still works: the pop-ups of members
- WHEN the look runs in the same minute as the pop-ups
- THEN the pop-ups go first
