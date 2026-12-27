# Pictures of R-1273, Apple Watch with a silent phone

Run 52045580366 on 54607f2d3 (branch `check/try/apple-watch-silent`), 27 Dec 2026. Jobs so far: `kit` green, `pictures` green: 68 of 68 pages on 46 mm and 68 of 68 on 40 mm.

## The comparison with the old pages (task 5.3)
Old run: 51688612333 on 01defe51c, the newest green picture run of the pages. No newer one exists.

1. As the plan says (`--changed W29,W37`, `--added W24,W70 to W78,D73`): exit 1. It names 7 more pages on both sizes, W12, W59, D12, W35, W41, W43, W44, and "W34 missing in the old run".
2. With these 7 also in `--changed` and W34 in `--added`: exit 0. So nothing else differs, not one pixel under the clock.

Why the 7 differ: the old run is older than 769220ccc (R-1167 task B.26, 25 Dec 05:58, "what a fresh reader of the pictures found"). That commit names each of them. This change (R-1273) did not touch them.

| Page | Old | New | Seen on 40 and 46 mm |
|---|---|---|---|
| W12, W59, D12 | four numbers on top, five under | five on top, four under, "Skip" higher | right, more room |
| W35 | "Set waiting on phone" | "Set not added" | right, says what is true |
| W41 | "Only one workout app can run on your watch." | "While you train, MettleUp stops other workout apps." | right |
| W43 | 6 long lines | 4 short lines | right |
| W44 | 3 lines under the title | 2 lines | right |
| W34 | no picture: the old check called the button under the glass empty | page that scrolls, picture there | right; on 40 mm the OK button comes with a scroll |

## The new pages (W24, W29, W37, W70 to W78, D73), both sizes
No find `cut`, `clash`, `small`, `gym` or `clock` in `report.md`. The finds of W71 are of the kind `calm`, as on W27. W70 has no new find on 40 mm.
Read by eye: the blue gym has no orange left (W72, W73, W74, W77, D73), the green gym neither (W75), a white gym has a black tick on a white Done button (W76), with no gym the page stays orange (W78).
W77 has also `balance` on 46 mm (34.5 points free over the page, 30.1 under it): the same page as W41 in another colour. Answer: stays, 4 points are not seen by eye.

## The talk test (job `pair`)
Run 52045580366 is red: parts 1 to 6 failed, because the watch never got the workout. By all signs a fault of the test:
Apple's service on the iPhone did not know the watch app yet, so our app sent nothing (facts: `apple-watch-foundation/design.md`,
section 6, 27 Dec). The test is repaired; the proof comes from the next run.

## The fresh reader (task 5.4)
Not done yet.
