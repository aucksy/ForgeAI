# Design: Apple Watch screens

Marks: [CODE] read in our code on 24 Dec 2026. [RUN] our run 51351120994. [SRC n] source at the end. [MEASURED] measured with our own font file.
(e) = estimate. [NOT KNOWN] = the first picture run or a real watch answers it.
Short names: SCREENS = `apps/mobile/targets/watch/Screens`, LINK = `apps/mobile/modules/forge-rest/ios/Link/Sources/WatchLink`,
PICS = `apps/mobile/targets/watch-pictures`, WEAR = the Wear OS app in `apps/mobile/android/wear`.

## 1. What differs from the Android watch, and why

| Thing | Android watch | Apple Watch | Why |
|---|---|---|---|
| Time | Drawn by us, 34 of 456 px on the rest screen | Drawn by Apple in the top right corner. We draw none (option A) | No supported way hides it or changes its size: `.statusBarHidden` and `.toolbarVisibility(.hidden, for: .statusBar)` are unavailable on watchOS, `.persistentSystemOverlays(.hidden)` changes nothing; only the private `_statusBarHidden` does, and private code risks the App Store review [SRC 1, 2] |
| "The time at the top can get larger" | 34 px, his pick | The free room goes to the countdown: 46 of 208 points = 22% of the screen width, 17% on Android | See section 2 |
| Heart rate on the set, effort and "Not saved" screens | Beside the time | Top left, on the line of Apple's clock | The clock has the right corner |
| Done | Round, 128 px | A wide pill, 176 × 44 points, with the same check mark | It fills the flat bottom of the screen and is easier to hit |
| Rest ring | Full circle | A line that follows the rounded edge, open at the top right for Apple's clock | A circle would take the width that the words need. A closed line would touch the clock |
| "Next: ..." on the rest screen | One line | One line when 8 real points stay free to the edge line at both sides; else two lines, broken after the comma (always on the 40 mm watch) | 162 points are too narrow for it [MEASURED] |
| Marks | Our own drawings | Apple's symbols `checkmark`, `heart.fill`, `heart`, `shoeprints.fill`, `iphone.slash`, `iphone`, `lock.fill` | They are on the watch already |
| "Not saved" after 10 seconds with no answer | Yes | No. The set waits on the watch and goes later | The link keeps every set |
| The line at the crown | Middle of the right edge | Right edge at 36% of the height | The crown sits there |
| Page "Get MettleUp on your phone" | Yes | None | The watch app comes and goes with the iPhone app |
| "Not saved" when the workout closes before he logged the set | Goes away | Stays until OK | Else the set is lost without a word |
| When Done sleeps | Until "Saved" plus 1 second | The first second after the set page or another set appears | The next set comes at once, before the phone answers |

**The same as Android, on purpose** [CODE, `WatchLog.kt`, `LogScreens.kt`, `WatchState.kt`]

| Thing | Both watches |
|---|---|
| The orange box before any tap | The box that the crown would change has the orange line and the warm fill: the reps, or the weight on a set with weight only. "Turn the crown" shows only after a tap or a turn |
| Warm-up | No effort question after it |
| "Not saved" in an open workout | It goes by itself when he logs that set on the phone |
| Dim page | The box that he tapped keeps a thin line; the other one has none |
| Countdown | The number changes in step with the end of the rest, not with the moment the page opened |
| Orange line | It opens the boxes at once. "Rest over" shows only when a rest ran to its end by itself |
| -15s | The rest never ends sooner than 1 second from now |
| A rest that he started on the watch | It is there again after the watch app was closed |
| A hold with no time | Done is grey, and the line says "Log this set on your phone" |
| Numbers taken from the set above | They show in the boxes and in the orange line ("Next: set 2 of 3, 60 kg × 8 ›") |

## 2. The time: two options, rest screen only

- **Option A (my pick):** only Apple's clock. The exercise name stands under it, centred, with clear space, as he asked.
- **Option B:** our own clock, 24 points SemiBold, `#D0D0D0`, in the middle of the top band. Apple's clock stays beside it. The time shows two times.

