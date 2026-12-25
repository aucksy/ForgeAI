# Review: watch-small-faults-3

Nothing was built or run. **First round:** the planner, 25 Dec 2026, by reading the code again against the plan. This is not the review by a fresh critic: that is the second round, and the build does not start before it stands here (task 1.1).

| # | Who asks | Question | Answer in the plan | Where |
|---|---|---|---|---|
| 1 | Tired owner | I said no. Why does my watch show me a button for it each time? | It is one quiet outline on a page with nothing else to do, it never opens by itself, and one tap on "Not now" puts it away until the next opening | V1, V2; design 2.1 |
| 2 | Tired owner | Is the button a new design that needs my yes? | It is the outline of "Not now" on a page with free room. It goes into the morning list with a picture | proposal, Mentor view; task 6.1 |
| 3 | Wet hands | The first set opens while my finger goes to "Turn on rest alerts". Do I log a set? | No (changed). The first draft kept touches away only after an opened question, and the button stands exactly where Done comes (both from 304 px). Now no touch counts for half a second after the button goes, too | V5; design 2.1, `offerShows` |
| 4 | Wet hands | I hit "Not now" by mistake on the first day | The button is there at once after the last question | design 2.1 |
| 5 | New member | Do I see "Turn on steps" before the watch has asked me about steps? | No. Only things whose first question was answered are offered, and none while the steps question can still come in this opening | V1; `stepsSoon` |
| 6 | Refused two times | "Allow" does nothing any more | Android answers without a box in less than a second; the page then says "Open settings" | V3; `noBox` |
| 7 | Refused two times | And when the settings page does not exist on my watch? | MettleUp's own page in the settings, else back to the calm page. No button that does nothing | `openOfferSettings` |
| 8 | Member without Plus | Do I get a button for things that I cannot use? | No, also not after a locked workout | V4 |
| 9 | Android watch with no sensor | Heart rate is offered for ever | The offer looks for the sensor. Whether each watch names it is not proven; then the button is missing, as today | design 3 |
| 10 | Tester | Does the new text break a cloud check? | Yes, one: `d_is` in watch_feel.sh reads "Next set" as the rest page. I ran the function on a small file: today it prints `rest`, with the new line `set` | task 3.2 |
| 11 | Tester | Do "Turn on rest alerts" and "Get alerts on time" make a check see a question? | No. The script knows the third question by "Turn on Alarms", and no new text begins so; T1 holds that | T1 |
| 12 | Coach | Can "0 kg" be saved now for a bench press with an empty box? | No. A normal exercise with no number carries `none`, so the hint of now or the question "weight missing" comes, as before | design 2.7; T11 |
| 13 | Coach | I typed a weight on the phone while the watch showed an empty box. Which one wins? | The typed one, as before | T11 |
| 14 | Old phone app | New watch, old phone | All parts of the watch work; the empty box is repaired only with the new phone app | design, Other side |
| 15 | Owner of the pictures | "New exercise" goes for 2 seconds with a long name. Does the name jump? | No: an empty line of the same height stands there | V11; design 2.5 |
| 16 | Fresh eye | The rest card is one second behind the page. Why is that not repaired? | Our code rounds up on the page and gives only the end to Android on the card. Where the second goes is in code that I cannot read here, so it stays out, with a cheap way to prove it | design 1.7 |

**Is the batch too big?** 21 tasks, two of them only tests. No. If one part had to wait, it would be the third question's title (point I): it is the smallest gain, and no other part stands on it.
