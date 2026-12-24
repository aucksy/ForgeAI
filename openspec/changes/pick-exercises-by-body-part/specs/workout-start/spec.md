## ADDED Requirements

### Requirement: Start empty workout (today)
The Workout tab SHALL offer "Start empty workout". It opens a workout at once. The workout gets the exercises of the
member's previous finished empty workout, in their order and with their set counts, and a "Start blank" line that
removes them (R-436, owner 10 Nov 2026). With nothing remembered, the workout opens with no exercises. While a
workout is open, the button is hidden and the Up next card offers Resume.

#### Scenario: still works: start empty workout with a remembered list
- **WHEN** a member who finished an empty workout before taps "Start empty workout"
- **THEN** the workout opens with that workout's exercises and set counts, and the line "We added the exercises from your last empty workout." with "Start blank"

#### Scenario: still works: start empty workout with nothing remembered
- **WHEN** a member who never finished an empty workout taps "Start empty workout"
- **THEN** the workout opens with no exercises and the "+ Add exercise" button

#### Scenario: still works: a workout is already open
- **WHEN** a workout is open and the member opens the Workout tab
- **THEN** the Up next card shows Resume, and neither "Start empty workout" nor the body-part card shows

### Requirement: Up next card (today)
The Up next card SHALL sit at the top of the Workout tab. With a workout open it offers "Resume workout"; with an edit
open, "Resume editing". A plan follower sees the plan's next day ("Up next: <day>", "Start", "See exercises") or
"Done: <name>" after a workout. A member without a plan who has routines sees a routine picked from all their folders
the same way (Redesign R1). With no plan and no routines the card does not show.

#### Scenario: still works: open workout on top
- **WHEN** a workout is open
- **THEN** "Workout in progress" with "Resume workout" and "Discard workout" shows on top, as today

### Requirement: Body-part card on the Workout tab
The Workout tab SHALL show the body-part card to every member with no workout open, from the very first open after
sign-up (owner, 17 Dec 2026: "to tap directly the body part is actually better"), with no separate first-workout
card. It SHALL sit where "Start empty workout" sits today, above the Routines heading. Its heading SHALL be "Which
body parts do you want to train?" in every state.

#### Scenario: the card sits above the Routines heading
- **WHEN** a member with no workout open opens the Workout tab
- **THEN** the body-part card shows above the Routines heading, with the heading "Which body parts do you want to train?"

### Requirement: Tiles of the full card
The full card SHALL show 6 tiles in this order: Chest, Back, Shoulders, Arms, Legs, Core. Each tile SHALL show the
member's "Body figure" (male or female) with that part's muscles in the app's accent colour (the gym's colour for a
branded gym). Under the tiles SHALL be one row of 2 equal buttons (requirement "Bottom row of the body-part card").

#### Scenario: six tiles in order
- **WHEN** the full card shows
- **THEN** the tiles read Chest, Back, Shoulders, Arms, Legs, Core, each with its body drawing

#### Scenario: new member sees the full card first
- **WHEN** a member with no workouts and no routines opens the Workout tab for the first time after sign-up
- **THEN** the full body-part card shows with the heading "Which body parts do you want to train?", the 6 tiles, the greyed-out button "Next" (disabled until a tile is ticked) and the link "Start empty workout", and no other start card shows

#### Scenario: returning member who picks by body part sees the same full card
- **WHEN** a member without a followed plan, who started fewer than 2 of their previous 3 finished workouts from a routine, opens the Workout tab
- **THEN** the full card with the same heading shows, and no "Up next: <routine>" card shows above it (their routines stay in the Routines section below)

#### Scenario: gym colour reaches the drawings
- **WHEN** a member of a gym with its own colour opens the Workout tab
- **THEN** the lit muscles in the 6 tiles use exactly the gym's accent colour, the same colour as the app's buttons

#### Scenario: female figure
- **WHEN** a member chose the female figure in Profile, "Body figure"
- **THEN** every tile draws the female figure

#### Scenario: light look
- **WHEN** the app shows its light look
- **THEN** the tiles use the light body colours of the Progress body map and stay readable

