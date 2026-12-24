# Design

The facts: supabase/migrations/0071_ai_assistant.sql (20 credits once for every gym; 50 or 100 a month only on a yearly or lifetime plan; only the
month's own free credits end), 0083_ai_members.sql (10 answers to members = 1 credit), deploy/panel/assistCatalogue.js (what each task costs).
The About page is built from docs/legal/about.body.html: both files change in the same way.

## Who sees what

| Role | Screen | Change |
|---|---|---|
| Owner | home page, About, help, credits sheet | words |
| Member | check-in poster page on an iPhone or a computer | words |
| HQ | a gym's credits card with no credits yet | words |

## Other side

| Act | Who must know | How |
|---|---|---|
| none | nobody | words only |

## Impact map

| Kind | Item | Touched | Still works |
|---|---|---|---|
| Journey | Prices from one list | words | Prices from one list: the test reads the same numbers |
| Journey | Credits sheet in Hinglish | words | Credits sheet in Hinglish: the row shows in Hinglish |
| Journey | Check-in poster on an iPhone | words | Check-in poster on an iPhone: the front desk line shows |
