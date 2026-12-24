# Design

## The sign-in page (apps/dashboard)

`src/crm/auth/CallMe.tsx`: `<CallMe startPhone />`. First a button "Ask MettleUp to call me". A tap opens the boxes in its place:

1. "Your gym’s name" (needed, 80 letters)
2. "Mobile number you sign in with" (a new phone often has a new number) (needed; filled with the number they typed before)
3. "When can we call you?": Any time, 8 am to 10 pm (first) / Morning, 8 am to 12 noon / Afternoon, 12 noon to 5 pm / Evening, 5 pm to 10 pm
4. "Another number, if you lost that one (optional)"

Then "Send" and "Cancel". It stands in `OtherWaysIn` as the third way, between two texts of `OTHER_WAYS`.
**Not on the page "nobody signed in for 90 days"** (`IdleLogin`, 0123): there the number can belong to a new person, and a call to it proves nothing. That page keeps its words.

**It is never a `<form>`:** `OtherWaysIn` stands inside the form of "Forgot your PIN?". Its buttons are `type="button"` (the default of `Button`).
The box around it has `onKeyDown`: on Enter, only when the target is an `<input>`: `preventDefault()`, then send. So the WhatsApp form never starts.

**States**

| State | What the page shows |
|---|---|
| Empty or wrong box | The words under that box: "Type your gym’s name." / "Type a 10-digit mobile number, like 98290 12345." Nothing is sent |
| Sending | "Sending…", both buttons are off |
| Saved (also a second time) | A box with a green line and a tick: "We got your request. We will call you." / "You chose: Morning, 8 am to 12 noon. If that time is over for today, we call tomorrow." / "We first call the mobile number that is saved for your gym." / "We ask a few questions about your gym. We never ask for your PIN, an OTP or money." The boxes are gone |
| No internet, or no clear answer | "We could not confirm that we got your request. Check your internet and tap Send again, or email contact@mettleup.fit." The boxes keep their text; the same request is never saved two times |
| Too many | "Your request was not sent, because too many came from here today. Email contact@mettleup.fit." |

The page never promises a call to the other number. A tap on "Send" two times sends one request.

**The two texts of way 3** (`OTHER_WAYS.call`, `OTHER_WAYS.email`): "3. Not signed in anywhere? Ask us to call you. We confirm that it is you, then give you a
sign-in code." and, under the button, "You can also email contact@mettleup.fit with your gym name and mobile number."

## The server of the panel (deploy/panel)

`callMe.js`, `POST /api/call-me` `{ gym, phone, other, when }` -> 201 `{ ok: true }` or `{ error }` with 400, 405, 413, 429, 503.
No sign-in. The answer is the same for every number, so nobody learns which number has a gym.

- `phone`, `other`: `cleanMobile` (packages/theme/src/indianMobile.ts). `when`: one of `any`, `morning`, `afternoon`, `evening`.
- No hidden box against bots: a browser that fills it by itself would lose a real request. The limits stop a script.
- Saved as one row of the table `feedback` (no new table): `source` 'admin', `screen` 'sign-in/call-me', `status` 'new', `text` four lines
  that the server writes ("Gym: ", "Number: ", "Other number: ", "Best time: "). All white space in a typed text becomes one space, so a typed
  text can never make a line of its own.
