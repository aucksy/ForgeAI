# ai-privacy Specification

## Purpose

Which numbers of a person are hidden before a text goes to an AI company.

## Requirements

### Requirement: Numbers of a person are hidden from every AI also with wide gaps
Before a text goes to an AI company, the server MUST replace mobile numbers, Aadhaar numbers, PAN numbers and card numbers with a mark, also when they are written with long dashes, wide gaps, slashes, commas or Hindi digits, and MUST put them back in the answer.

#### Scenario: a PAN with spaces
- WHEN an owner writes "PAN ABCPE 1234 F" to the AI Assistant
- THEN the AI company gets "PAN [ID_1]", and the owner's answer shows "ABCPE 1234 F"

#### Scenario: an Aadhaar number with long dashes
- WHEN a text holds "2345–6789–0124" or "2345 - 6789 - 0124"
- THEN the AI company gets "[ID_1]" in its place

#### Scenario: a mobile number with a long dash
- WHEN a text holds "98765–43210"
- THEN the AI company gets "[PHONE_1]" in its place

#### Scenario: two numbers side by side
- WHEN a text holds "98765 63210" and "98111 72233" on two lines, or with a dash, a comma or two spaces between them
- THEN each number is hidden as a whole, and no part of one goes out

#### Scenario: a list of fees or record numbers
- WHEN a text holds "2499, 4999, 8999", "2999/5499/7999", "member ids 3012, 3013, 3014" or "DEEPA 1250 F"
- THEN the text goes out as written

#### Scenario: still works: amounts, dates and normal numbers
- WHEN a text holds "2500 - 3000 - 3500", "2024–2025–2026", "65000 – 75000" or "from 15–08–2026 to 15–11–2026"
- THEN the text goes out as written

#### Scenario: still works: the number comes back in the answer
- WHEN the AI answers with "[PHONE_1]"
- THEN the person reads the number exactly as it was typed

#### Scenario: a very long text
- WHEN a text has 60,000 letters without a space, or a list of 5,000 short numbers
- THEN the filter needs less than 2 seconds
