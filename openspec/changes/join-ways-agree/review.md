# Fresh review

A fresh reader (no context) read the plan and the code on 26 Dec 2026. No find about money, lost data or privacy.

| # | Find | Answer |
|---|---|---|
| A | An iPhone still reads "On Google Play" in the list of platforms and "For Android phones" in the bottom bar | Repaired: 9 marked parts, a TestFlight line on an iPhone; the test reads every visible word of the page |
| B | "Become a member" on the gym link page (always dark) and "Recommended" have the same dark-on-dark fault | Repaired with the same link colour; the test measures 3 gym colours on both pages |
| C | With no internet the page says "do not send again" above buttons that ask for it | Repaired: on a phone those buttons wait until the internet is back; "If you sent the message" added |
| D | The internet comes back and the page says at once "not got yet", before a waiting message could leave the phone | Repaired: it asks at once and gives 20 quiet seconds |
| E | The panel hides the join link and the trial switch when a gym has a trial and no plan | Repaired in `selfJoinReady.ts`: a plan or a trial |
| F | After the owner switches the trial on, the join page says "no" for up to 5 minutes | Repaired: a "no" is kept 30 seconds |
| G | The 10 minutes end with no internet: the page never asks again | Repaired: back online it asks one more time |
| H | A computer reads "Your phone has no internet" | Repaired: "This computer has no internet right now" |
| I | The language button can name a good link as wrong while the page loads | Repaired; a test for it |
| J | The gym web page is behind a switch (`GYM_PAGES` is "off"); a hanging gym server hangs it; training packs only | Said in the summary; 3 seconds limit. Training packs only: before the switch goes on (Later) |
| Tests | L2 passed without the new code; the dark test measured the wrong background | Both repaired |
| Words | 5 lines | All repaired |

From the pictures (26 Dec): "Still waiting for your WhatsApp message" stood under "no internet": it hides now; "Become a member" has a line under it, because a navy or black gym colour becomes grey.

Later (not in this change): with a black gym colour the first bar and the chosen gender are hard to see on the dark page; why the person is on step 1 again after a reload; a TestFlight button in "Get the app"; the browser title of mettleup.fit still says "for Android phones"; before gym pages go live: the AI helper, the page description and a gym with only training packs.
