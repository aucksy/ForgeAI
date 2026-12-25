# Review (fresh critic, 24 Dec 2026: plan and code)

No leak. The main repair did nothing in real use; it is repaired. No test has run yet, so "repaired" means written, not proven. The finds and the answers:

1. After a failed pop-up HQ emptied the reply box, so nobody could try again. Repaired: one more try in the same request; if that fails too, the words stay in the box and HQ says what to press.
2. The voice route did not look at the gym's requests of the day. Repaired: the same `limit` answer, before any second is counted.
3. Two replies at the same moment: one could be lost. Repaired: saved only on top of the list that was read, read again once, else "Not saved".
4. The owner waited for the give-back before the clip was heard. Repaired: it runs at the same time and ends before the answer.
5. Two requests could send two pop-ups. Repaired: the address is taken first; only the request that has it sends.
6. More log lines carried the text of another service's answer. Repaired in `assist.js` (three calls) and `aiMatch.js`: the status and a short code. The test covers them.
7. Three changes in HQ had no Log line. Repaired: a browser that joins the alarms, the lead of a gym made in HQ, the message of a delete request.
8. The same reply sent again looked like a new reply in the Log. Repaired: a line "Only the pop-up was tried again".
9. The server log did not say which Log line was missing. Repaired: it names the action and the id.
10. A paying gym could read the monthly refusal when the gym server did not answer. Repaired: unsure is its own answer, and only a sure "not paid" is refused.
11. The Log showed codes, and a status that does not exist got a line. Repaired: reasons in words; the status is looked at first.
12. The card stayed old after a reply, and a dead address had no true words. Repaired: the card is drawn again; "they probably removed the app from that phone".
13. Two tests pass on the old code too. Repaired: they are named "still works". Added: a give-back that fails, a second Log line that fails, "Not saved" for the alarm phone on and off.
14. The system map and the news. The map rows are updated. No news entry; the reason stands in `tasks.md`.
15. Two lines of the design were not right (the open test links, and "no change" for a normal gym). Repaired. The comment in `.github/workflows/ci.yml` about code 75 is true and stays.

## Fresh proof reader (24 Dec 2026, evening)

| Find | Answer |
|---|---|
| The import, the English helper of HQ and the chat on a gym page also logged words of the answer | Solved: `deploy/panel/aiMatch.js`, `deploy/hq/english.js`, `deploy/panel/assist.js` (scrub); test in `deploy/panel/brokenBody.test.mjs` |
| A browser is saved, an old one cannot be taken out: the Log said "Not saved" | Solved: `deploy/hq/alarmPhones.js`; test in `deploy/hq/appPhone.test.mjs` |
| No test read the reason; no test had a refused browser; the words of a second line had no test | Solved: `deploy/hq/hq.test.mjs`, `deploy/hq/appPhone.test.mjs`, `apps/hq/test/logic.test.mjs` |
| The same reply again after another reply was saved in between is saved two times | Left: it needs two open tabs and a failed pop-up; nothing is lost |
| When nobody can say if the gym paid, speaking has the same 20 requests a day as typing | Wanted: the same rule for both ways |
