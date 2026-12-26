# Design: six small repairs (R-1249)

Files: `deploy/hq/web.js`, `deploy/hq/api.js`, `deploy/hq/alarmPhones.js`, `apps/hq/public/logic.js`, `apps/hq/public/app.js`, `deploy/panel/assist.js`, `deploy/panel/aiMatch.js`, `deploy/panel/voice.js`, `deploy/panel/razorpayTestMode.check.mjs`.

## 1. The pop-up for a team reply (C-93)
`saveReply` saves the reply and leaves the phone's address. Then `api.js`:
1. takes the address with `claimPushTo` (it is emptied only when it is still the same); a second request at the same moment gets nothing and sends nothing;
2. sends the pop-up; after a passing fault it sends once more in the same request (each send waits 5 seconds at most);
3. when both fail, `putBackPushTo` puts the address back and the answer is `retry`.

The page keeps the words in the box only for `retry` and says: "Your reply is saved, but the pop-up did not go out. Press "Send reply" to try the pop-up again." For the other answers the box is empty. The card is drawn again with the reply in its list. A dead address has its own words: "Your reply is saved. No pop-up went out: they probably removed the app from that phone."

A member does not get the same reply two times:
- The same text as the newest reply is not added again (`again`); only the pop-up is tried, and the Log says "Only the pop-up was tried again".
- After a pop-up that left, the address is gone, so a later reply sends no pop-up (as today).
- One case stays: the push service took the pop-up, but its answer did not reach us in 5 seconds. The next send is then a second pop-up. Both carry the tag `help-reply-<id>`, so the phone shows one, not two.

The save happens only on top of the list that was read (`AND replies = ?`). When another reply was saved in between, it reads again once; when that happens two times, nothing is saved and the Log says so. No reply is lost.

If the server stops between step 1 and step 3, the address is lost: the member then sees the reply the next time the app opens. That is better than two pop-ups. An address that stays is deleted with its message after 1 year at the latest.

## 2. The Log of HQ (C-75)
The first line stays before the change: when the Log does not answer, nothing is changed. When the change is then refused or fails, a second line follows. HQ shows "Not saved: " with the words of the action, and the reason in words: "It is not there any more, or it changed at the same moment", "The database gave no good answer" or "The push service did not take the phone". A status that does not exist is refused before any line is written.

One helper, `loggedChange`, does this for feedback status, reply, lead status, message sent, message taken back, both AI limits, the phone app for alarms on and off, and three changes that had no line of their own: a browser that joins the alarms, the lead of a gym made in HQ, and the message of a delete request. A browser that HQ knows already writes no line.

Why not only one line after the change: if the Log fails at that moment, the change has no line. When the second line itself cannot be written, the server log names the line and the id. In a rare case the change was saved and only the answer of the database was lost; the line then says "Not saved", as the page does.

## 3. Speaking to the AI Assistant (D-31)
Before the clip is counted or sent, the voice route asks the same questions as the text route, in the same order: the monthly money limit (`monthlyRefusal`, one function for both), the gym's pause and the owner's questions of the day (`questionCredit`), and the gym's requests of the day (`gymAllowance`, `ai_usage` kind `assist`; only read, nothing is counted). The answer has the same status, reason and words.

The gym server has no call that only reads the pause, so one question is taken and given back. An owner's question is free, so no credit moves. The give-back runs while the clip is heard, so the owner does not wait for it. If it fails, one of the owner's 60 questions of the day is used.

`gymPaid` now has a third answer, null = unsure (the gym server did not say). The monthly refusal needs a sure "not paid", so a paying gym never reads it by mistake. All other readers take null as before: 20 requests a day, and the call counts for the trial gyms' month.

## 4. Words in HQ (D-43)
"Sent. We sent a pop-up to their phone." and, beside the reply box, "We also send a pop-up to their phone: ...". The words after a reply stand in one place, `replyWords` in `apps/hq/public/logic.js`.

## 5. The cloud check of Razorpay
A handler for a throw that nobody caught ends the script with 75 when a 429 was seen in the run, else with 1. The cloud step tries again only for 75. A throw in the middle leaves the test link of that try open, so three tries can leave three links of Rs 1 in Razorpay's test mode; no real money.

## 6. The server log keeps the status and a short code
`codeWord` in `deploy/panel/voice.js` takes a short code (small letters with underscores, such as `rate_limit_exceeded`) or says `none`. Both voice routes, the three AI calls of `assist.js` and the sign-in check in `aiMatch.js` log the status and this code. `deploy/hq/db.js` does this right already; it gets the missing test.

## Impact map

| Journey | Also used by, and the effect | Still works |
|---|---|---|
| The team replies to a help question in HQ | none else; effect: the pop-up is tried again; true words; the card is drawn again | still works: the reply in the member app |
| HQ changes a status, a message or a limit | none else; effect: a second Log line when it was not saved; three more changes have a line | still works: a change in HQ |
| An owner speaks to the AI Assistant | none else; effect: the refusal comes before the speech | still works: an owner speaks |
| An owner types to the AI Assistant | none else; effect: a gym whose payment is unsure is not refused by the monthly limit | still works: an owner types |
| A member speaks feedback | none else; effect: only the server log line changes | still works: spoken feedback |
| The cloud check of Razorpay | none else; effect: tries again after a 429 in the middle | still works: a real fault in the Razorpay check |

## Who sees what

| Who | Sees |
|---|---|
| A member who asked for help | the reply once, and one pop-up |
| A gym owner, paused or over a limit | the same words as for a typed request, at once |
| A gym owner in a normal gym | the same words; the answer to a spoken request can take a moment longer, because the checks come first |
| Desk staff and trainers | no change: only the owner uses the assistant |
| MettleUp's team in HQ | "Not saved: ..." in the Log; "We sent a pop-up to their phone" |

## Other side

| One side | The other side |
|---|---|
| The team sends a reply | the member gets a pop-up at once, or sees the reply the next time the app opens |
| HQ changes a gym's AI limit | the gym's next request uses the new number; nobody is told, as today |
| An owner speaks while the gym is paused | HQ sees no new speech seconds for the gym |

Fresh look at the pictures, 25 Dec 2026: after a failed pop-up the words over the reply box say what a second tap does: "Your reply is saved. The same words again send only the pop-up; other words go as a new reply."
