# Design

A1. `apps/dashboard/public/checkin.html`, `haveApp` (English and Hinglish): for a member who joined: open the app, tap "Gym", "My gym", "Check in", scan the poster there. Step 3 for a new member ends the same way. True in the app: "Check in" stands under "My gym" (with a shop, the Gym tab opens on "Shop"), and opens MettleUp's own scanner (`apps/mobile/src/shop/ShopScreen.tsx`, `ScanPosterScreen.tsx`).
A2. `CreditsSheet.tsx`: one line under the prices: "Work that you do yourself, without the AI, is free. One message uses 1 credit, for any number of members." True in the code: only the assistant spends (`owner_ai_spend`), and `TOOL_CREDITS.draft_message` is 1. Each row of "Recently used" gets its day (India time, `formatDay(dateISOFromEpoch(at))`).
A3. `execute.ts`, the two lines for a message for later with members who do not have the app: use the WhatsApp button below now, or write to them yourself that day.
A4. `apps/dashboard/public/home/index.html`: "Closed to our staff" becomes "Support access is limited" (Hindi: "सपोर्ट का एक्सेस सीमित"). The text below stays.
A5. HQ `app.js`: the alert card gives the reason and "Try again"; a blocked browser gets the steps (also in the installed app); a browser that can never do it says so, with no "Try again"; while it waits, the card says that HQ is getting alerts ready. In "Needs you", a line whose page is this page (`#needs`) is no link and has no arrow; "Tap one to open it." stands when every line opens a page, "Tap one with an arrow to open it." when only some do.
A6. `deploy/panel/help.js`: an answer of the help AI that is not JSON is logged as "SyntaxError: the answer was not JSON" (D-92, the last place).

## Who sees what

| Who | Sees |
|---|---|
| Member with an iPhone and the app | a way to check in that works |
| Member without the app | the same page as before |
| Gym owner | what costs a credit, what is free, and the day of each use |
| Staff and trainer | the words of a message for later |
| Visitor of our website | a true title |
| HQ (us) | reason, steps, and no dead taps |

## Other side

| One side | The other side |
|---|---|
| A member scans in the app | the panel shows the check-in as today |
| An owner sends a message for later | the app shows it at that time as today |

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| iPhone without the app gets the app | none but one sentence for people who have the app | still works: iPhone without the app gets the app (`linkPages.test.mjs`, `r911-uat.spec.mjs`) |
| Credits are taken and shown | none in numbers, one line and dates | still works: the prices and the members' limit (`ai-questions-uat.spec.mjs`) |
| The message waits and the WhatsApp button opens | none but the words | still works: the message waits and the WhatsApp button opens (`assistant-uat.spec.mjs`) |
| HQ Needs you | lines without a page are no links | still works: a line with a page opens it (`hq-backup-uat.spec.mjs`) |
| A person gets an answer when the help AI fails | none but the log line | still works: a person gets an answer when the help AI fails (`help.test.mjs`) |
