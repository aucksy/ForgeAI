# D-05 slices 2-3: example histories and what the app now shows (9 Dec 2026)

Domain: a gym member's progress screens in a strength-training app. "Record" = a lift beating a previous best of
one kind (heaviest weight, best estimated 1-rep max, most reps at a weight, best set). One set can set several kinds.
A member's very first sets of an exercise are never a record (nothing to beat).

| # | History | Profile "Records" | Records page subtitle | Charts card | Workout cards / pages |
|---|---------|-------------------|-----------------------|-------------|-----------------------|
| 1 | W1: bench beat heaviest + e1rm + best set. W2: bench heaviest + e1rm, squat heaviest | 6 | "2 lifts beat their best · 6 records, newest first" | "Records · 6 in all" | W1 "Records 3", W2 "Records 3" (add up to 6); W1 finish screen said "1 lift beat its best", W2 "2 lifts beat their best" |
| 2 | No record ever | 0 | none ("No records yet") | no count | no Records stat |
| 3 | Bench beaten in 10 workouts (3 kinds each), squat in 8 (4 each), 10 other lifts once each (2 kinds each) | 30+32+20 = 82 | "12 lifts beat their best · 82 records" | "82 in all" | each card 2-4, all cards add up to 82 |
| 4 | Two record sets on bench in one workout (a heavier set, then a better estimated max on a later set) | +2 | "1 lift beat its best · 2 records" (if only that workout) | +2 | card "Records 2"; finish "1 lift beat its best" |
| 5 | A workout holding 3 records is deleted | -3 (records are worked out fresh from the logged sets each read) | recounted | recounted | card gone |

| # | Today | Workouts in the span | Profile chart line (chip "Last 3 months") | Statistics "Last 3 months" |
|---|-------|----------------------|-------------------------------------------|----------------------------|
| 6 | Wed 14 Oct 2026 | Mon 13 Jul, 14 Jul, 15 Jul, then 24 more | "Kg lifted since 13 Jul · 27 workouts" (whole weeks, owner rule) | 24 workouts (16 Jul to 14 Oct, 91 days); different words, so no clash |
| 7 | Sun 11 Oct 2026 | from 13 Jul | "Kg lifted since 13 Jul · N workouts" (today minus 90 is a Monday: the same days) | N |
| 8 | Fri 15 Jan 2027 | from 12 Oct 2026 | "Kg lifted since 12 Oct 2026 · N workouts" | from 17 Oct 2026 |
| 9 | Wed 14 Oct 2026, Units = lb | as row 6 | "Lb lifted since 13 Jul · 27 workouts" (the date moves with today: Wed 21 Oct reads "since 20 Jul") | - |

## Coach marks (numbers-coach, 9 Dec 2026, first pass: 7 marks on the first table)
- Row 1 "Records means two things" (cards counted lifts): FIXED. Cards and workout pages now count records too.
- Row 3 history did not add up: REWRITTEN (row 3 now sums).
- Rows 4/6 "same label, different numbers": ANSWERED. The Profile line no longer says "last 3 months"; it names
  its start day, because the owner's rule keeps whole-week bars. The chip still reads "Last 3 months" (a range name).
- Row 7 "date looks fixed": the table said "any day"; row 9 now shows it moves with today.
- Rows 8/11 (Statistics bars "each set once"): ACCEPTED, change taken out. Each muscle keeps its own credit.
- Missing histories: two records in one workout (row 4), deleted workout (row 5) added; kg/lb rounding records is
  the record rule's own test set (engine/records, unchanged here).
