# Review (fresh critic, 25 Dec 2026)

| # | Find | Done |
|---|---|---|
| 1 | After a lost answer and a changed box, the server returns the first booking, and the panel told the new boxes | repaired: words and message come from the server's answer; browser test |
| 2 | "Cancel booking" tried again after a lost answer: no message, and "is booked" was still offered | repaired: already cancelled counts as cancelled |
| 3 | A second desk could say "booked" for a session that was cancelled elsewhere | repaired: the week is read again before the message; browser test |
| 4 | The cancel message is gone after "Done" or a reload | left: the member's page still has WhatsApp with free words; keeping it needs a store on the device |
| 5 | "Your personal training is cancelled" reads like the whole pack | repaired: "session", in both languages |
| 6 | Two English sentences | repaired |
| 7 | No sign that somebody messaged the member already | repaired in part: the line "opened WhatsApp" shows; this message is not written there, for the server knows a fixed list of kinds |
| 8 | An archived member was asked to pick another time | repaired; unit test |
| 9 | The language is remembered per device, not per gym | plan text corrected |
| 10 | Missing browser tests | added: no full number, a started session, front desk, lost answer, other desk |

## Review of the code (a fresh reader, 25 Dec 2026, 15:20)

| # | Find | Answer |
|---|---|---|
| 1 | Low: "Session booked" and its message for a session that another desk cancelled after a lost answer | Repaired: after a second try the week is read again; browser test in "another member after a lost answer" |
