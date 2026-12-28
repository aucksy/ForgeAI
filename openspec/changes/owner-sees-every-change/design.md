# Design: owner-sees-every-change

**D1. The list** (0221, `owner_hq_access`): a swap on the live text adds 15 kinds. A line that HQ wrote first and could not save after that (`<kind>_not_saved`, same gym, same detail, within 2 minutes) is no change, so it is left out: only the newest line before it. A delete request for one member goes out as `delete_request_added_member`.

**D2. The reason:** goes along for `hide_gym_page`, `show_gym_page` and `reject_payment`, and for the old kinds, as before; HQ says at these boxes that the owner reads it. For the others the note was written for MettleUp, so the server sends none.

**D3. Words** (`ACTION` in hqAccess.ts): one simple sentence for each kind. A kind that the panel does not know stays "MettleUp made a change to your gym".

**D4. Test link** (`CAN_PAY` in payFeed.js): a request with a company, a mode that is not live, and no UPI ID of the gym is not read, and gets no mark. A second ask for the same dues puts the gym's UPI ID of now on the request (`createRequest` in pay.js); then it goes. A request with no UPI ID and no company yet waits 30 seconds, because its link is made right after it.

**D5. HQ Log words:** "every look at a gym in HQ. A look or a change made straight in the database is not in this list."

**Order of the live steps:** any. The old panel shows the new kinds as "MettleUp made a change to your gym"; the new panel works with the old list.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | More lines on "MettleUp access" | Read |
| Front desk, trainer | Nothing: the list is for owners | Nothing new |
| Member | No pop-up for a request that only has a test link; the request still stands in the app with "Test mode: no real money moves." | As before |
| HQ | One more sentence on the Log page | Nothing new |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| MettleUp changes something at a gym | The owner | The list on Help and feedback | When the page opens |
| The desk makes a fee request with a real way to pay | The member | The pop-up, as before | Within a minute; a request with no UPI ID and no link yet waits 30 seconds first |
| The gym changes its UPI ID and the desk asks again | The member | The same request shows the new UPI ID | When the member opens it |
| MettleUp writes down a delete request | The owner | A line of its own: the gym, or one member | When the page opens |

## Impact map

| Touched part | Also used by | Still works: scenario and proof |
| --- | --- | --- |
| "MettleUp access" (hqAccess.ts, 0221) | the support access lines in the same list | the support access lines keep their words and order: forgeaccess.spec.mjs J51c, access-card-states-uat.spec.mjs |
| A fee request asked again (createRequest in pay.js) | the payment link, a changed amount | the same link stays and no second link is made; a changed amount still closes the old one: pay.test.mjs, payAngles.test.mjs, payBudget.test.mjs |
| The feed of fee requests (payFeed.js) | the pop-up "please pay" in the member app | the "please pay" pop-up goes for a live link, a UPI ID or no link, once: payFeed.test.mjs |
| HQ pages (app.js): Log, trial, plan, sign out | none: words only | the HQ tests of the cloud run |
| Help articles (helpArticles.js) | the help answers of the assistant | the help answers read the same articles, under the limit of letters: helpArticles.test.mjs |
| The old file 0097 | none: a comment only | nothing to test |
