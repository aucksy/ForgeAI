# server-log Specification

## Purpose

What our servers write in their log when a text cannot be read: the reason, never a part of the text.

## Requirements

### Requirement: The log never quotes text that could not be read
When a server of ours cannot read a text as JSON, its log line SHALL hold a fixed reason and at most the length of the text, never a part of the text or the reader's own message.

#### Scenario: a visitor's broken form
- WHEN a form with a name and a phone number arrives as broken text
- THEN the visitor gets the same refusal as before, and no letter of the text is in the log

#### Scenario: a broken answer of another server
- WHEN an answer of the gym server or of the voice service cannot be read
- THEN the log names the call and "not JSON", or the status when the answer was an error, without a part of the answer

#### Scenario: still works: a good form
- WHEN a good form arrives
- THEN it is taken as before
