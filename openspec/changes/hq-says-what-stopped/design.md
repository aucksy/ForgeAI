# Design: hq-says-what-stopped

**D1. The payment look** (`deploy/panel/jobWatch.js`): one row 'job:pay' in the D1 table assist_usage, written at the end of each 10-minute run: the last good end, the first bad one, bad ones in a row. HQ (`deploy/hq/panelWatch.js`) shows a line when the last good end is more than 60 minutes ago. One rule covers a failed run and a run that never started. A run that had links to ask and reached no company is a failed run. No row = no line (the panel before this change).
**D2. The AI money**: the panel writes 'limit:help:<month>' or 'limit:trial:<month>' when a question gets no answer because of the limit. HQ reads this month (India time) only, so the line ends with the month, or with the first question that passes after the limit is raised.
**D3. The billing night**: two KV records, 'billing/daily' and 'billing/links', in the form of cleanup/last. They run at two times, so they never share a record. A line after ONE bad night, because it is about money. Silence of the daily job for 54 hours is a line too. The links job is silent while online buying is off, so its silence says nothing. It failed when the links could not be read or the company could not be reached.
**D4. The AI cost of the month**: the 4 parts that System shows, added. Mark: ₹2,000, var AI_MONTH_TELL_INR changes it. An answer of the English helper without usable text costs money too, so it counts now.
**D5. Prices**: `rupees()` of the gym page and of HQ show the paise when there are some. "about ₹1,333 a month" stays without paise.
**D6. Razorpay look in the cloud**: no keys on our own push or a hand start = red. A fork or a pull request = it says so and passes.
**D7. Libraries** (`scripts/ci/library_look.py`, library-look.yml): only what is in our products, HIGH and CRITICAL, and a package that a stranger took over. The cloud prints a number and no name, because the repository is public.

**Impact map**

| Place | Why | What stays |
| --- | --- | --- |
| HQ System, "AI cost" | The same function gives the numbers | Same rows, same total |
| HQ red number, sound, pop-up | 4 new keys | Each rings once |
| AI alarm (aiAlarm.js) | It reads 'service:*' rows of the same table | Untouched |
| Trial gyms' limit | It reads rows by their exact month name | Untouched |
| Search engines (price range of a gym) | The same `rupees()` | The exact price now |

**Traps.** D1 allows 50 calls for each run: the payment look uses at most 40, so one more is safe. When D1 itself is down the row cannot be written; the outage watch tells that.