- The same text with status 'new' in the last 24 hours: 201, no second row. Asked before the limits.
- Limits, counted on this screen only: 10 in 24 hours for one address (one gym's Wi-Fi is one address; `limitNet`, `hashIp` of feedback.js). From 100
  in all, an address may still send its first one; at 500 it closes. A stop writes an error to the log, and the count in HQ shows the flood. A busy feedback box does not stop it. Its rows do not count as feedback in `stopFor` and `dayCounts`.
- The log never holds a name or a number.

## HQ (deploy/hq, apps/hq)

- `api.js` gives `callsWaiting` in `/api/needs`; `app.js` says "could not be counted" when it is null.
- `web.js`: `CALL_ME_SCREEN`; `webNeeds` gives `callsWaiting` (rows of that screen with status 'new') and leaves them out of `feedbackNew` and of the totals on System;
  `listFeedback` takes `status: 'call-me'`; `nightlyWeb` deletes these rows after 30 days (they hold a mobile number).
- `logic.js`: `needsLines` has a first line `calls`, tone bad: "Call 1 person who cannot sign in" / "Call 2 people who cannot sign in", with the phone icon, href `#feedback/call-me`; `needsTotal` counts it; `needsRose` knows it, so the sound and the pop-up work. `callRequest(text)` reads the four lines.
  `callMatch(gyms, number)` gives the gyms whose owner number is this one.
- `app.js`: these rows show as their own card, also under "Everything":

| The typed number | The card says |
|---|---|
| Is the first owner's number of one or more gyms | One line for each: "This is the saved number of Asha, the first owner of Iron House." + "Call 98290 12345" + "Open this gym" (there: "Owner lost their sign-in") |
| Is not | "No gym has this number as its first owner’s number. Do not call it. Find the gym, look at all its owners, and call a number that is saved there." + "Find the gym" |
| The list of gyms cannot be read | "The saved numbers could not be read. Open the gym before you call." |
| Another number is there too | "They also gave another number: ... Anybody can type a number here. Call it only after an owner on a saved number says that it is right." The number is plain text, no link |
| Always | "How to help safely": 4 numbered lines (`CALL_CHECK`): whom to call and what if nobody answers; the three questions; a wrong answer = no code; make the code on the gym’s page, read it out on the same call, tap Done |

  Buttons: "Done" (status done) and "Not real" (status spam). Both take the line out of "Needs you". A closed card has "Put it back" (status new).
  With "Asks for a call" picked, the line under the heading says that these people cannot read a reply.
- `needsMail.js`: `calls` in `read` and in the list given to `needsLines`; the same hours and the same limit of one an hour.
- `scripts/feedback.py` (`new`, `mark`) and `scripts/feedback_inbox.py` leave this screen out, so no chat sorts a request away.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner, signed out, WhatsApp on | "Can’t use WhatsApp? Other ways back in", then the button as way 3 | Ask for a call |
| Owner, signed out, WhatsApp off | The button at once under "Forgot your PIN?" | Ask for a call |
| Owner whose login was not used for 90 days | No change | Email, as today |
| Front desk or trainer, signed out | The same page; way 2 says "ask your gym owner for a code" | They can send it too; the card says it is not the first owner's number |
| A second owner of a gym | The same page | Ask for a call; the card says to look at all owners of the gym |
| Anyone signed in | Nothing new | They use Help |
| Aakash in HQ | The red line and the card | Call, open the gym, make a code, close the request |

## Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| "Send" | Aakash | The red line in "Needs you", the card | HQ open: line, sound, pop-up. HQ closed: email of HQ (F565), later the phone alert (R-1238) | HQ open: within 1 minute. Email: within 10 minutes, at most one an hour, not from 10 pm to 8 am |
| "Done" or "Not real" in HQ | nobody | - | - | - |
| A new code made in HQ | the owner | hears it on the call, as today | the call | as today |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| `ForgotPin.tsx` | "Forgot your PIN?" with WhatsApp | still works: the WhatsApp way | `r448-uat.spec.mjs`, `whatsapp-verify-uat.spec.mjs` |
| `feedback.js` counts | Help and feedback of both apps | still works: help and feedback | `feedback.test.mjs` |
| `web.js` `webNeeds` | "Needs you" | still works: the other lines | `hq.test.mjs`, `needsMail.test.mjs`, `logic.test.mjs` |
| `needsMail.js` | The email of HQ | still works: the email of HQ | `needsMail.test.mjs` |
| `nightlyWeb` | The nightly clean-up | still works: the nightly clean-up | `hq.test.mjs` ("D1 nightly clean-up": feedback 1 year, demo requests 12 months) |
| Help article "Forgot your PIN" | Help | still works: the help article | `helpArticles.test.mjs` |

## Deploy

No database step. HQ first, then the panel: the old HQ counts such a request only as feedback and sends no email.
`docs/legal/data-flows.json` says it now. The privacy page stays true as it is ("messages you send us", "your mobile number, unless you type them", at most 1 year);
its own line (30 days) goes in with the next dated version, because the date of the notice belongs to the member app's terms version. Way back: the old version of each.
The change known-devices takes the same button on "Your new PIN is waiting" when this is on main.