Not offered: Apple moves its clock to the middle when an app puts a button in the top right corner ("the time moves out of the way and centers on
screen" [SRC 3]). That would look like his Android pick, but we have no button for that corner, and the clock keeps its size. A fake button is no good reason.
watchOS 11 and 26: the same rule, the clock stays. In the watchOS 26 beta it also stopped to hide when something overlaps it [SRC 2]. So nothing of ours may stand under it.

## 3. Sizes and text

**Minimum: watchOS 11.0** (foundation plan). Simulators on the cloud Mac (macos-26, Xcode 26.6, watchOS 26.5 [SRC 4]):

| Watch | Simulator name | Points | Why |
|---|---|---|---|
| Smallest of watchOS 11 | `Apple Watch SE 3 (40mm)` | 162 × 197 | The place where words get cut |
| Usual | `Apple Watch Series 11 (46mm)` | 208 × 248 | The large size of the newest watch. Which size is the most common one is [NOT KNOWN] |
| Largest | `Apple Watch Ultra 3 (49mm)` | 211 × 257 | |

The Mac has no watchOS 11 simulator: the look on watchOS 11 stays unproven in the cloud.

**One drawing for all sizes.** All numbers below are points on a screen 208 wide ("c"). On each watch: points = c × (screen width / 208). All sizes have nearly the
same shape (0.82), so one drawing fits. T = the live `safeAreaInsets.top` = the height of the band with Apple's clock. Content fills the screen under T down to the bottom edge
(`.ignoresSafeArea(edges: [.bottom, .horizontal])`).

**Line boxes.** Each text has a box of fixed height: 1.0 × its size for the countdown, the numbers in the boxes and the numbers of heart rate and steps; 1.2 × its size for all other text. (Android fixes nearly
every line too. The font's own box is 1.37 × the size.) The `Text` stands in the middle of its box with `.fixedSize().frame(height:)`. The frame in `Fact` is this box.

**The sums.** Made with a script that uses our own font file and the rules of this section. Points that the page needs under T / points left over / the largest T at which it still fits. T = 28 on 40 mm, 44 on 46 mm and 45 on
49 mm are assumed; the real T is [NOT KNOWN], and the first run prints it. No text is cut in any row.

| Page | 40 mm (room 169) | 46 mm (room 204) | 49 mm (room 212) |
|---|---|---|---|
| W01 set | 136 / 33 / 61 | 172 / 32 / 76 | 175 / 37 / 82 |
| W06 new exercise + warm-up | 155 / 14 / 42 | 175 / 29 / 73 | 177 / 35 / 80 |
| W11 long name, pounds | 149 / 20 / 48 | 189 / 15 / 59 | 192 / 20 / 65 |
| W32 hold with no time | 137 / 32 / 60 | 172 / 32 / 76 | 175 / 37 / 82 |
| **W33 long name + new exercise + warm-up** | **168 / 1 / 29** | 191 / 13 / 57 | 194 / 18 / 63 |
| W12 effort | 155 / 14 / 42 | **195 / 9 / 53** | **198 / 14 / 59** |
| W13 rest (kilograms or pounds) | 151 / 18 / 46 | 170 / 34 / 78 | 173 / 39 / 84 |
| W20 rest, all sets done, both numbers | 152 / 17 / 45 | 188 / 16 / 60 | 191 / 21 / 66 |
| W21 rest over | 120 / 49 / 77 | 153 / 51 / 95 | 155 / 57 / 102 |
| W23 workout gone | 121 / 48 / 76 | 166 / 38 / 82 | 168 / 44 / 89 |
| W25 kept, with a long name | 130 / 39 / 67 | 166 / 38 / 82 | 168 / 44 / 89 |
| W27 nothing open | 112 / 57 / 85 | 120 / 84 / 128 | 122 / 90 / 135 |
| W31 locked | 119 / 50 / 78 | 111 / 93 / 137 | 112 / 100 / 145 |

W22, W26, W28, W29 and W30 have more than 35 points left on each size. The bold rows are the tightest ones.

**The real T** (run 51500423088): 40 on 40 mm, 53 on 46 mm, 56.5 on 49 mm. So the real rooms are 157, 195 and 200.5, and the table above is the sum from before.
The pages of task A.14, measured with the font files and the real rooms (points needed / points left over; W33 and W42 with the bottom margin of 8, the others without it):

| Page | 40 mm (room 157) | 46 mm (room 195) | 49 mm (room 200.5) |
|---|---|---|---|
| W33 long name + new exercise + warm-up | 155.9 / 1.1 (boxes 40, Done 40) | 190.2 / 4.8 | 193.0 / 7.5 |
| W41 question | 152.2 / 4.8 (text 12, gaps 2, 3, 6, button 36, title 12.8) | 170.8 / 24.2 (text 13) | 173.5 / 27.0 (text 13.2) |
| W42 tip (the same places as W01) | 135.6 / 21.4 | 172.4 / 22.6 | 174.9 / 25.6 |
| W44 nothing open, with the link | 143.4 / 13.6 (with the symbol) | 152.6 / 42.4 (no symbol) | 154.8 / 45.7 (no symbol) |
| W45 rest over, new exercise | 107.8 / 49.2 | 138.4 / 56.6 | 140.4 / 60.1 |

**When a set page does not fit:** the page adds up the real heights of its lines and takes the first step that fits: boxes 50, 46, 42, 40 high with the numbers at most 32, 30, 28, 26; then Done 44 -> 40. The gap over Done is never less than 4 and the bottom margin stays 8. The countdown stays 46.

**Text size.** Fixed sizes, made for the system's normal size. The text does not follow the member's text size setting. No large-text tests (his hard rule).

**The font.** Manrope, the 4 files of WEAR `src/main/res/font`. Trap: all four files carry the same inner name, "Manrope-ExtraLight" [MEASURED], so `Font.custom` and `UIAppFonts` cannot tell
them apart. Load each file by its path: `CGDataProvider(url:)` -> `CGFont` -> `CTFontCreateWithGraphicsFont` -> `Font(ctFont)`. Only the countdown, the numbers in the boxes and the numbers of heart rate and steps get the feature `tnum` = 1 (equal width numbers); all other text has normal numbers, because the long lines on 40 mm need the width.

**One part draws every text: `Words`.** Input: text, size (c), weight, colour, room (width), most lines, smallest size, smallest size for one line, place to break. It measures with `CTLineGetTypographicBounds`:
1. One line, from the size (never under the smallest) down in steps of 0.5 points to the smallest size for one line.
2. Else 2 lines, then 3, up to the most lines, from the size down to the smallest size. It breaks at the given place, else at spaces: the last line never has one word alone when a break with the same number of lines gives it two words or more, and of all such breaks the longest line is the shortest one.
3. Nothing fits: it draws at the smallest size and marks the text as cut.
Each line is its own `Text` with `.fixedSize()`. So the system never writes "…" by itself. Smallest size: 12 points = Apple's minimum [SRC 5]; only "Previous workout ..." and the tip in its place may go down to 10.5. In the tables, "12" = 12 real points on the watch, on all sizes.

**Words that do not fit** (all measured with the font file):

| Words | At 12 points | Room on 40 mm | What we do |
|---|---|---|---|
| "Previous workout 62.5 kg × 8" (pounds: "137.5 lb × 10") | 158 (163) | 153, rest screen 150 | One line; the only text that may go down to 10.5 points. It shows at 10.9 on the 40 mm watch, 12 or more on all others. It is still larger than on his Android watch |
| "Next: set 3 of 4, 62.5 kg × 8 ›" | 162 | 133 with 8 free at both sides | Two lines on 40 mm, broken after the comma; one line of 13 on 46 mm |
| "Check strap" | 69 | 62 beside "6,420" | Two lines of 12 on 40 mm; they reach 6 points up over the number's box |
| "New exercise" with the pill "Warm-up 1 of 2" | 180 with the pill | 153 | Two rows on 40 mm |
| "Tap a box, turn the crown" | 166 | 153 | One line in the place of "Previous": 145 wide at 12 on 40 mm, 14 on 46 mm. (24 Dec: "a box" in place of "a number", which needed 10.5 points on 40 mm.) |

## 4. The look of each screen (c)

Colours, bright: text `#FFFFFF`, grey `#A0A0A0`, accent `#F26B2A` (or the gym's colour, `settings.accent`), box `#161616` with a line `#4A4A4A` 1c, picked box `#2A1A12` with an
accent line 2c, button `#1C1C1C`, track `#242424`, black background.
Side margin 6 (8 on screens with the edge line, 10 on message pages). Bottom margin 8 (14 with the edge line). M / SB / B / XB = Medium, SemiBold, Bold, ExtraBold.

**Top left heart rate** (set, effort, "Not saved"): starts at x 22, its middle at T × `barCentre` (0.5 at first; task A.11 sets it one time): `heart.fill` 11 accent, gap 4, number 15 B white. "Check strap" / "Reading…" 12 SB grey.

**Next set**, from the top down
| Part | Look |
|---|---|
| Exercise name | 2 under T; 19 XB white; one line down to 15 (never under 12), else two lines at 16; most 2 lines |
| Set line | gap 2; 14 SB grey: "Set 2 of 4", "Set 3 of 3 · drop". A warm-up: "Warm-up 1 of 2" 14 B white in a pill, grey line 1, side space 7, 2 more above and below |
| "New exercise" | In front of the set line, 14 B accent, then " · " grey; before the pill a gap of 6. The whole row has one size, from 14 down to 12 points; when it does not fit at 12, two rows at 14 (never under 12 points) with a gap of 2. The row with the pill stops 4 before the crown line, and as much at the left |
| Third line | gap 2; 14, its box stays there also when it is empty. The first that is true: "Log this set on your phone" (a row with no box and `open` true) SB accent; the missing words ("Set weight and reps first") SB accent; "Turn the crown" SB accent after a tap or a turn; the tip "Tap a box, turn the crown" 13 SB white, down to 10.5, in the height of "Previous", so nothing moves; else "Previous workout ..." M grey, down to 10.5 |
| Boxes | gap 4; 50 high (46, 42 or 40 when the lines above need the room, section 3), corner 17, side space 9, at least 52 wide; number 32 XB white (28 when longer than 4 characters), unit 14 B grey; "×" 19 SB grey with 5 at each side. When both boxes are wider than the room, both numbers get smaller together, 1 step at a time, down to 22. The box that the crown would change (`outlined`) has the picked look, also before any tap |
| Timed or distance set | In place of the boxes, in the same height: "Goal" 13 M grey, and under it "45 s" 26 XB white; only "—" when it has no time or distance yet |
| Done | At least 4 under the boxes; 176 × 44 pill (40 high only in the last step of section 3) at the bottom margin; accent, `checkmark` 20 B black. Grey (cannot log): `#1C1C1C`, mark `#6A6A6A` |
| Crown line | Right edge, 3 wide, 40 long, middle at 36% of the height, 1.5 from the edge; accent at 40%, full after a tap or a turn; none on a timed set |

**How hard was it?** Edge line, grey `#7A7A7A` 2, empties in 4 seconds. From the top: 2 under T "62.5 kg × 8" 14 SB grey; gap 1; "How hard was it?" 18 XB; gap 4; 2 rows of 4 buttons, each 44 × 38, corner 15, 3 between them both ways, number 17 B:
6, 6.5, 7, 7.5 / 8, 8.5, 9, 10; gap 3; "6 easy · 10 max" 13 SB grey; at least 4; "Skip" 84 × 34 pill, 14 B, at the bottom margin.

**Rest**
| Part | Look |
|---|---|
| Edge line | 5 wide, its middle 4.5 from the edge, corner 0.26 × width. It starts at the right edge 6 under T, runs down, along the bottom, up the left side and ends in the middle of the top edge. Track `#242424`, accent for the part of the rest that is left; it empties toward its start |
| Exercise name | The exercise of the NEXT set (its `title`), as on Android; Previous is the `last` of the same set. A row of 26 straight under T, so nothing moves when the pill comes; 17 B white, one line, in its middle. For 2 seconds after the answer "saved": a pill, 26 high, `checkmark` 13 accent + "Saved" 14 B. For 2 seconds after the set left with the phone not near (`phoneNear` false): the same pill with "Saved on your watch" |
| Countdown | gap 1; 46 XB white, equal width numbers; 35 for "10:00" and longer, in the same height of 46 |
| -15s, +15s | Circles of 40 at x 31 and 177, on the middle of the countdown, `#1C1C1C`, 13 SB `#D0D0D0`; tap area 46 × 62 |
| Previous | gap 3; 14 M grey, down to 10.5 |
| The orange line | gap 3; 15 B accent with " ›", one line down to 12 when 8 real points stay free to the edge line at both sides, else 2 lines broken after ", ". The dim page has the size and the break of the bright one. White while a finger is on it. Tap area: full width, 8 more above and below, never over -15s / +15s or the numbers. It works from 1 second after it first shows |
| Heart rate, steps | At the bottom margin, at least 4 under the orange line, middles at 62 and 146, each 84 wide: number 23 B white, 1 under it a mark 11 and "bpm" / "steps" 13 M grey. One alone: middle 104. "Check strap", "Reading…" 14 SB grey in place of the number, 12 from the steps and 4 from the edge line; when one line has no room: two lines of 12 real points that stand on the bottom of the number's box |

All sets done while a rest runs (as on Android since 24 Dec 2026): the name row says "All sets done", "Tap Finish on your phone" 14 SB grey stands in place of Previous, then "End rest ›". "Add an exercise on your phone." can take 2 lines there, under the workout's name.
The orange line follows the words of `WatchCopy.restLine` [CODE]: the next set with numbers; without numbers "Next: warm-up", "Next: final set", "Next: set 1 of 3"; else "End rest". On Apple Watch the next row is always known at once, so the wait of 3 seconds is not needed.

**Rest over:** full accent, black text, edge line black 2 that empties in 5 seconds. "Rest over" 34 XB; gap 4; the name of the next exercise, only when it is another one, 17 B, most 2 lines; "Next: set 3 of 4" 16 B (the words of `WatchWords.nextPlace`, the same as in the orange line); gap 2; the numbers 30 XB, or 26 when longer than 10 characters; gap 4; Previous 14 SB, down to 10.5. When no set is left, the words of W26 stand in place of all these: 16 B, most 3 lines. All in the middle of the room under T; the page goes up from there only as far as Previous needs to stay 4 away from the round corner of the edge line. This order waits for his yes on both watches.

**Message page** (one part for all the pages below): symbol 26 (grey; `iphone.slash` for "Not saved" and "Phone not connected", `iphone` for "Start a workout ...", `lock.fill`, `checkmark` accent), left out when the text needs more than 3 lines in all, or when the page does not fit with it and 8 free above and below; gap 4; title 19 XB, one line down to 15, else 2 lines; gap 3; text 15 M
grey, most 5 lines, one size on all these pages (never under 12 real points, never smaller for a longer text); gap 6; "OK" 100 × 40 pill where the table says so. Middle of the room under T. The locked page: one block for each sentence, gap 3 between them, no symbol when they need more than 3 lines together (on 40 mm it is 6 lines).

| Picture | Title | Text | OK button |
|---|---|---|---|
| W22 | Not saved | Log this set on your phone: 62.5 kg × 8 | Yes |
| W23 | Not saved | This workout is no longer on your phone. Your set was 62.5 kg × 8. | Yes |
| W24 | Already logged | You logged this set on your phone. It stays at 60 kg × 8. | Yes |
| W25 | Set waiting on phone | You finished this workout. Open your phone to add Bench Press, set 3. | Yes |
| (part B) | Set not added | You deleted this set on your phone. Open your phone to add it back. | Yes |
| (part B) | Weight needed | This set needs a weight. Add it on your phone. | Yes |
| (part B) | 3 sets not saved | the page for more sets, section 8, with no symbol | Yes |
| W26 | the workout's name | All sets done. Tap Finish on your phone. / Add an exercise on your phone. | No |
| W27 | Start a workout on your phone | Open MettleUp on your phone. Your rest timer shows up here. | No |
| W28 | Phone not connected | Keep your phone near you with Bluetooth on. | No |
| W29 | Update your phone app | Your sets are safe on your watch. Update MettleUp on your iPhone to send them. | Yes |
| W30 | Workout saved | Well done. See the details on your phone. | No |
| W31 | the title the phone sends | the text the phone sends, one block for each sentence, most 4 | No |

W22, W26 to W28 and W30: the words of `WatchCopy` (W22 also gives the numbers). W23, W24, W25, W29, the three pages marked "part B" and section 8: the member-words skill made them plainer than the first plan of `apple-watch-foundation`, design.md section 3 (24 Dec 2026, with Gemini): "Saved" stands only for a set that is in the workout, and each page says what he can do. "Saved on your watch" stays.

**The link on a message page** (W44): under the text, gap 6, a dark button like "OK": "Turn on heart rate and steps" 14 B white, 40 high, corner 20, as wide as its words + 28; one line down to 12, else two lines and 44 high. No arrow. With this button the text over it is only "Your rest timer shows up here.": the title says already to start on the phone.

**The question** (W41): title "Heart rate and steps" 19 XB, down to 15; gap 4; "See both while you rest. Apple will ask you next."; gap 8; "While you train, MettleUp stops other workout apps."; gap 10 (shorter words and wider gaps since 25 Dec 2026: the page had 7 lines of text on 40 mm); one button "Continue", 176 × 40, corner 20, 16 B black on the accent. Both texts are M grey and have one size: the largest from 15 down to 12 real points that leaves 8 free under the button. When 12 is still too large (40 mm): the gaps 2, 3, 6; then the button 36 high; then 6 free under the button and the title smaller, down to 15. In the middle of the room; when it is short, the free room goes under the button first.

**The news** (W43): title 19 XB, down to 15; gap 5; two texts 14 M grey, 5 between them, both in one size; gap 8; "Got it" 110 × 40, accent. "See your heart rate and steps while you rest." / "Phone away? Your sets are sent later."

## 4a. The calm look (24 Dec 2026; counts before section 4 for the 5 key screens)

He said the first look is "way too crammed up" (proposal.md). Read before the new code: the skills `impeccable` (distill, layout, ios, craft-floor), `ui-ux-pro-max` and `frontend-design`, the `design` topic of the claude-artifacts guide, and Apple's pages (watchOS, layout, typography, workouts, Digital Crown, buttons; WWDC23 talk 10138). Not read: Hevy's watch page (it refuses, 403).

**The 5 rules**
1. One job for a page, and one hero: its size is at least 1.7 times the next text. (Apple: "single-screen", a gesture or two; impeccable layout: the squint test.)
2. At most three groups. Inside a group 2; the free height goes in equal parts between the groups, never less than 8. (impeccable layout: tight and generous; ui-ux-pro-max: whitespace-balance.)
3. All blocks begin and end on the same two lines, 12 from the edge; the words stand in the middle. (impeccable distill: one alignment; Apple: the main button has the full width.)
4. A line of words must earn its place. What the shape says, no words say. (impeccable distill; his words about "set x of x".)
5. Orange is for the thing to do. All other parts are white, grey or a dark block. (impeccable distill: one or two colours; Apple: at most two strong buttons.)

The picture job checks rules 1 and 2 by machine (`calm` in `scripts/ci/watch_pictures.py`): at most 5 lines of words under the clock, and at least 2 clear spaces of 6 on a page with 3 lines or more. It calls 34 of the 41 old pages too much on 46 mm, 35 on 40 mm.

**What each page is now (c)**
| Page | From the top down |
|---|---|
| Next set | Name 20 XB (two lines 16). Only when true: "New exercise" accent, "Warm-up" or "Drop set" white, 15 B, in one line. "Previous workout ..." 14 M grey. Then two equal boxes, 89 wide, 6 between: number 36 XB, under it "kg" and "reps" 13 grey; only the box of the crown has a line. Then Done 184 × 46. The steps when lines need room: 62/36/46, 58/34/44, 54/32/44, 50/30/42, 46/28/40 (box, number, Done) |
| Rest A | Name 17 B in a row of 26; countdown 48 with −15s and +15s beside it. Then "Next: 62.5 kg × 8 ›" 20 B accent, and "Previous workout ..." 14 grey under it. Then one row: heart and 132 left, steps and 6,420 right, 20 B, symbol 14 |
| Rest B | Name; countdown 72 from side to side; "Next: ..." ; in the bottom corners −15s and +15s with the heart rate between them. Two dots at the right. The second page: the countdown small at the top left, "Previous workout" with 60 kg × 8 at 30, "Steps" with 6,420 at 30 |
| Rest over | "Rest over" 24 XB; gap 8; the next numbers 36 XB, the largest words; gap 6; "Previous workout ..." 14 SB. Another exercise: its name 18 B over the numbers. A warm-up or drop set: that word 16 B over the numbers. The black edge line at 40% |
| How hard was it? | The question 20 XB with "20 kg × 15" 14 grey under it. Then 8 buttons 43 × 46, number 20 B, from dark grey (6) to deep orange (10); "easy" stands in the 6 and "max" in the 10. Then "Skip" as plain words, tap area 120 × 26 |

**What left, and why:** "Set 2 of 4", "set 3 of 4" and "final set" (his words). The words "bpm" and "steps" under the numbers (the symbols say it; VoiceOver still says the words). The line "6 easy · 10 max" (its words stand in the buttons). The line around the box that is not picked, the "×" between the boxes, the pill around "Warm-up", the plate of "Skip". The orange crown line shows only after a tap on a box. Option B with a second clock of our own.
**Repair round after the first pictures (run 51534128512; two critics, pictures-review.md; counts before the table above).** Sizes in c unless "pt" (real points).
- All pages: Done at least 38 pt high; "kg" and "reps" 3 up from the line of their box; "Previous workout ..." and the units in a lighter grey (B0B0B0).
- How hard was it?: 6 pt between the buttons, each at least 37 pt high, one dark grey for all (an orange 10 looked already chosen); the tap area of "Skip" goes down to the edge; the heart rate stands 34 from the left, clear of the edge line.
- Rest A: countdown 45, so −15s and +15s stand 9 from it. Rest B: countdown 66 with the two dots beside it, equal space over and under "Next: ...", the two buttons at least 38 pt, small countdown of the second page 38 from the left.
- Rest over: "Rest over" 20, so the numbers (36) are 1.8 times as large.
- **Two versions, he picks one.** A: nothing moves. B (my pick): three things move, none is lost for good. (1) On the first set of an exercise "New exercise" stands at the top left, in the place of the heart rate; the heart rate is back on the rest page and on the next set. (2) "Warm-up" or "Drop set" stands in Done beside the tick. (3) For the 4 seconds of the question the set ("20 kg × 15") stands at the top left in the place of the heart rate, and "6 easy · 10 max" stands under the question. So each set page has the same three groups, also with a long name. `SetFace.moved`, `EffortFace.moved`; pictures W47 to W49. After his pick the other version leaves the code.
- Look B, still to do in part B when he picks it: "Reading…" and "Check strap" have less room between the two larger buttons.
- Not taken from the critics, and why: "New exercise" stays (it is not mine to remove); the line on Rest over stays (it shows the 5 seconds until the page goes); the arrow after "Next" stays (a tap there ends the rest).
- The machine check `calm` learned two things that it missed: four lines on one heap, and two buttons nearer than 5.5 pt.
**Second repair round (run 51566415937; two new critics; counts before all above).** Both critics pick B on every page. Both would refuse A on two pages: the long name with a warm-up (four lines on one heap) and rest A. So the repairs are for B; the parts that A shares change with it. Sizes in c unless "pt".
- Set page: the boxes start at 66 (62 before), so the number has 9 pt over it; the number and its unit stand 1.5 over the middle (3 before). One grey for all blocks: 2A2A2A (1C1C1C before), so they show in bright light.
- "Previous workout ..." is at least 12 pt. When it is too wide for that (only the small watch), the unit goes: "Previous workout 20 × 15"; "kg" stands in the box beside it. It is never wider than the boxes. `Words.previous`, `WatchWords.withoutUnit`. "24 kg" with no reps keeps its unit.
- Rest B: the heart rate stands at the top left, at its place of the set page. Between the two buttons it looked like a number that they change. The two buttons are wide now (63 × 38 pt on 40 mm, 80 × 44 on 46 mm), text 17. The countdown takes the first of 66, 60, 56, 50, 44, 38 that leaves 15 free: one third of it over "Next: ...", two thirds under it. So a long name, a warm-up that comes next or "Tap Finish on your phone" makes the countdown smaller, never the gaps. The tap area of "Next: ..." grows up over the countdown (22) and ends 3 under the words.
- Rest B, second page: "Rest 1:23" in place of "1:23": beside Apple's clock two times alone look like two clocks.
- Rest B on the dim screen has its own places, with no buttons. The second page shows the first one there, because Apple writes the countdown only on it.
- A long name on the rest page: two lines of 14 (12 pt on the small watch).
- Rest over before another exercise: "Rest over" 16, the name 18.
- How hard was it?: each button takes half of the gap for the finger (37 × 43 pt on 40 mm); "Skip" white.
- The words on the line of Apple's clock go up by 1.
- The machine learned two checks (`small`): words under 11.4 pt, and "Next: ..." nearer than 7.5 pt to a button under it.
- Not taken, and why: "New exercise" stays orange (it says: go to another machine, so it is a thing to do); the line on Rest over stays (it runs down for 5 seconds); no count of lines for the eight numbers (both critics say the check is too strict there; the find stays in the report).
- To say to him in its own sentence: in B the heart rate is away on the first set of an exercise and for the 4 seconds of "How hard was it?"; the steps and the previous numbers stand on the second page of the rest.
**Third repair round (run 51576118822; two new critics, version B only; counts before all above).** The five key pages have 7 to 9 out of 10. Two rare states of the rest page did not hold: they had more words, and the countdown paid for them. The rule now: **the rest page has one line for the name, one orange line, one row of buttons; words go, the countdown stays.** Sizes in c unless "pt".
- All sets done: "All sets done", the large countdown, "End rest ›", the two buttons. "Tap Finish on your phone" stands on the second page (20 B, over the steps) and, as before, on the page that comes when the rest ends (W26).
- A warm-up comes next: "Next: 137.5 lb × 10 ›" in one line, without "warm-up". Done of the set page says "Warm-up". Only when the warm-up has no numbers yet the line says "Next: warm-up". This is the one place where the words differ from the Android watch.
- Another exercise comes next: its name stands in the accent, extra bold (`RestFace.isNew`): go there. A screen reader says "New exercise: Incline Dumbbell Press". Both critics wanted the words "New exercise" at the top left in place of the heart rate. Not taken: on the small watch the edge line starts the words at 30 pt, so they would end 3 pt before "20:48"; and the heart rate in the rest is his own wish.
- "Reading…" and "Check strap": an empty grey heart, because a full orange one says that a pulse is read. Where the room is short (40 mm with the edge line) the heart goes. All words on the line of the clock end at least 8 pt before its widest time ("20:48", 3.9 times as wide as high): `Screen.roomBeforeClock`. So "137.5 lb × 12" on "How hard was it?" loses its unit on the small watch.
- Second page: "Rest 1:23" white. It is not a thing to do.
- Set page: 11 between the groups (8 before), so with a long name the boxes are lower and more air stands over Done. The previous line may be 2 wider than the boxes at both sides.
- Rest over: the page stands 12 over the middle.
- The machine learned one check: words nearer than 7.5 pt to the widest time of Apple's clock.
- Not taken, and why: "End rest" on the second page (a tap on "Next: ... ›" ends the rest, on both watches; my brief named a button that never was there); the heart at one place on all pages (the edge line goes round that corner on the rest page); a new tap area for "Next: ..." (it goes up already, and ends 3 under the words).
**"Saved" when no rest comes (part B).** With rest "Off", and before a drop set, no rest page comes after Done. "Set 2 of 4" was the only thing that changed then, so two equal sets would look the same. So for 2 seconds after Done the line of "Previous workout ..." on the new set page says `checkmark` 12 accent + "Saved" 14 B white (the phone has the set) or "Saved on your watch" (the phone is not near), in the same height, so nothing moves. Then "Previous workout ..." comes back. After "Not saved" it never shows. With a rest, the pill of the rest page says it, as before. The Android watch does the same (R-1177).
**What stays by his yes:** previous, next, heart rate, steps, the exercise name, −15s and +15s, "Previous workout" in full (item 11, 29 Nov 2026).
**Apple's clock** stands at 0.388 of T on the 40 mm watch and in the middle on the others (run 51500423088): the heart rate now stands on its line on all.

## 4b. Round 3: he refused version B (24 Dec 2026, about 17:40; counts before 4a and 4)
Section 4a stays as history. No page of look B is repaired or built further. The new drafts come from the main manager with a place and a size for each thing; this change builds exactly those numbers.

**His words (main chat, exact):**
- Next set: "The older design for next set was actually good... It is centralized, symmetrical. The size of the weight and rep is also good enough. The new one is atrocious because it's just too much in the face... I'll go with the old one. Just push the boxes down a little bit so there is a bit of spacing... give a little bit space after bench press, and then give a little bit space above the weight and reps boxes, so it's a bit more spacious."
- New exercise, warm-up: "the size of the weight and rep squares has just become too big... the new exercise title can actually go back in the main screen. The heart rate can go back up. We can decrease the size of kg and reps and then make it a bit symmetrical... Like there's a lot of space above and not down."
- Long name: "everything is just too big, especially the weight and the reps boxes and the warm-up ticks."
- Rest: "the +15 and -15 pills are touching the outer line, that is the rest timer line... there's so much space above the exercise name. If we decreased the size of these elements, especially the time, we could fit in, you know, heart rate and steps on the same screen as well. So I would like you to try that once. But if you still think the screen size on Apple Watch is not that big enough... then okay, I'm good with your implementation."
- Rest over: "why you're leaving so much space above. Can it not be centralized and symmetrical?"
- How hard was it?: "kind of okay. I just see that you removed some of the information... You could still push things to like centralize them, like keep the spacing and the padding kind of equal top and bottom."
- Still true: "too crammed up" (10:42) and no "Set x of x" on any watch page.

**What each page must do now, measured by the check `balance` in `scripts/ci/watch_pictures.py`:**
| Rule | Measure |
|---|---|
| Equal air | The free space from the end of Apple's clock digits (20.5 points on 40 mm, 31.5 on 46 mm; on "Rest over" from the edge of the glass, because its top left is empty) to the first letters, and from the last thing to the edge or the rest line: at most 4 points apart. Left and right the same |
| Quiet sizes | The boxes are not higher than on the first page (50 c) and their number not larger than 32 c |
| Air in steps | The space between two groups is at least 1.5 times the space in a group; the goal is 2 times |
| Free of the ring | 6 points between the rest line and each pill, button and word, also in the round corners |
| Same places | Heart rate at the top left, clock at the top right, on each page of a set or a rest |
| Nothing goes | What the first pages show stays, but "Set x of y"; a thing that goes needs a line to him |

**Why he saw "a lot of space above":** each page began under the band T (40 / 53 points), but the clock digits end at 20.5 / 31.5. Words may stand higher than T; things to tap stay under it.
**Why nobody saw it before him:** the rules of 4a said "fewer" and "bigger", the critics looked for "crammed", and no check measured the free space. Proof of the new check: it refuses the first pages and B on both sizes, for his reasons.

**What is built (task A.18; the numbers: `D:/Brain/Handoffs/2026-12-23-new-setup/apple-watch-round-3/LAYOUT.md`, judged by the main manager on 24 Dec 2026, 18:05).**
One look. Look A and look B left the code: `SetFace.moved`, `EffortFace.moved`, `RestFace.look`, `RestFace.isNew` and the second rest page are gone; git keeps them (bf18b1251).
- **`SCREENS/InkColumn.swift`** puts the rows of a page under each other by their letters, not by their line boxes (cap height 0.72 of the size, half of the depth of a "p" 0.12), and gives the free height in two equal parts over and under. With the edge line the page ends in the middle between the inner side of the line and the glass. So each page keeps equal air also when a line comes or goes. Compared with 20 drafts before the first build: 18 the same within 0.55 points, 2 test pages within 1.4.
- **Two sets of numbers**, `Screen.pick(large, small)`: 46 mm and 40 mm, in real points. 45 and 49 mm take the large ones, 41, 42 and 44 mm the small ones; their free height goes over and under. Each needs its own picture before a release.

| Page | Rows from the top down (46 / 40 mm); gaps from letters to letters |
|---|---|
| Next set | Name 19 / 15 XB; 11 / 9; "Previous workout ..." 14 / 12 M; 24 / 20; the boxes 50 / 39 high with number 32 c, unit beside it, "×" between them; 24 / 20; Done 176 c × 44 / 35. All gaps on a page with one label line more: 9.5, 8, 18, 18 / 7.5, 6, 15, 15 |
| New exercise, warm-up | Under the name one line 14 / 12 B: "New exercise" accent, "·", "Warm-up" or "Drop set" white; only what is true |
| Long name with both | Name two lines 16 / 12.5; gaps 9.5, 7, 16, 16 / 7, 5, 13, 13; boxes 44 / 33, number at most 28 c, Done 42 / 34 |
| Rest | Name 17 / 14 B (two lines 15 / 12); 13 / 9; −15s and +15s (13, white) in circles of 38 / 34, 14 / 12 from the side, countdown 42 / 28 XB between them (10:00 and more 32 / 22); 24 / 18; "Next: ... ›" 16 / 14 B accent; 10.5 / 8.5; previous 14 / 12 M; 24 / 18; the steps in one line 14 / 12. The heart rate at the top left |
| Rest over | "Rest over" 24 / 19 XB; 26 / 21; "Next" 15 / 12.5 B, or the name of another exercise 15 / 12 B; 12.2 / 9.8 (13 / 10 under a name); the numbers 32 / 25 XB; 13 / 11; previous 14 / 12 SB. "Warm-up" or "Drop set" stands in the place of "Next", and under the name of another exercise |
| How hard was it? | "20 kg × 15" 14 / 12 SB; 7 / 5; the question 18 / 14.5 XB; 12 / 7; nine buttons in two equally wide lines, 5 on top (6 to 8) and 4 under them (8.5 to 10: the numbers he taps most get the wide buttons), 5.6 between them, 38 / 34 high: 31.8 and 41.2 wide / 23.3 and 30.5 wide, number 17 / 12.5 B in one size; 6 / 4; "6 easy · 10 max" 13 / 12 SB; 12 / 7; Skip 84 × 32 / 66 × 28. The page stands 1.7 / 1.4 over the middle. The sums stand under this table |

**The sums of "How hard was it?" with nine numbers (25 Dec 2026, B.24), in real points, letters to letters.** Made with our font file and the checks of `scripts/ci/watch_pictures.py` on a drawn page; no find on 40 and 46 mm. The real pictures (W12, W59, D12) are still to come.
- 40 mm (162 × 197): from the clock digits (20.5) to the middle between the edge line and the glass (194.9) = 174.4. Rows: 10.1 + 4 + 10.4 + 7 + (34 + 5.6 + 34) + 4 + 10.1 + 7 + 28 = 154.2 (since B.26; before it, buttons 38 and Skip 24: 158.2). Free: 8.7 over the page, 8.2 from Skip to the edge line. Width: 162 − 2 × 11.65 = 138.7; five buttons (138.7 − 4 × 5.6) / 5 = 23.3, with half of the gaps 28.9 × 39.6 for the finger; the four of 8.5 to 10 are 30.5, for the finger 36.1 × 39.6. "6.5" and "9.5" are 18.9 and 18.8 wide, room 19.3.
- 46 mm (208 × 248): 31.5 to 245.3 = 213.7. Rows: 11.8 + 7 + 13 + 12 + 81.6 + 6 + 10.9 + 12 + 32 = 186.2. Free: 12.1 and 11.2. Width: 208 − 2 × 13.2 = 181.6; five buttons 31.8, for the finger 37.4 × 43.6. "9.5" is 25.6 wide, room 27.8.
- The other sizes, with an assumed end of the clock digits: free over and under on 41 mm 12.3 / 11.5, 42 mm 15.8 / 14.7, 44 mm 16.3 / 15.3, 45 mm 9.4 / 8.7, 49 mm 16 / 15.1. The tightest number stands on 45 mm: "6.5" 25.7 in 26.

- **The edge line is a "U"**: it ends at the left at the height where it begins at the right, so the place of the heart rate is free on each page. On "Rest over" it gets shorter from both ends at the same time (`EdgeEnds.both`): at half time it stood only at the right.
- **A previous line that is too wide** loses "kg" first, then its letters get smaller, never under 10.5 (`Words.previous`). The line "Next: ..." gets smaller first and loses its unit last (`Words.next`).
- **More room for the finger than you see:** −15s and +15s 46 × 56 / 42 × 46, boxes 5 more on each side, Done 5, Skip 6 / 7, "Next" 8 up and 18 down.
- **What Aakash sees that they did not ask for (one line each to them):** the ring no longer goes round the top left corner; "Warm-up 1 of 2" is "Warm-up" and stands under the name; before a warm-up the rest line reads "Warm-up: 20 kg × 10 ›"; on 40 mm the previous line shows "20 × 15" without "kg"; "bpm" under the heart rate goes (a screen reader still says it).
- **After a fresh read of the code (18:20), before the first build:** the dim page keeps the lines and the box sizes of the bright one (`Words.inWeight`), so a name never changes from two lines to one when the wrist goes down; the previous line lets a tap through to "Next"; the countdown stands in the middle of its two buttons by its digits; on 40 mm the pill "Saved on your watch" has no tick, because with it the pill stood 1 point from the ring; the tip says "Tap a box, turn the crown", 12 points on 40 mm in place of 10.5.
- **After the first real pictures (run 51590994971, 82 of 82) and one critic with his words.** The key pages passed the check but "Rest over". Changed, and the table above holds the new numbers: (1) "Rest over" stands in the middle of the whole glass (`InkColumn(wholeGlass:)`): it has nothing at the top left, so its words looked too low under the clock; its previous line has 15.5 / 13 free at each side, as in LAYOUT.md. (2) The boxes are never wider than Done (176 c); with "137.5 lb" they were 188 c. On the long-name page they are 44 / 33 high with 16 / 13 over and under them. (3) "−15s" and "+15s" are white and 13 on both watches; on 40 mm the circle is 34 and the countdown 28 (10:00: 22). (4) The pill "Saved" is 22 / 18 high and 1 / 1.5 higher than the name. (5) "How hard was it?" stands 1.7 / 1 higher. (6) The same fault on the message, news and question pages: they stood in the middle under the band T, so 10 points too low; now in the middle from the clock digits down (`underClock`), with 10 c over a button.
- **What the check says about rare pages, and why it stays:** the longest rest page (long name, 10:00, 137.5 lb) has 6 lines of words, and on 40 mm "Previous workout 137.5 × 10" is 10.5 to 11 points there. The rule stays strict; the find stands in the report.

**The check after this round:** all pages of a set, a rest, "Rest over" and "How hard was it?" are measured (no list of names any more). The gap over the boxes and over Done counts against the largest gap between two NEIGHBOUR lines (name, "New exercise · Warm-up", previous). Four lines on one heap only with a name of two lines and "New exercise · Warm-up". New: on "Rest over" the line at the left and at the right have the same length. The heart rate may be away only on W16, W61 and W63.

## 4c. The live pages (part B) keep round 3 (his yes: "1A 2A", 24 Dec 2026, 20:43)
- **The look is finished.** The approved look = SCREENS, the fonts, `WatchWords.swift`, `LogRules.swift` and `WatchFace.swift` of commit 2953d71c4, and the sheets `apple-watch-round3-46mm.png` and `apple-watch-round3-40mm.png` of run 51607566257. Part B joins them to live numbers. It changes no size, no place, no colour and no word on a page of the two sheets.
- **Words come only from `WatchWords`.** Where sections 1 to 8 still say "Next: set 2 of 3, 60 kg × 8", "Set 2 of 4", "Warm-up 1 of 2" or "final set", that is history. Live: `restLine` ("Next: 60 kg × 8", before a warm-up "Warm-up: 20 kg × 10", without numbers "Next set" or "Next: warm-up", with no set left "End rest") and `kindOfSet` ("Warm-up", "Drop set", ""). No page says which set of how many it is.
- The list of a message page keeps "Bench Press, set 2: 62.5 kg × 8": there he must know which set is missing. It names no total. The second place is W25 with one set: "Open your phone to add Bench Press, set 3." (review of 24 Dec 2026, find 11).
- The steps are decided one time when a rest starts (`RestFace.steps`). Until step 4 `heart` and `steps` are nil on each live page.
- **The rest page with a long name keeps its 6 lines** (W50; the question of 24 Dec, 20:44: can it be 5?). Its lines are the name (2), the countdown, "Next", the previous workout and the steps. Each one is a thing that he asked for, so 5 lines means that one of them goes. The page keeps equal air and touches nothing on both sizes. It stays.
- **Where part B is built:** branch `build/apple-watch-live` = the picture branch joined with the link branch (`build/apple-watch-phone`, R-1166). It does not wait for the landing of the link. **It lands after it:** first the Android watch batch, then `apple-watch-foundation`, then this change as one straight line on the newest main.

## 5. The crown (part B)

Same rules as `LogMath` and `LogFlow` in WEAR `WatchLog.kt` [CODE], written again in Swift in `LINK/LogRules.swift`:
1. Nothing tapped: the crown changes the reps; on a set with weight only, the weight; on a timed set nothing. That box has the orange line from the start.
2. A tapped box stays picked until the other box is tapped, Done is tapped, or the row changes.
3. Weight: one step of `row.step` on the step grid (22 with step 2.5 goes up to 22.5, down to 20), 0 to 2000. Reps: 1 to 999. An empty box starts from 0; reps go to 1.
4. A turn in the first 700 ms after the screen woke changes nothing.
5. One `WKInterfaceDevice.current().play(.click)` for each turn that changed the number shown. None at a limit, after a tap, or when the phone changes it.
6. When the phone changes a number of the same row, that box takes the phone's number; the other box keeps his (`fromPhone`).
7. **An empty set takes the numbers of the set above** (R-1164, the same as the Wear OS app after F510). A new member logs set 1 with 60 kg × 8; set 2 has no numbers of its own. The phone near: its next message brings 60 × 8. The phone away: the watch must do it.
   - `LinkRow` gets one optional field, `from { setKey, w, bare }`, exactly the `PlanFrom` of `livePlan.ts` with its rule `fromAbove` and the words of `setWordsForm` [CODE, branch lab/f378-watch-rest-screen].
   - When the shown row is `open`, has no `w` and no `r`, and a set with the key `from.setKey` of the same exercise and workout stands in the outbox, the boxes open with the numbers of that set. The outbox is enough: once the phone has answered, its message brings the numbers itself.
   - Nothing is taken when the unit of that set is not the unit of the settings now.
   - The words ("60 kg × 8", "60 kg each × 8", "+20 kg × 8", "8 reps with 20 kg assistance") are made from `from.w` when the weight is above 0 or `from.bare` is empty, else from `from.bare`, as in `OfflinePlan.kt`. They are the goal: they stand in the orange line and on "Rest over". The third line of the set page stays empty: it would read like a previous workout.
   - **The taken numbers also count as the numbers that the phone sent.** So when the phone comes back with the same 60 × 8, his 62.5 stays (rule 6).
   - An older phone app sends no `from`: the boxes stay empty, as in W03.
8. **A set with planned numbers follows the set above when that one was done with other numbers** (R-1172, B.21; the same rule as the Android phone with its app closed). 60 kg planned, 62.5 kg done, the phone away: the next set shows 62.5 kg.
   - The row's `from` then also has `carry`: the answers of the app's own rule (`carryFrom` of `livePlan.ts`). The watch only does the short sum `carried` of `OfflinePlan.kt`; it knows nothing of Targets or pyramids.
   - Only a set that waits in the outbox counts. After the phone's answer its own row counts, also when the set was not saved.
   - No `carry` = the row keeps its numbers: a warm-up, a back-off, a number typed on the phone, a hold, and every row of an older phone app. An older watch app ignores the field, because it copies only into empty rows.
   - A drop set follows only a drop set right above it, with numbers or empty.
   - When the phone's numbers come in the place of the taken ones, a box that he changed keeps his number (`fromPhone`); a later change on the phone counts as in rule 6.

The call [SRC 6], on the whole set page:
`.focusable().focused($crownFocus).focusEffectDisabled().digitalCrownRotation(detent: $turn, from: -100_000, through: 100_000, by: 1, sensitivity: .low, isContinuous: false, isHapticFeedbackEnabled: false)`.
`turn` is a `Double` that is never set back. In `.onChange(of: turn)`: `steps = Int(new.rounded()) - Int(old.rounded())`. `crownFocus` is set to true in `onAppear` and when the page comes back from rest. Apple's own click is off, because it would also click at a limit.
How much turn one step needs feels different on a real watch: [NOT KNOWN]; the 2-minute check of step 4 asks it.

## 6. The dim screen

The screen is dim when `@Environment(\.isLuminanceReduced)` is true. SE 2 has no dim screen: it goes dark.
- Black background everywhere. **No orange fill**, also on "Rest over" and on Done.
- Text `#BDBDBD`, grey `#7A7A7A`, accent `#B9592C`, thinner weights (XB and B become Medium, the name SB). Boxes: no fill, no line; the box that he tapped keeps a line `#B9592C` 1. Done: a line `#4A4A4A` 1, mark `#7A7A7A`. Edge line 1.5, no track.
- Not shown: -15s, +15s, " ›", "End rest", the crown line, "Turn the crown". The heart is the outline `heart` and does not move.
- **We draw at most one time a minute,** and two times more: at the end of the rest and 5 seconds after it. So a rest that ends at 10:41:10 shows "Rest over" then, not at 10:42. `TimelineView(.explicit(...))` with the moments of `WatchPages.dimMoments(now:)`: the full minutes up to the end of the rest, the end, the end + 5 seconds. How exactly Apple keeps these moments on a dim screen is [NOT KNOWN].
- **The countdown:** `Text(timerInterval: start...end, countsDown: true, showsHours: false)`, only when start is before end; else "0:00". Apple writes this text itself, also on the dim screen [SRC 7]. So he sees the real counter (L6) and our app draws nothing more. If the seconds count or show as dashes on the
  dim screen of a real watch is [NOT KNOWN]. With the workout session of step 4 the app may also draw one time a second.
- A tap on the dim screen only wakes it: each action does nothing while the screen is dim and in the first 700 ms after it woke.
- Without a workout session Apple keeps an app on the screen for about 2 minutes after the wrist goes down, then shows the watch face [SRC 7]. So in part B a longer rest ends out of sight. Step 4 (workout session and buzz) solves it. That is one more reason why part B alone never goes to members.

## 7. Which page shows (part B)

`LINK/WatchPages.swift` (Foundation only, so its tests run on Linux) holds the engine, the picked box, his numbers, the rest and the times. `page(now:)` gives the first line that is true:

| # | When | Page | Leaves by itself |
|---|---|---|---|
| 1 | The phone sent `lock` | Locked | When the phone takes the lock away |
| 2 | The effort question is open | How hard was it? | After 4 seconds, or when the app stops being active |
| 3 | A notice waits (section 8) | Its message page | No. OK. W22 also when he logs the set on the phone |
| 4 | A set waits with the answer `update`, and he did not tap OK since the app started | W29 | No. OK |
| 5 | A workout is open and a rest runs | Rest | At its end |
| 6 | A workout is open, and the rest ran to its end by itself less than 5 seconds ago | Rest over | After 5 seconds |
| 7 | `engine.shown` gives a row | Next set | No |
| 8 | A workout is open, no row is left | W26 | When a set comes |
| 9 | The news "saved" came less than 4 seconds ago | W30 | After 4 seconds |
| 10 | The watch never heard from the phone, and `phoneNear` is false | W28 | When it hears from the phone |
| 11 | Else | W27 | When a workout starts |

**Phone away during a workout:** no page is in the way. The boxes, Done and the rest go on. That is the job of the link.
**A set that only the phone can log** (a hold with no time, a distance with no number; find 3): while `phoneNear` is false, the watch passes over it when a set that it can log stands behind it. When none stands behind it, or when the phone is near, it shows with "Log this set on your phone". The phone keeps the set open, so nothing is lost. When the phone comes near while he changes numbers on a set behind it, the passed set shows again and the numbers that he did not save go; no logged set is touched.
**No exercise in the workout** (find 9): the phone says it with one optional field, `workout.empty` = true. The watch does not read it out of a sentence.
There is no "exercise done" page: row 7 opens the first set of the next exercise, with "New exercise" by the rule of `LogFlow.named` / `newExercise` [CODE].

**Done.**
- The page gives back what it drew: `done(shown:w:r:now:)` with the workout, the row and the unit of the `SetFace`. A message that comes between drawing and tap cannot move the set to another row.
- Done does nothing in the first second after the set page appeared or its set changed. So the second tap of a double tap on "Skip", on an effort number or on "OK" never logs a set. "Changed" = another set, another unit, or another number that the boxes open with (find 8). His own turn of the crown is no change.
- The effort question takes no tap in its first 500 ms (find 7): "Skip" stands where Done was. 500 and not 1000, because the question is open for only 4 seconds.
- The effort question starts at the time of the tap, never at `set.at`: the engine reads that one a moment later, and a question that starts after "now" would close at once (25 Dec 2026).
- No effort question after a warm-up: `WatchEngine.done` asks only when `row.askEffort` is true and `row.warm` is false.
- No effort question after a set with no box (`wOn` and `rOn` both false: a plank): the phone cannot keep that answer yet (row F511). The Android watch has the same rule since 24 Dec 2026 (R-1170, X8).
- Done is grey, with the words of the third line, when a number is missing, and for a row with no box and `open` true (a hold with no time, a distance with no number).

**The phone is near** = `WCSession.isReachable`. `WatchSession.swift` puts it into `WatchPages.phoneNear` when the session starts and each time Apple says that it changed.
**"Workout saved"** counts from the moment when the watch gets the first message with a new `ended.id` and `how` = "saved", while the message before it held that workout open. It is kept in memory only: after a new start the page does not show.

**The rest** (points 1 to 5, the buttons and the table are the version of 24 Dec 2026, 22:45, after the fresh review `code-review.md`, finds 1, 4, 5 and 6; it replaces the first version, which guessed from the time and from old ends what the phone had heard).

The phone says two things more in `PhoneState`, both optional and both only while a workout is open and no lock is on:
- `restHeard` (text): the id of the newest rest button that the phone has settled (done, or decided that nothing is to do).
- `restOver` (ms): no rest runs, and this is the start of the newest rest that the phone knows is over (`startedAt` of the rest timer, which stays after the end). After a new start of the iPhone app the timer knows nothing, so the field is absent.

No phone app without these fields was ever given out: the link and these pages leave the house together.

1. Two sources: the phone's `rest`, and the watch's own rest, which starts at Done when `row.rest` is above 0. The later `startedAt` counts. When both began less than 1900 ms apart they are the same rest: the phone's end counts. (1900: two rests of the watch never begin closer than 2 seconds, because the rest page and the set page both refuse taps in their first second. So the two clocks may differ by almost 2 seconds.) A rest that began before one that already counted never comes back (the phone's stored message may still hold it).
2. **His button counts more than the phone** for the rest it names, until the phone's newest message has `restHeard` = the id of that button. Then the phone's rest counts and the button is forgotten. A newer rest of the phone also ends it. No clock and no old ends are looked at.
3. A phone message ends the watch's rest only when it says so: no `rest`, and `restOver` is the start of this rest or a later one. "No rest" alone is no proof: the set may be on its way, or the iPhone app has just started again. A message in which that workout is not open any more ends the rest and the button at once: he finished during the rest.
4. The rest ran out by itself when its end passed on the watch, or when the message of point 3 came less than 1 second before its end or after it. Only then "Rest over" shows. When the phone or his tap ended it earlier, the boxes open at once.
5. The own rest, the newest button and the start of the newest rest go into `rest.json` through `LinkStorage`, at Done and at each button. After a new start the rest is there again, and a button that the phone has not heard goes to `askRest` again. A file with a rest that is over counts as empty.
6. **The same set ticked on both sides:** the answer to the set of the own rest is `already` or `differs`, and the message has a `rest`. Then the phone's rest is the rest of that set: the own rest takes its `startedAt`, and its end too when no button waits. A waiting button gets the new `startedAt` and a new id and is asked again. `newestStart` becomes that start.

**-15s, +15s, the orange line** act on the watch at once, but not in the first second after the rest page came: a double tap on an effort number must not change the rest (find 2).
- +15s: the new end = the larger of the end and now, plus 15 seconds. -15s: the end minus 15 seconds, but at least now + 1 second. Start = the smaller of start and new end, so a countdown never has its end before its start. The orange line: the end = now, and the boxes open.
- They go to the phone as one new field of `WatchState`: `restAsk { id, startedAt, endsAt, at }`. `startedAt` = the first start of that rest, `endsAt` = the wanted end, never "15 more", so a repeat changes nothing. `endsAt` not after `at` = he wants no rest any more; the phone decides this by these two numbers of the same clock, never by its own clock (find 5). The watch sends the newest one only, in each message, until point 2 forgets it. It does not stop at the end of the rest: the phone must still hear the orange line.
- The phone looks at it **after the sets of the same message are settled**, because the rest of a set starts only when the set is ticked. "Same" = less than 1900 ms apart. "Known" = the timer's `startedAt`, or the Done time of a ticked set of the open workout, is the same as `startedAt` of the button. The first line that is true counts:

| On the phone | What it does | `restHeard` |
|---|---|---|
| The set of that rest still waits here | Waits | No |
| A rest runs that is the same: he wants no rest, or the wanted end has passed | `skip()` | Yes |
| The same, and the wanted end is still to come | `addSec(difference)` | Yes |
| A newer rest runs | Nothing | Yes |
| No rest runs, and he wants no rest | `skip()`: it also takes back an alert that iOS still holds from before a new start of the app | Yes |
| The wanted end has passed | Nothing | Yes |
| A set was ticked later than that rest began | Nothing: he is further | Yes |
| The rest is known: it ran out here a moment ago, or its set came when its time was already over, or the iPhone app was started again | Starts the same rest again: from `startedAt` to the wanted end | Yes |
| Else | Waits. Looks again at the next message and when a rest starts | No |

"He wants no rest" counts as "the wanted end has passed" in each line below the third one. With no open workout (he finished) no rest starts again: nothing, "Yes".
After each line with "Yes" the phone sends its state again, also when nothing changed. One button = one message: while it changes the timer, no state goes out, so the watch never reads "heard, and that rest is over" before the rest runs again.
- **A rest started again** (`restartRest` in `tickFollowUp.ts`) has the same label and the same Done on its card as after the tick of its set, and it belongs to that set: when he unticks the set, the rest goes.

**When the app stops being active** (wrist down, another app): `scenePhase` is not `.active` -> `WatchPages.leaveScreen(now:)` calls `setEffort(id:rpe: nil)` for the open question. Reason: watchOS may pause the app, and the 4-second timer pauses with it; the set would leave late. It is safe on the disk in every case.

**Which state the pages follow (B.22).** The engine takes a message on Apple's queue; the pages use it a moment later on the main thread. They follow only the state that `received` hands in with the answers of the same message (`WatchPages.seen`), so a page drawn in between drops no button.

**Who draws when.** No page has a clock of its own: it draws only from its face. In part B `WatchRoot.swift` stands around the page: a rest = `TimelineView(.periodic(from: <the end of the rest minus 1 hour>, by: 1))`, so the number changes in step with the end; the effort question and "Rest over" = every 0.25 seconds;
all other pages = at `WatchPages.nextChange(now:)`. Seconds left are rounded up, as `RestText.secondsLeft` does. In part A there is no timeline: `now` is fixed in the sample.

## 8. Notices: a set that was not saved is never forgotten

An answer `noWorkout` or `unreadable` takes the set with its numbers out of the outbox. The page that says so must stay until he has seen it, also after the app ends.
- New `LINK/Notices.swift`: a file `notices.json` through `LinkStorage`. One notice = the set, the kind of answer, the phone's numbers, and for `kept` one of three words: `finished` (that workout is not open any more), `weight` (the set has no weight, and the phone's newest rows still hold it), `removed` (else).
- `WatchEngine.receive` writes the notices for `noWorkout`, `unreadable`, `differs` and `kept` **before** it calls `outbox.answer`. When that write fails, it does not call `outbox.answer`: the set stays, and the phone says its answer again. The id is the key, so a repeat makes no second notice.
- When the disk refuses the set at Done, no notice can be written: W22 stands in memory until OK, and his numbers stay in the boxes.
- `WatchEngine.notices` (oldest first) and `noticeSeen(id:)`, which OK calls. The form of `shown`, `done`, `setEffort`, `receive` and `waitingSets` does not change.
- **W22 goes by itself** when the phone's newest message has the same workout open and no longer holds that row: he logged it there. When the workout closes first, the page stays until OK. All other notices wait for OK.
- **More sets, one page.** Notices of the same workout with the same kind share one page. One set: the words of section 4. More sets: the title and text below, then one line for each set, "Bench Press, set 2: 62.5 kg × 8" (the set's `label` and numbers), 13 M white, down to 12, most 2 lines. The page scrolls with the crown; "OK" stands under the list and closes all of them.

| Kind | Title | Text over the list |
|---|---|---|
| `noWorkout` | 3 sets not saved | This workout is no longer on your phone. These were your sets: |
| `unreadable` | 3 sets not saved | Log these sets on your phone. |
| `kept`, finished | 3 sets waiting on phone | You finished this workout. Open your phone to add these sets. |
| `kept`, removed | 3 sets not added | You deleted these sets on your phone. Open your phone to add them back. |
| `kept`, weight | Weight needed | These sets need a weight. Add it on your phone. |
| `differs` | 3 sets already logged | You logged these sets on your phone. Their numbers stay the same. (the list has the phone's numbers) |

## 9. The picture job (part A)

**Where it stands.** Branch `lab/apple-watch-design`, on top of `try/apple-watch-link`, because `WatchWords`, `LogRules` and `WatchFace` belong to that package: a Linux job compiles them in about 4 minutes, before a Mac is used. The Mac waits only for a green compile. The link's tests run after it; their result stands in the job summary and stops nothing. The branch name starts with `lab/`, because a design board for his yes must name a run of a `lab/` branch. PICS does not stand under `apps/mobile/qa`: a changed tool there starts the whole Android set two times. `targets/watch-pictures` has no `expo-target.config` file, so the app build does not see it.

**A small project of its own.** `PICS/project.yml` makes an Xcode project with XcodeGen 2.49.1 (one pinned file with its checksum). It has the files of SCREENS, the fonts, the 4 LINK files `LinkTypes.swift` (for `LinkRow`; it needs no other file), `WatchWords.swift`, `LogRules.swift` and `WatchFace.swift`, and the sample files.
No iPhone app, no npm, no link, no Apple account. Its id `com.mettleup.watchpictures` exists only in the simulator. The iPhone build alone took 26 minutes [RUN]; this job does not make it.

**Pages without the link.** Each page takes a plain value from `LINK/WatchFace.swift` (words, numbers, `now`). Part A fills it from samples, part B from the engine. So the pictures show the same code that members get.

**Start:** `simctl launch --terminate-running-process <udid> com.mettleup.watchpictures -picture W13-rest`. The app reads the name with `UserDefaults.standard.string(forKey: "picture")`.

**The 53 pictures** (names in `NAMES`; a test compares them with `Samples.swift`). A name keeps its state for ever: the first pages had W01 to W45, look B W46 to W59 (gone).

| Name | Shows |
|---|---|
| W01-next-set | Bench Press, Previous workout 20 kg × 15, 20 kg, 15 (the reps box has the orange line), heart rate 132 |
| W02-weight-picked / W42-tip | The weight box picked, 22.5 kg, "Turn the crown" / the one-time tip in the same place |
| W03-no-numbers | Both boxes "—", "Set weight and reps first", grey Done |
| W04-warm-up / W07-drop-set | "Warm-up" / "Drop set" under the name |
| W05-new-exercise / W06-new-exercise-warm-up | Incline Dumbbell Press, "New exercise" / Squat, "New exercise · Warm-up" |
| W08-timed-set / W32-hold-no-time | Plank, "Goal" and "45 s", no boxes / "—", "Log this set on your phone", grey Done |
| W09-weight-only / W10-reps-only | One box, picked |
| W11-long-name-pounds / W33-long-name-new-warm-up | Single Arm Cable Lateral Raise With Rope, 137.5 lb, 10 / the same with "New exercise · Warm-up" |
| W60-pounds-check-strap / W61-first-time | 137.5 lb and "Check strap" / a new exercise with no previous numbers and no heart rate |
| W12-effort / W59-effort-wide-numbers | 20 kg × 15, 3 of 4 seconds left / 137.5 lb × 12, "Check strap", 1 second left |
| W13-rest / W64-rest-half-time | Bench Press, 1:23, Next: 62.5 kg × 8, Previous workout 60 kg × 8, 132, 6,420 steps / 1:00 of 2:00 |
| W15-rest-check-strap / W63-rest-no-heart / W16-rest-no-heart-no-steps | "Check strap" / no heart rate / no heart rate and no steps |
| W17-rest-saved / W18-rest-set-waits | The pill "Saved" / "Saved on your watch" in the place of the name |
| W19-rest-next-no-numbers / W20-rest-all-sets-done | "Next set ›" / "All sets done", "End rest ›", "Tap Finish on your phone" |
| W50-rest-long-name-ten-minutes / W53-rest-warm-up-next | The longest page: long name, 10:00, 137.5 lb × 10, "Reading…" / "Warm-up: 20 kg × 10 ›" |
| W21-rest-over / W65-rest-over-half-time | Next, 62.5 kg × 8, Previous workout 60 kg × 8 / the line at 40% |
| W45, W57 | Rest over before another exercise: Incline Dumbbell Press / the long name with 137.5 lb |
| W66, W67 | Rest over before a warm-up / before the warm-up of another exercise |
| W22 to W31 | The message pages of section 4: -not-saved, -workout-gone, -phone-has-other-numbers, -phone-kept-it, -all-sets-done, -nothing-open, -phone-not-connected, -phone-app-too-old, -workout-saved, -locked |
| D01, D06, D12, D13, D21 | The dim look, with `.environment(\.isLuminanceReduced, true)`. D13 stands in the middle of the rest (1:00 of 2:00): Apple's text with `pauseTime` shows the time that is gone, not the time that is left (0:37 of 2:00 in run 51500423088), and there both are the same |
| W41-question, W43-news, W44-nothing-open-with-link | Three pages for R-1168 (tasks.md A.13) |

Files: `<40mm|46mm|49mm>-<name>.png`. One contact sheet for each size, `sheet-<size>.png`, 7 in a row with the name under each, and `sheet-options.png`: W01 and W13 side by side in all sizes.

**No wrong picture.** The page writes each text and box with its place into one line, `READY <name> <json>`, in `Documents/pictures.log`, after its first layout. `scripts/ci/watch_pictures.py` empties the log before each start, waits for the line with exactly this name (limit 40 seconds, one
second try), then takes pictures until two in a row are the same and the check "ink" passes (most 6). So two equal black pictures from the start of the app never count. Else the picture is not kept and stands in the report as missing.
Nothing moves in a picture: each face has a fixed `now`, and no page has a timeline of its own. Only Apple's clock can change; when the minute turns between two pictures, a third one settles it.

**No cut text: 7 checks for each picture**, written to `report.md`:

| Check | Finds |
|---|---|
| cut | A text that `Words` marked as cut, or wider than its room |
| clash | Two texts or boxes that overlap by more than 1 point (a number in its own box does not count) |
| edge | A text or box nearer than 2 points to the edge of the screen |
| alone | A text of 4 words or more, on 2 lines or more, whose last line is one word |
| clock | A text of ours that touches Apple's clock. The clock = the bright pixels in the top right 45% of the band T that belong to no text of ours. It also prints T and the clock's height and middle. The pages of "Rest over" are left out: their whole page is orange |
| corner | Bright pixels that `simctl io <udid> screenshot --mask=ignored` has and `--mask=black` does not: something is cut by the round corner. When both pictures are always the same, the report says "corner: not proven" |
| ink | A place where a text should stand and the picture is empty |

**The check is tested too:** picture `X01-broken` has one text that is too long and two texts that overlap. The script must report "cut" and "clash" for it, or the job goes red with "the check is blind". X01 is in no contact sheet.
A find in the pictures never makes the job red. It stands in `report.md` and in the job's summary. Each find is then repaired, or explained in one sentence in `report.md`'s copy in this folder (`pictures.md`).

## 10. Cloud time (e unless marked)

| Part of the picture job | Minutes |
|---|---|
| Checkout, XcodeGen, Pillow; the 46 mm watch starts to boot | 2 |
| Build of the watch app (about 15 small files), while the first watch boots | 4 |
| Rest of the first boot | 1 |
| Boot of the 40 mm and the 49 mm watch, 4 each (an iPhone and a watch together took 7 [RUN]) | 8 |
| 127 pictures (42 in 3 sizes, and X01 one time), 6 seconds each | 12 |
| Checks, sheets, upload | 2 |
| **Together** | **29**; 34 when an iPhone must be paired; the job stops at 40 |

**When time gets short.** Order: 46 mm, 40 mm, 49 mm; on each size W13 and W14 first. 34 minutes after the start of the JOB the script takes no new picture and lists what is missing. A watch that is not ready after 6 minutes is left out and named.
No READY line for the first picture of the first size: the script makes an iPhone simulator, pairs it with the watch, starts both and goes on in the same run. A simulator that is not there is made from its device type and the newest watchOS.
Part A: 1 Mac, 1 to 2 rounds = 30 to 60 minutes. Part B: 4 rounds of the watch job (35) + one whole iPhone run (348 [foundation plan]) = about 490. No money: the repo is public.

## 11. Source of truth and refresh

| Data | Truth | Refresh |
|---|---|---|
| Row, numbers, workout | `PhoneState`, minus the sets in the outbox | On each message; from the file at start |
| His changed numbers and the picked box | Memory of the watch app | Gone when the row changes. When the app ends before Done they are gone: the phone's numbers show again |
| Rest | The later of the phone's rest and the watch's own (section 7); the own rest and the newest button in `rest.json` | Each second; the moments of section 6 when dim |
| Notices | `notices.json` on the watch | Until OK; W22 also until the phone has the set |
| Phone near | `WCSession.isReachable` | When Apple says that it changed |
| Heart rate, steps | none before step 4. Part A: sample numbers. Part B: the two places stay empty | none |

Heart rate and steps need HealthKit and a permission: both belong to step 4, `apple-watch-health-and-testflight`.

## 12. Android and iPhone

Android: no change. iPhone: no new screen; the rest timer can be changed from the watch, only in a build with the watch switched on. iPhone has no Live Activity yet (`docs/ios/PARITY.yaml`, "still to do"), only the rest alert; when the Live Activity comes, it follows the same rest timer.

## 13. What stays unproven in the cloud

- The wrist going down during the effort question on a real watch, and that the set leaves at once. **Prove on a real watch.**
- The dim screen: how bright it is, if the seconds count, and if "Rest over" comes at its second.
- The feel of the crown, the clicks, and the buttons under a wet finger. The look on watchOS 11.
- That a person finds the tap on the orange line without help.

## User states

| State | Applies? | Where |
|---|---|---|
| New member, empty boxes | Yes | "a set with no numbers" |
| Phone away, phone app closed, slow link | Yes | "the phone is away" |
| Watch app killed in the middle of a step | Yes | "the app ends while a notice waits", foundation scenarios |
| Plan expired, no MettleUp Plus | Yes | "locked" |
| Signed out | The phone sends "nothing open" | "nothing open" |
| Second phone, new phone | In the link | Foundation scenarios |
| Kilograms and pounds | Yes | W11 |
| No gym, unverified, request pending, paused membership | No: the watch shows only the member's own workout, never gym data | none |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `LinkRow` gets the field `from` | The rows of a member with earlier numbers | still works: the rows of a member with earlier numbers | `LinkTypesTests` with `contract-v1.json` (a row without `from` reads as before; an older watch app ignores it), `phoneState.test.ts` |
| `LinkFrom` gets the field `carry`, now also on rows with numbers (B.21) | The next set when all went as planned; an older app on one side | still works: a set as planned; still works: an older app on one side | `NumbersCarryTests.swift`, `LinkTypesTests.swift`, `numbersCarry.test.ts`, `phoneState.test.ts` |
| `carryFrom` and `fromAbove` of `livePlan.ts` are exported, not changed | The Wear OS app and the Android card | still works: the Wear OS app | `numbersCarry.test.ts`, `NumbersCarryTest.kt` (run again) |
| `WatchState` gets the field `restAsk` | An iPhone app from before this change | still works: an older iPhone app | `LinkTypesTests` with `contract-v1.json` |
| `LinkEngine.swift` writes notices before it takes a set out, and asks no effort after a warm-up | No lost and no double sets | still works: no lost and no double sets | `LinkEngineTests`, `OutboxTests`, `BadConnectionTests` (run again) |
| The phone's rest timer takes the watch's buttons | The rest card and the rest alert on iPhone | still works: the rest card and the rest alert on iPhone | `r720IphoneRestAlert.test.ts`, `phase2RestTimer.test.ts`, `restShift.test.ts` (run again) |
| `restTimerStore` is called, not edited | The Wear OS app and the Android rest card | still works: the Wear OS app | `watchBridge.test.ts`, `restCard.test.ts`, `restDone.test.ts` (run again); no file under `apps/mobile/android/wear` in the change |
| `targets/watch` gets the screens | The iPhone app of a member without a watch | still works: the iPhone app without a watch | `appleWatchSwitch.test.ts`, the switch-off step of `apple-watch.yml` |
| `MettleUpWatchApp.swift` and `WatchSession.swift` of the foundation (test page) | The paired test of the link | still works: the paired test of the link | job `watch` of `apple-watch.yml` |
| Fonts copied from the Wear OS app | none: a copy, the Wear files stay | none: no journey uses the copy | none |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Aakash | The pictures of part A | Say yes, or say what to change |
| Member with an iPhone, with or without an Apple Watch | The same app as before | The same as before |
| Member with Android and Wear OS | The same apps as before | The same as before |
| Owner, staff, trainer, HQ | Nothing new | Nothing new |
| Builder, in a test build with the watch switched on | The working screens on the watch simulator | Everything of section 7 |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Done on the watch, phone near | iPhone app | The ticked row and the rest | Watch link | 2 s |
| Done on the watch, phone away | iPhone app, later | The ticked row at the Done time | Watch link, when both can talk | 10 s after that |
| -15s, +15s, orange line on the watch | iPhone app | The same rest end; the rest alert moves with it | `restAsk` | 2 s |
| Set ticked, or number changed, on the phone | Watch app | The next row, or the new number in its box | Watch link | 2 s |
| Workout finished on the phone | Watch app | "Workout saved" for 4 seconds, then "Start a workout on your phone" | Watch link | 2 s |
| The phone could not save a set | Member, on the watch | A page with the numbers, until OK | The phone's answer | 2 s after the answer |

## Sources (read 24 Dec 2026)

1. https://developer.apple.com/forums/thread/858061 and /thread/682604 ("not possible for third-party apps to hide the time"). Read through the search result; the page itself refused our tool with "too many requests"
2. https://developer.apple.com/forums/thread/796142 ("watchOS 26 system clock collision"), read the same way
3. https://developer.apple.com/videos/play/wwdc2023/10138/ (chapter "Layout": "When you use this placement, the time moves out of the way and centers on screen.")
4. https://raw.githubusercontent.com/actions/runner-images/main/images/macos/macos-26-arm64-Readme.md
5. https://developer.apple.com/design/human-interface-guidelines/typography (watchOS: default 16, minimum 12)
6. https://developer.apple.com/documentation/swiftui/view/digitalcrownrotation(detent:from:through:by:sensitivity:iscontinuous:ishapticfeedbackenabled:onchange:onidle:) (watchOS 9+)
7. https://developer.apple.com/documentation/watchos-apps/designing-your-app-for-the-always-on-state
