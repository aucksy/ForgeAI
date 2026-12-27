# Design: nobody-is-left-out

**D1. Names** (`bestMatch`): it gives back every member with the best fit. `matchMember` puts members with a running plan first, then by name. The card shows the first 5 (MAX_CHOICES) and, when there are more, the button "Show all {n}" (testid `chooser-all`). The cut was made before the sort, so a member with a running plan could be the one who was left out.

**D2. Orders** (0219, `owner_orders`): each order that is `ordered` or `ready`, and the newest 300 of all; newest first, as before. The gym is worked out once (`with g as materialized`).

**D3. The follow-up message** (`askedWords`): a note that our server wrote is known by its first words. "Asked/Chat on your web page: q" -> `you asked us on our web page: “q”`; "Joined online: " -> `you asked to join {gym}.`; "Free trial online: " -> `you asked for a free trial at {gym}.`; "Chatted on your web page", "Best time to train: ", "Says they are a member." -> `you asked about {gym}.`; what the desk typed -> `you asked about {gym} ({note}).`, as before.

A question longer than 160 letters goes back as its first whole words and "…"; the whole question is in `pageAsk.question`, the note holds only its first letters (0123). A person whose note says "Says they are a member." reads "How can we help you? Reply here, or come to the gym." in place of "Would you like to start this week?".

**D4. Forgot PIN** (both forms): `savedPin` holds the PIN that this check saved, and its gym. The same PIN on the next tap: only the sign-in runs, at that gym, and the list "Which gym?" is closed. When the answer of the save got lost (no internet), the next tap first tries to sign in with this PIN; a PIN that the server does not know is saved then. Another PIN after a sure save: the check is used up, and the words say so, as before.

**D5. Set my PIN**: the answer NEED_CURRENT opens the field "Your current PIN" in the same box. The two new-PIN fields keep what was typed. Under the box on "Choose a new PIN?": "Forgot it? Sign out, then tap “Forgot your PIN?” on the sign-in page."

**D6. Challenge, running, prize days set**: owner: "When it ends, tap “Give 7 free days” here for each winner. Then the days go on their plan, and they get a message in the app." Desk: "When it ends, the owner gives each winner the 7 free days here."

A challenge that ended, each winner answered: all got days: "The free days are on each winner’s plan. Each winner got a message in the app."; some were skipped or left: "The free days are on the plan of each winner whose line says “added”. They got a message in the app."; nobody got days: "No free days were given."

**D7. Two members with the same full name** (`choiceRows`): these rows also show "Mobile ends in 4401". The rows are made in the browser and never go to the AI.

**Order of the live steps:** 0219 first, then the panel. "Disconnect the shop" (R-1365) reads the open orders from this list; without 0219 an old open order is not counted.
