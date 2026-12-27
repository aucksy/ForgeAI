# Design

D1. `apps/dashboard/public/sw.js` `push`: the notice shows first, as today. Then, not for a test alert, `tellPages()` sends `{ type: 'mettleup-news' }` to each open window of the admin app (`panelWindows`: never the demo gym, never a join page). The message carries nothing about the alert.

D2. `apps/dashboard/src/crm/ui/alertTaps.ts` `onAlertMessage`: that message becomes `sayNews()` of the new file `apps/dashboard/src/crm/logic/panelNews.ts` (one browser event on the page). No answer goes back. An old page does not know the message and does nothing.

D3. `apps/dashboard/src/crm/logic/visiblePoll.ts`: every repeating look listens (`PollHost.onNews`).
- In view: it looks at once. Not more than one look in 3 seconds (`NEWS_GAP_MS`), so ten alerts of one minute make two looks.
- During a slow look: one more look 3 seconds after it.
- Hidden: nothing. Back in view: one look at once, also inside the 15 seconds of `RETURN_GAP_MS`.

D4. `apps/dashboard/src/crm/store.tsx`: the records look (15 seconds) listens the same way, with the same 3 seconds; during a look, one more after it.

D4b. `apps/dashboard/src/crm/ui/screens/Questions.tsx`: the page reads its list again when the count of the menu no longer matches it, as Member messages does since 14 Nov 2026. Before, only the menu's number moved.

D5. The sound. Today the push rings, and the open page rings again when its own look finds the alert, up to 60 seconds later (`ui/NeedsYou.tsx` `notify`: the notice takes the place of the push, same tag, and a chime). Now both come within a second or two. The chime stays: on a computer the browser's own notice can be silent.

Who looks on a ring (all through `startVisiblePoll`): the bell and "Needs you", orders of the shop, "Joined online", plan payments, new-PIN asks, MettleUp's messages, payments made online, offers, rewards, members using the app. About 10 requests for each open page in view. For an order the newest orders are read two times (the shop and the bell each read them), as at each look today.

A device without alerts gets no push, so nothing changes there.

Cases that stay as they are:
- The look after a ring fails (no internet): the next look comes at the normal pace.
- A person with two gyms: a browser is saved for the alerts of one gym at a time. A ring of gym A while gym B is open shows nothing new on the page of gym B.
- An iPhone may drop the message for a panel that sleeps. The page looks when it comes back, if its last look is 15 seconds old.
