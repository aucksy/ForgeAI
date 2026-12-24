# Design: true words on the two websites (R-1237)

Files: `apps/dashboard/public/home/index.html` (gyms.mettleup.fit) and `apps/dashboard/public/member-site/index.html` (mettleup.fit). Each English line has its Hindi twin in `data-hi`.

Facts, and where they stand:
- Main database in Mumbai; the nightly copy at Cloudflare in many countries, kept 7 days: `docs/legal/privacy.body.html`, sections 5 and 11.
- Sign-in with Google or Apple is needed to start the app: the same notice, section 4A.
- The owner sees each look of MettleUp support with its reason: `apps/dashboard/src/crm/ui/ForgeAccessCard.tsx`. The line names MettleUp support, because a read of the nightly copy leaves no record (the notice says so).
- A message from the panel goes to the app inbox of members who joined in the app.
- The AI Assistant is live since 13 Nov 2026; 100 credits a month for a founding gym is today's promise and does not change.

The words went through Gemini for style (24 Dec 2026, 04:07 IST); each fact was read again after it.

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| A visitor opens a website, in English or Hindi | none: the same tags and places, other words | still works: the website in both languages (`apps/dashboard/e2e/gyms-site-uat.spec.mjs`) |
| A gym owner asks for a demo on the page | none: the form is not touched | still works: the demo form (`apps/dashboard/e2e/landing-lead.spec.mjs`) |

## Who sees what

| Who | Sees |
|---|---|
| A gym owner on gyms.mettleup.fit | eight true sentences in place of old ones |
| A member on mettleup.fit | true sentences about the saved workouts, the sign-in and the photos; on an iPhone, "coming soon" as before |

## Other side

| One side | The other side |
|---|---|
| The website promises where data is kept | the privacy notice says the same; the data agreement names the backup copy |
| The website promises a look at each opening of the records | the admin app shows it, with an alert (R-1224) |
