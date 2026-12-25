# The AI filter also knows ID numbers and mobiles with long dashes or wide gaps (R-1255)

## Owner summary

Before a text goes to an AI company, our filter replaces mobile numbers, emails and ID numbers with a mark, and puts them back in the answer. The filter knows the usual ways of writing. It does not know "ABCPE 1234 F", "2345–6789–0124" with long dashes, or "98765 - 43210".

After this change it knows them. The import from Excel learned the same in R-1241; this is the same repair for all other AI requests: the AI Assistant, Help, the chat on a gym's page, and HQ's English helper.

| Who | Sees |
|---|---|
| Owner, desk, trainer | no change: the answer still shows the number that they typed |
| Visitor on a gym's page | no change |
| Member | no change: the member app sends no personal text to an AI |
| HQ | no change |

| One side | The other side |
|---|---|
| A person types such a number in an AI request | the AI company gets "[ID_1]" or "[PHONE_1]" in its place |

It costs nothing. No question for you.

## Mentor view

Is it the right problem? Yes. Our privacy notice says that these numbers are hidden before any AI sees them. A promise like this must hold for each way of writing that people use.

Is there a simpler way? No: one filter file serves every AI request, so one repair covers all of them.

What we do not build: names stay as they are, as the notice says.

The price, in two directions:
- Hidden too much: two amounts of 5 digits from 6 to 9 on one line that do not end in 00 ("65010 - 72250"). The AI cannot read them. The person still sees them.
- Hidden too little: about 1 in 130 Aadhaar numbers with long dashes looks like a list of fees or years ("2003 — 0487 — 9060") and stays. Before this change all of them stayed.

Recommendation: build it.

## Agreed-behaviour lock

- 11 Dec 2026, R-861: one filter for every AI request; amounts, dates, times and masked digits stay. All its tests stay green.
- 24 Dec 2026, R-1241: the import's rule for a PAN with gaps, and "BATCH 2024 B", "DEEPA/1500/M", fees and years stay.

## Root cause

- What happens: the filter's patterns held one plain space, dash or dot between two digits only.
- Stage that missed it: user states. R-861 tried the usual way of writing, and nobody listed the other ways (a phone writes long dashes by itself).
- Type: a promise that the code keeps only for the usual way of writing.
- Fix for the type: the test holds 31 ways of writing, 36 pairs of numbers side by side, and 28 texts that look like a number and must stay.

## Out of scope

The import's own filter (R-1241), names, and words of the privacy notice (they say this already). Nothing that users see is removed.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find in the review of R-1241; tracker card R-1255
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
Critic review: openspec/changes/ai-filter-spaced-numbers/review.md
No new design: no screen changes
Preview: no: no change in the Android app
