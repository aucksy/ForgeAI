# Design: folded-news

**D1. The closed line.** `NewsFold` in ui/WhatsNew.tsx takes the place of `NewsSummary`. It is the same button as `BellHistory` (class `tap-row bell-fold`, 44 points high, a border, the group words in capitals, an arrow at the end). Words: `t("What's new")`, then `<NewDot />` of ui/kit.tsx when there is an update that this browser did not see. No count: the number of lines of an update tells nobody anything. A button in an `h3`, so that a screen reader still finds the group by its heading.

**D2. Closed each time.** `useState(false)` in the fold. The panel leaves the page when the bell closes, so the next opening is closed again. There is no memory of it.

**D3. A tap opens it and marks it seen.** The fold calls `markNewsSeen()` when it opens and there was an unread update. Opening the bell no longer does this. The "What's new" page does it now (before, only the bell did: a person who read the page from More kept the dot). `NEWS_SEEN_EVENT` tells the bell, so both dots go at once. `readNews` no longer stops at 3 updates, because now more of them can come together before a person looks, and the line "n updates since you last looked" must be the true number. Inside, everything is as before: "Update of <day>", the "New" tag for what was new when the bell opened, 2 lines, "n more changes", "See what's new". The fold is the last row, so what opens is moved into view.

**D4. The bell.** `count` = the server's number, or (no server list) new alerts + new messages from MettleUp. The unread update is out of that sum. `newsDot` and the name "Notifications, news from MettleUp" stay as they are: no number and something new from MettleUp = a dot. When a number stands on the bell, the dot is only in the panel, at the line (R-1007, kept: the number is about the gym's work, and an update of the panel is never urgent).

**D5. Two windows of one browser.** Seen in one window: the other one keeps its dot until it loads again, as today.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | One closed line "What's new", with a dot when something is new | Open it, go to the page |
| Front desk | The same | The same |
| Trainer | The same | The same |
| Demo gym | No bell, as today | Nothing new |
| Member | Nothing | Nothing |
| HQ (Aakash) | Nothing new | Nothing new |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A panel deploy brings a new update | Each person at the desk | The dot on the bell (or the number of the gym's jobs) and the dot at the line | The next time that the panel loads |
| A person opens the line | Nobody else | The mark is kept in this browser, as today | At once |

## States

- First visit of a browser: nothing is new, no dot (as today).
- No storage in the browser: no dot; the line opens and shows the newest update.
- No update with lines in the list: no line (as today).
- No internet: the news is part of the panel, so it opens.
- Jobs wait: the bell shows their number, not the dot. The line has the dot.
- Hinglish: the line says "Naya kya hai". The news itself is English only, as today.
- Bright and dark, 360 and 1280 wide: one line.

## Impact map

| Part | Neighbour that uses it | How it stays right |
| --- | --- | --- |
| The panel of the bell | Your gym, From MettleUp, History, the X and Undo | still works: Your gym, From MettleUp, History, the X and Undo (e2e/bell-inbox-uat.spec.mjs, e2e/r561-uat.spec.mjs) |
| The mark "seen" | the What's new page from More and the side menu | still works: the What's new page from More and the side menu (e2e/whatsnew.spec.mjs J148, e2e/folded-news.spec.mjs) |
| The number on the bell | alerts and messages from MettleUp in a gym with no server list | still works: a message from MettleUp counts (e2e/whatsnew.spec.mjs J150, e2e/today-handled-uat.spec.mjs) |
| The dot on the bell | the reply of the team (R-1320) | still works: the reply of the team has its line and its dot (e2e/r1320-replies-uat.spec.mjs) |
| NewDot in ui/kit.tsx | the new-feature dots in the menu (F198) | still works: the new-feature dots in the menu (e2e/newdots-uat.spec.mjs); NewDot itself is not changed |
