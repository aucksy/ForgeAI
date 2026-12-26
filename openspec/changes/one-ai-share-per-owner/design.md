# Design: one-ai-share-per-owner

- deploy/panel/assist.js `trialOwnerRow(env, phone, month)`: the name of a row in D1 `assist_usage`: `<month>:trial-owner:<code>`. The code is an HMAC with PHONE_CODE_SECRET of the month and the last ten digits of the owner's number. So the table holds no phone number, and each month has another code.
- `monthlyRefusal` refuses when the larger of (this gym's own spend, the spend in the owner's row) is at the share. It gives the row back; '' = this gym is not counted there (paid, unsure, HQ's own allowance, no number, no secret).
- `noteCall` adds the call to that row. The worker's nightly clean-up (03:00 in India) calls `deleteOldOwnerRows`: the rows of the months before go.
- No new table: `assist_usage` has one text key and counts (migration 0015).
