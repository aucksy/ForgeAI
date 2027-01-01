# Review by goldfish-critic, 25 Dec 2026 (15 finds; "good to build after the repairs, 1 to 8 first")

| # | Find | Answer |
|---|---|---|
| 1 | A film changes the iPhone's sound mode: the rest bell rings on a silent iPhone | design 12, task 3.3, scenario "Silent iPhone" |
| 2 | The switch of R-947 would stop each release check | design 13, task 2.3 |
| 3 | A new number removes the old film before the new one is there | design 10, task 2.3 |
| 4 | An older number is gone from the site for phones with an older list | design 2, scenario "A phone with an older list" |
| 5 | A third reader of the list (`pictureChoice.ts`): film and drawings together, or nothing | one current list, task 2.1 |
| 6 | One bad row can stop an exercise page | rows are checked, scenario "One bad row" |
| 7 | A damaged film stays for ever; no check of the film format | design 7 and 14 |
| 8 | The privacy sentence was not true | design 11 |
| 9 | Two films at once (page and sheet) | `paused`, scenario |
| 10 | The note of opened clips stays after "Erase this phone" | task 2.4, scenario |
| 11 | Old tests not named | tasks 2.1, 2.3, 4.1 |
| 12 | Who uploads, builds and deploys; site before the phone tests | design 14, tasks 1.5 and 1.6 |
| 13 | New still pictures had the names of old films | release `exercise-films`, `.still.webp` |
| 14 | Loading ahead is more than the aim needs | cut; named in the owner summary as NOT in this plan |
| 15 | "Next day" not true; an older kept list can win; empty box on bad Wi-Fi | 24 hours, `rev`, drawings after 2 seconds |

# Part 2: review by goldfish-critic, 1 Jan 2027 (17 finds; "good to build after repairs", 1 to 5 first)
Checked against the code of f282fec89 by the writer of the plan; no find was refused.

| # | Find | Answer |
|---|---|---|
| 1 | The site cannot go live from a build branch: the deploy gate takes commits of main only, and the Preview needs the live site | section 1 lands alone and first; tasks 1.0b, 1.5, 1.6, 0.1; Gate |
| 2 | "Next" would load nothing: its exercises have no `catalogKey` | design 8, task 2.3 with a test on the real `getTodayPlan` |
| 3 | One bad file holds back all the others | design 8 (no answer / bad file / one loop), tasks 2.1 and 2.2, scenario "One bad file" |
| 4 | No internet writes `[ForgeErr]` lines and turns phone tests red | design 26, task 2.1 |
| 5 | A wrong film with a new number goes on playing; "all phones within a day" was not true | design 25 (`from`), scenario "The old film was wrong", owner summary |
| 6 | The first corrected film stops the site build | design 16, task 1.1 |
| 7 | The test link comes after the first read of the list | design 24, task 3.1 |
| 8 | Old phone flows want the drawings | task 3.5b |
| 9 | "No picture yet" under the film | task 2.4, scenario "A film and no drawing" |
| 10 | Three steps speak of an animation | `data/new-steps.json`: reworded |
| 11 | An empty box for two minutes | design 20: 10 seconds |
| 12 | Members with no routine get nothing at home | said in the owner summary; scenario; hidden "Next" card loads |
| 13 | A film that cannot play is loaded again at once | task 2.1: `bad` |
| 14 | Three small decisions left open | design 8 and 18, task 2.1 |
| 15 | Help article true too early | task 5.2: "In the newest version of the app" |
| 16 | Room for 73 corrections | design 19, `README.md` |
| 17 | A full iPhone can delete the films | owner summary, scenario |

Found by the writer at the same time: the landing branch must have the name of the change, or the Preview rule does not see it (task 7.1). All 402 films pass the format, size and white-corner rules (1 Jan 2027; only the old 1 MB limit refused one).
