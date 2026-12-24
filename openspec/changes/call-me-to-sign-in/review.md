# Review: goldfish-critic, 24 Dec 2026, 05:28 IST (fresh, read the code)

| # | Grade | Find | Answer |
|---|---|---|---|
| 1 | A | On the page "nobody signed in for 90 days" the button calls a number that can have a new holder (0123) | The button is not on that page. Every card says what to ask before a code |
| 2 | A | "Another number" helps a stranger: the page promised a call to it | The page says that we first call the saved number. The other number is plain text with a warning |
| 3 | A | `/api/needs` lists its fields by hand; `needsTotal` missing | Both in design and task 3.1 |
| 4 | A | A second owner reads as "no gym", because HQ's list holds the first owner only | New words; every gym with that number is listed |
| 5 | B | The scripts that sort feedback would take a request away | They leave this screen out |
| 6 | B | 3 for one address and 100 in all shut out real owners | 10 for one address; after 100 each address still has its first; closes at 500 |
| 7 | B | Old HQ sends no email; the page never says when we call | HQ goes live first; the page says the hours |
| 8 | B | A hidden box can lose a real request; a lost answer reads as "not sent" | No hidden box; "We could not confirm ..." and no second row |
| 9 | B | Enter has no way to work | Written in design |
| 10 | B | Words were missing | Written in design; Hinglish, help, news and privacy with the code |

# Pictures: fresh-eyes-screens, 24 Dec 2026, 06:02 IST (pictures only)

| # | Grade | Find | Answer |
|---|---|---|---|
| 1 | P1 | "Your mobile number": on a new phone they type the new number | "Mobile number you sign in with" |
| 2 | P1 | The questions do not say what to do after a wrong answer | "If an answer is wrong, give no code." |
| 3 | P1 | The card stops before the code | 4 numbered lines, up to "Make a new sign-in code" |
| 4 | P1 | The card with an unknown number leaves you stuck | New words; the gym's number on Google Maps as the next way |
| 5 | P2 | The sent text forgets the time they chose | "You chose: ..." |
| 6 | P2 | They cannot tell our call from a false one | We ask about the gym, never for a PIN, an OTP or money. Our own number is not named: a public number helps a liar |
| 7 | P2 | Sent does not look like sent | A box with a green line and a tick |
| 8 | P2 | One Hinglish line is cut | "Kabhi bhi, 8 am se 10 pm". "Bhejo" and "Rehne do" stay: the whole panel uses them |
| 9 | P2 | A wrong tap on "Done" or "Not real" loses an owner | "Put it back" on a closed card |
| 10 | P2 | The line under "Feedback" speaks of replies | Own line for this list |
| 11 | P2 | The time has no label | "When to call: ..." |
| 12 | P3 | "cannot sign in and ask for a call" reads two ways | "Call 2 people who cannot sign in", phone icon |

# Code: a fresh reviewer, 24 Dec 2026, 09:05 IST (code, tests and pictures; not the builder)

| # | Grade | Find | Answer |
|---|---|---|---|
| 1 | MUST | A Hinglish line stood two times in the word list: the type check stops, so the panel cannot be built. The private runs were green, because that recipe goes on after a type error | One line now. The private recipe stops at a type error |
| 2 | MUST | HQ lists the newest 200: a flood hides a real owner | The open ones come first. A test sends 200 closed ones first |
| 3 | SHOULD | At the limit of the day the page blamed "here", which is not true | Own words: "we got too many requests today" |
| 4 | SHOULD | No time limit: on a line that hangs, the page stays on "Sending…" | 20 seconds, then the words, and both buttons work |
| 5 | SHOULD | Each refused try counted the whole table | One small read for the address first; a full day is remembered for 10 minutes |
| 6 | SHOULD | "Call the gym's number on Google Maps" helps a stranger: anybody can propose a change there | Ask the owner to call back from the saved number; no code on that call |
| 7 | SMALL | The number is hard to compare; an iPhone makes a link of the number that we must not call | "98290 12345"; no number becomes a link by itself |
| 8 | SMALL | The steps stood under the "Call" button | The steps come first |
| 9 | SMALL | Left as it is: no "90 days" hint on the card; a number corrected after opening; another time makes a second card; closed and asked again within 10 minutes sends no second email | None of them loses a request |

# Design check of the finished build, 24 Dec 2026

Skills loaded first: `impeccable` (critique, operate, clarify) and `ui-ux-pro-max` (priorities 1, 2, 5, 6, 8 and its checklist). A fresh reviewer read only the real pictures.

| Level | Find | Result |
|---|---|---|
| P2 | HQ: the call card asked about the number of members and the income of last month; a stranger can learn those at the gym, and the gym page asks other things | Repaired: "Ask the day the gym started on MettleUp, and its plan or last payment to MettleUp. The gym's page shows both." |
| P3 | The form in "Other ways back in" seemed to open with no title | Was already right in the last build: the title stands above the first field |
