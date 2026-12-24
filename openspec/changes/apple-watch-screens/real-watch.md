# The check on a real Apple Watch (task B.19; used in step 4 with TestFlight build 1)

A cloud watch has no arm, no wet finger and no dim screen. These points stay unproven until a real watch shows them. The check takes about 10 minutes. The iPhone and the watch have the TestFlight build. A workout with 3 exercises is open on the iPhone.

| # | Do this | Good | It proves |
|---|---|---|---|
| 1 | Tap Done, lower the wrist while the effort question is open, wait 1 minute | The set is ticked on the phone | The set leaves at once when the wrist goes down (foundation, code-review.md row 3) |
| 2 | Start a rest of 1 minute and lower the wrist. Look at the watch from the side, do not raise it | The page is dim. The countdown can be read. Write down if the seconds count or if they show as lines | design.md section 6 |
| 3 | Keep the wrist down until the rest ends | The dim page says "Rest over", at most a few seconds late | design.md section 6, `dimMoments` |
| 4 | Turn the crown slowly for 10 steps, then fast | One click for each new number. A small turn does not jump over a number | design.md section 5, "how much turn one step needs" |
| 5 | Raise the wrist and turn the crown at once | The first 0.7 seconds change nothing | design.md section 5, point 4 |
| 5b | After a rest, when the next set opens: turn the crown and tap nothing before | The reps change at the first turn | code-review.md find 12: the crown belongs to the page also when the page comes back |
| 6 | With a wet finger: tap the weight box, tap Done, tap +15s | Each tap does its own thing the first time | Size of the buttons |
| 7 | Give the watch to a person who does not know the app, in a rest. Ask: "End the rest." | The person taps the orange line without help | The orange line can be found |
| 8 | Put the iPhone in another room, log 2 sets, come back | "Saved on your watch" while away. Then both sets are on the phone, one time each | The link on real Bluetooth |
| 9 | Let a rest of 3 minutes run with the wrist down | Write down when the watch shows its own watch face again | Without a workout session this is expected after about 2 minutes. Step 4 repairs it, so this app does not go to members before step 4 |
| 10 | Look at the pages on a watch with watchOS 11, when one is at hand | The pages look like the pictures | The cloud has only the newest watchOS |

For each point write: good, or what you saw, with the size of the watch and its watchOS number.
