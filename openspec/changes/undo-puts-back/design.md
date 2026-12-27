# Design: undo-puts-back

**D1. The mark** (`Membership.priceWas`): a list of `{importId, fromP, toP}`, oldest first. `importTerms` writes it when a row changes the price of a plan that THIS import did not make. Never on a plan that is "Not chased" or owed again: `owedAgain` does that work (R-1065). The same import twice keeps the first `fromP`.

**D2. Back** (`priceBack`): the undone import was the newest change and the price is still what it set -> `fromP`, but never under what is paid. A later import is on top -> the price stays, and the later mark now starts from the older price. The price is another one -> the desk changed it, so it stays. The empty list is removed, so the record is exactly as before.

**D3. Order in parts:** receipts first. A price goes back only when no receipt of this import is left on that plan. Each price is one record of the part's limit. `more` stays true until all prices are back.

**D4. Who is in use** (0220, `owner_people_in_use`): `{ids: [...]}` of the gym's list: the app (by link, or by number: each person on a shared number), an open or approved link, measurements, door number, photo, trainer, booked session, request, workout offer, diet plan, report, question to a trainer, message, progress summary. Workout plans are in the panel's own list. Owner only. Reads only. No name and no number in the answer.

**D5. The page:** a tap on "Undo this import" first asks the server. No answer, or a server without 0220: "We could not see which members use the MettleUp app, so nothing was removed. Check the internet, then tap “Undo this import” again." The question comes only after the answer. A gym that is kept in one browser has no app members: no call.

**D6. Words:** the reasons to stay are "because the gym or the member uses them (for example the MettleUp app, a check-in, a payment at the desk, a trainer or a diet plan)"; "1 plan gets back the price from before this file."; with nothing left to remove: "Nothing was removed." and the reason; "If the file filled in empty details of members you already had, those details stay."; "1 member stays" (before: "1 member stay").

**D7. A file that only raised a price** now stands in Past imports too, with 0 members, 0 plans and 0 receipts.

**D8. One freeze is given one time (A-34):** the page "Freeze / extra days" hands the last day it shows to `extendMembership` (`seenEndsOn`). Online a save on old records runs again on the newest ones; when the last day is another one by then, it stops: "This plan was changed a moment ago. It now ends on {day}. Look at it, then add the days again if they are still needed." Only after this refusal the page shows the plan as it is now; after a lost answer it keeps the old day, so a second tap is stopped too. Approve of a pause hands over the day of the records it just read. The assistant's card keeps the last day it was made on. A friend's thank-you has its own mark in the notes.

**D9. Same price again:** a later file that says the price an earlier file set gets a mark with the same price twice (`fromP` = `toP`). It is no change, so it does not put the file in the list; it keeps the price when the earlier file is undone.

**D10. Asked twice:** who is in use is read at the first tap and again at "Yes, undo it".

**Order of the live steps:** 0220 first, then the panel. Without 0220 the undo stops with the words of D5 and removes nothing.