### Requirement: What sits on top follows how the member starts workouts
The top of the Workout tab SHALL follow what the member does (owner, 17 Dec 2026: "once people have saved their
routines, there has to be a way to then probably make it secondary"). A member "starts from routines" when they
follow a plan, or when at least 2 of their previous 3 finished workouts were started from a routine. It SHALL be
worked out again each time the tab comes into view, from data on the phone only.

#### Scenario: member moves to routines
- **WHEN** a member without a plan started 2 of their previous 3 finished workouts from a routine and opens the Workout tab
- **THEN** "Up next: <routine>" shows on top with "Start" as today, and the slim body-part row shows under it

#### Scenario: member goes back to body parts
- **WHEN** that member then starts 2 workouts in a row from the body-part card and finishes them
- **THEN** the full body-part card is on top again and no "Up next: <routine>" card shows

#### Scenario: one routine workout does not move the card
- **WHEN** a new member saved their first workout as a routine and started their second workout from that routine
- **THEN** the full body-part card stays on top (1 of the previous 3 started from a routine)

#### Scenario: saving a routine does not count as starting from it
- **WHEN** a member finishes a body-part workout and saves it as a routine
- **THEN** that workout still counts as not started from a routine (saving does not link the finished workout)

#### Scenario: member with a trainer plan, not followed
- **WHEN** a gym sent a trainer plan with routines and the member does not follow it
- **THEN** "Up next: <the trainer's day>" stays on top as today, and the slim body-part row shows under it

#### Scenario: member who follows a plan
- **WHEN** a member who follows a plan (a gym's plan or a program) opens the Workout tab
- **THEN** the Up next card shows as today, and the slim body-part row with the "Start empty workout" link shows under it in place of today's "Start empty workout" button

#### Scenario: slim row opens the full card
- **WHEN** a member taps the slim row
- **THEN** the full card opens in place with the 6 tiles, the button and the link, and the down arrow turns to an up arrow; a second tap on the heading row makes it slim again

#### Scenario: still works: a long-time member with many workouts and no routines
- **WHEN** a member with 500 finished empty workouts and no routines opens the Workout tab
- **THEN** the full card shows on top; "Start empty workout" in the card starts the remembered empty workout as today

### Requirement: Slim card for members who start from routines
A member who starts from routines SHALL see the Up next card on top exactly as today, and the body-part card in its
slim size under it: one row with a small body drawing, the line "Pick body parts for a different workout" and a
down arrow, and, while the row is closed, the link "Start empty workout" under it. A tap on the row SHALL open the full card in place, with that line
as its heading and the 2-button bottom row in place of the link. It stays open while the app stays open and is slim again at the next app open.

#### Scenario: slim row with the link
- **WHEN** a member who starts from routines opens the Workout tab
- **THEN** the slim row reads "Pick body parts for a different workout", and it and the "Start empty workout" link show under the Up next card

### Requirement: Full card hides the routine suggestion
Every member who does not start from routines SHALL see the full card on top, and the Up next card SHALL NOT show a
routine ("Up next: <routine>" or "Done: <name>"). It still shows "Resume workout" and "Resume editing" as today.

#### Scenario: no routine suggestion above the full card
- **WHEN** a member without a plan, with saved routines and no routine starts in the previous 3 workouts, opens the Workout tab
- **THEN** the full card is the first start card on the tab and no "Up next: <routine>" card shows

### Requirement: Picking body parts on the card
A tap on a tile SHALL tick it (a check mark and an accent border) and a second tap SHALL untick it. One or more tiles
can be ticked. With no tile ticked, the "Next" button SHALL read "Next" and be greyed out and disabled. With N tiles
ticked, it SHALL read "Next (N)" (spoken "Next, N body parts") and open "Pick exercises" with those parts. Each tap SHALL
give a light tap feel and an at-once visual change. A ticked tile SHALL keep its size (its 1 dp thicker border takes
1 dp of its padding), so nothing under the tiles moves (main chat, 19 Dec 2026).

#### Scenario: one body part
- **WHEN** the member taps "Chest" and then "Next"
- **THEN** "Pick exercises" opens with the Chest section

#### Scenario: several body parts
- **WHEN** the member taps "Chest" and "Arms" and then "Next"
- **THEN** "Pick exercises" opens with a Chest section and an Arms section, in that order

#### Scenario: Next counts the ticks
- **WHEN** the member ticks Chest, then Arms
- **THEN** the button reads "Next (1)", then "Next (2)", and the 2 buttons under the tiles do not move

#### Scenario: untick the only part
- **WHEN** the member taps "Chest" twice
- **THEN** no tile is ticked and "Next" is greyed out and disabled again

### Requirement: Ticks are kept until a workout starts
The ticks SHALL stay while the app stays open, so a member who comes back from "Pick exercises" finds them. They
SHALL clear when a workout starts from "Pick exercises".

#### Scenario: back from the exercises keeps the ticks
- **WHEN** the member goes back from "Pick exercises" to the Workout tab
- **THEN** the same tiles are still ticked and the button reads "Next"

#### Scenario: app killed before a start
- **WHEN** the app is closed and opened again before a workout starts
- **THEN** the card shows with no tile ticked (nothing is lost: no workout had started)

### Requirement: Start empty workout inside the card
The left button "Empty workout" in the card's bottom row, and the link "Start empty workout" under the closed slim row,
SHALL do exactly what today's button does (R-436). The button's spoken name SHALL stay "Start empty workout" and its
test name `body-part-start-empty`, so screen readers and test flows find it by the old words.

#### Scenario: link starts the remembered empty workout
- **WHEN** a member taps "Empty workout" in the card's bottom row or "Start empty workout" under the closed slim row
- **THEN** the workout opens as in "still works: start empty workout with a remembered list"

#### Scenario: still works: test flows that tap Start empty workout
- **WHEN** a test flow on a fresh install taps the words "Start empty workout" on the Workout tab
- **THEN** a workout opens, as before this change

### Requirement: Card states that do not apply
The card SHALL NOT show while a workout is open or while an edit of a past workout is open (the Up next card's
"Resume" or "Resume editing" stays on top as today). Signed-out members, members with no gym and offline members
SHALL see the card like any other member: it needs no network and no account. Members in the demo SHALL see it as
well.

#### Scenario: offline
- **WHEN** a member without a plan opens the Workout tab with no network
- **THEN** the card shows and "Next" opens "Pick exercises" with the exercises from the phone

#### Scenario: second phone or restored backup
- **WHEN** a member restores a backup on a new phone
- **THEN** the card shows in the size their restored workouts give; no tile is ticked

### Requirement: Still works around the card
The rest of the Workout tab SHALL keep working as today: the notices, the gym's workout of the day, the Hevy and
Strong import offer on an empty app, the Routines heading with "New routine" and "Find a plan", folders, routine
cards and their Start buttons, the Easy week notes and the muscle tips.

#### Scenario: still works: gym workout of the day
- **WHEN** the member's gym set a workout of the day
- **THEN** its card shows above the body-part card and starts as today

#### Scenario: still works: import offer on an empty app
- **WHEN** a member with no workouts opens the Workout tab
- **THEN** the "Coming from Hevy or Strong?" offer shows at the bottom of the Workout tab, after the routines, and
  opens the import as today (his yes 18 Dec 2026 after the part A preview: "For my target audience, that card needs
  to go at the bottom after the routines"; when it shows does not change)

#### Scenario: the import offer never sits above the body-part card
- **WHEN** a new member with no workouts opens the Workout tab for the first time
- **THEN** the body-part card is the first card under the notices and the gym's workout of the day, and the "Coming
  from Hevy or Strong?" offer shows only below the routines

#### Scenario: still works: new routine and find a plan
- **WHEN** the member taps "New routine" or "Find a plan" below the card
- **THEN** they open as today

### Requirement: The remembered workout's line
When "Start empty workout" fills the remembered exercises (R-436), the line SHALL read "We added the exercises you did
on <day>." with the weekday ("Monday") for a workout in the 6 days before, else the short date ("3 Nov"). A workout
started from "Pick exercises" SHALL be remembered the same way as an empty workout (owner question 2, pick A).

#### Scenario: after a body-part workout
- **WHEN** a member finished a Chest and Arms workout from "Pick exercises" on Monday and taps "Start empty workout" on Wednesday
- **THEN** the workout opens with those exercises and the line "We added the exercises you did on Monday." with "Start blank"

### Requirement: Short body-part card for members with saved routines
(Owner yes, 19 Dec 2026, his find R-1103 #13: "yes to the short card".) A member who has 1 saved routine of their own or
more, and does not start from routines (2 of the previous 3), SHALL see a short card: the title "Train by body part"
alone on its line, 6 small tiles in 2 rows, the line "Tick one or more body parts, then tap Next.", then the 2-button
bottom row. All 6 tile words SHALL show at the same size at 360 dp and text 1.0 (a 20 dp drawing, 4 dp between tiles
side by side); at a larger text size, where "Shoulders" no longer fits, all 6 words SHALL share one smaller size (1b
proof find, 20 Dec 2026). When the closed "Train by body part" row opens near the screen's bottom, the page SHALL scroll
just enough that the hint and the 2 buttons show (1b proof find, 20 Dec 2026: with 4 routines they fell below the edge). With 1 saved routine or more, the first routine's name and its Start SHALL show without scrolling at his phone
settings (owner, 19 Dec 2026, on the board: "unless the user sees the saved routine, they will not understand the
concept ... if its visible the next time, they will connect the dots"). The Routines section SHALL stay whole (its
heading, routine rows, "See all", New routine and Find a plan, and the folders) and SHALL NOT list a routine twice;
"Train by body part" SHALL NOT sit inside it (owner, 19 Dec 2026: "we are mixing two different journeys here").
DECIDED, plan B (owner, 19 Dec 2026 21:03 IST, relayed by the main chat: "of course B - not sure why there was a need
to ask.. its the plan we finalized"): with 1 saved routine, "Train by body part" SHALL show as the one closed row ON
TOP (his order kept), then the whole Routines section. With 2 or more, the whole Routines section first, then the
closed row. In both, the section is: the heading "Routines" with its link ("See all N" with 4 or more, "See folders"
with 1 to 3, "Show less" after a tap; words checked by member-words and Gemini, 19 Dec 2026), the routines as short
rows with "Start" (at most 3), then New routine and Find a plan. The folders show only after the link is tapped, and
then the short rows hide, so no routine shows twice.

(Owner direction, 19 Dec 2026, his words relayed by the main chat; BUILT after his yes "Yes, merge it", 19 Dec 2026
20:02 IST, on the real pictures: "If there is at least more than one routine, not just one, but more than one, then we keep the routines
at the top, but the routines will not be expanded. They will be collapsed, but showing the name of the routine. Or maybe
just the exercises without taking too much space. And then next can be the body part selector, also collapsed. ... if the
user has just one routine, that is not what they will be using every single time. ... as soon as they have 2 routines,
we can put routines on top, and then the body part selector in the way I explain it to you.") So a member with 2 saved
routines or more, who would see the short card, SHALL see the routines first: at most 3 short rows (name, its
exercises on one line, "Start"; "Add" for a routine with no exercises), "See all N" to show the rest ("Show less"
hides them again), "New routine" and "Find a plan", then "Train by body part" as one closed row with a small body
drawing and a down arrow (plan B: after the whole section, never between the rows and the buttons). A tap on that
row SHALL open the 6 small tiles, the hint line and the 2-button bottom row. Board frames: H53MTK8VaJbFKM5rvsyGa6, sections "Body-part card: 2 equal buttons" and "Workout tab".

#### Scenario: member with a saved routine
- **WHEN** a member with 1 saved routine who trains by body part opens the Workout tab
- **THEN** the closed row "Train by body part" shows on top, then "Routines" with the routine's name and its "Start", on the screen without scrolling at his phone settings (plan B)

#### Scenario: 1 routine, the closed row opens
- **WHEN** that member taps "Train by body part"
- **THEN** the 6 small tiles, the hint line and the 2 buttons show under it, above "Routines"

#### Scenario: member with 2 saved routines or more
- **WHEN** a member with 4 saved routines who trains by body part opens the Workout tab
- **THEN** "Routines" with "See all 4" shows first, then 3 short rows with "Start", then "New routine" and "Find a plan", then the closed row "Train by body part"; no folder shows

#### Scenario: the folders only after the link
- **WHEN** a member with 2 saved routines taps "See folders"
- **THEN** the folders (for example "My plan") show with their routines and menus, the short rows hide, and the link reads "Show less"

#### Scenario: the closed row opens
- **WHEN** that member taps "Train by body part"
- **THEN** the 6 small tiles, the hint line and the 2 buttons "Empty workout" and "Next" show under it

#### Scenario: still works: new member
- **WHEN** a member with no routines opens the Workout tab
- **THEN** the full card "Which body parts do you want to train?" shows, as before

#### Scenario: still works: member who starts from routines
- **WHEN** 2 of a member's previous 3 workouts started from a routine
- **THEN** Up next stays on top and the body-part card is the slim row, as before

### Requirement: Bottom row of the body-part card
(Owner, 19 Dec 2026: "why its not symmetrical to Train by body part".) Every open body-part card (full, short, and the
closed row once opened) SHALL end in one row of 2 buttons side by side, with the same width, the same height (50 dp)
and the same round ends: left "Empty workout" (outline; spoken "Start empty workout"), right "Next" (filled accent;
greyed out until a tile is ticked, then "Next (N)"). "Empty workout" SHALL stay active with no tile ticked: it needs no
body part. Both words SHALL stay on one line at 360 dp up to text 1.3 (they shrink a little rather than wrap). The
dimmed "Next" SHALL use the app's normal disabled look (main chat, 19 Dec 2026: keep it as it is).

#### Scenario: nothing ticked
- **WHEN** a new member opens the Workout tab
- **THEN** the card ends in "Empty workout" and a greyed "Next", the same size, side by side

#### Scenario: one part ticked
- **WHEN** the member ticks Chest
- **THEN** "Next (1)" lights up and "Empty workout" is unchanged

#### Scenario: still works: empty workout with no tick
- **WHEN** the member taps "Empty workout" with no tile ticked
- **THEN** a workout opens, as "Start empty workout" did before
