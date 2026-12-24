# Sign-in codes by WhatsApp: set-up

**What it does.** A gym owner or desk person who forgot their PIN taps "Forgot your PIN? Get a code on
WhatsApp" on the sign-in screen, gets a 6-digit code on WhatsApp from MettleUp's number
(+91 86905 60741), types it, and picks a new PIN. A new gym owner gets the same kind of code at "Set up a
new gym", which proves the number is real, so one number gets one free trial.

**Today it is switched off.** The screens look exactly as before until the steps below are done.

## Your 3 steps (about 10 minutes)

1. **Make a "system user"** (a robot account that can send messages for MettleUp).
   In Meta Business Settings (business.facebook.com/settings) for "Aakash Pahuja's Business":
   Users -> System users -> Add -> name it `mettleup-sender`, role **Admin**.
   Then "Assign assets": give it the app **MettleUp** (full control) and the WhatsApp account
   **MettleUp** (full control).
2. **Make a permanent token** for that system user: "Generate new token" -> app **MettleUp** ->
   expiry **Never** -> tick the two permissions **whatsapp_business_messaging** and
   **whatsapp_business_management** -> Generate. Copy the token (it is shown once).
3. **Put two secrets in GitHub** (github.com/aucksy/ForgeAI -> Settings -> Secrets and variables ->
   Actions -> New repository secret):
   - `WHATSAPP_TOKEN` = the token from step 2
   - `WHATSAPP_PIN` = any 6 digits you choose (it protects the number; keep it somewhere safe)

Also still open on Meta's side (from 6 Nov): "Business info missing" on the WhatsApp payment
settings (legal name, address, business purpose). Messages cannot be paid for until it is filled in.

Then **tell Claude**: "WhatsApp secrets are in".

## What Claude does after that

1. Runs the GitHub workflow **WhatsApp set-up** (Actions tab): it registers the number with WhatsApp,
   prints the number's and the `login_code` template's status, and puts the token into the MettleUp
   Worker. The token and PIN are never printed.
   If Cloudflare refuses (the stored Cloudflare token is read-only), Claude makes a Cloudflare token
   with "Workers Scripts: Edit" in your Cloudflare account, or puts the secret in directly.
2. Makes a random code secret and puts the SAME value in two places: the Worker secret
   `PHONE_CODE_SECRET`, and the gym server row `phone_code_settings` (after your yes to apply
   migration 0061). Both always change together: with two different values all gyms count as one internet
   address again (migration 0178), with no error. After a change run
   `select count(distinct ip) from (select ip from gym_access_log order by at desc limit 20) x;` (one = wrong).
3. With your yes: applies the gym server change `supabase/migrations/0061_phone_codes.sql` and the
   Worker's table `deploy/panel/migrations/0012_phone_codes.sql`, then deploys the admin app and Worker.
4. Tests it with one real code to your phone, then switches on the new-gym check
   (`signup_check_required = true`) once a sign-up works end to end.

## Money limits (on the server, cannot be skipped by the app)

- One number: at most 1 code a minute, 3 an hour, 5 a day.
- One internet address: at most 10 codes an hour.
- Everyone together: at most 200 codes a day (`PHONE_CODE_DAILY_CAP` in deploy/panel/wrangler.jsonc).
  When reached, sending stops until midnight India time, the screens hide the WhatsApp option, and
  the Worker log says "DAILY CAP REACHED".
- Only Indian mobile numbers (+91, 10 digits, starting 6 to 9).
- Forgot PIN sends only to numbers that belong to an owner or desk person. Everyone sees the same
  answer ("If this number has an account, a code is on its way"), so nobody can find out who has an
  account.

## Switches

- Off at once: Worker var `PHONE_CODES` = `off` (deploy/panel/wrangler.jsonc), then deploy.
- Daily cap: `PHONE_CODE_DAILY_CAP`.
- New-gym check required or not: `update phone_code_settings set signup_check_required = true|false;`
  (gym server SQL editor). Note: while it is on, the cloud phone tests that make gyms without a code
  get "PHONE_CHECK".

## "Verify with WhatsApp" (8 Nov 2026): the person sends US the code

Meta blocks every message we send (131042), but messages people send to us are free and still arrive. So the
panel can ask the person to send "MettleUp code 123456" to our business number instead (deploy/panel/phoneInbound.js,
apps/dashboard/src/crm/auth/WhatsAppVerify.tsx). It gives the same proof as before; the gym server needs no change.
LIVE since 8 Nov 2026 (owner yes, R-405). How it was switched on (all live steps, in this order):

1. D1: `npx wrangler d1 execute forgeai-web --remote --file migrations/0013_phone_inbound.sql` (from deploy/panel).
2. Secret `WHATSAPP_APP_SECRET` (Meta app -> App settings -> Basic -> App secret): `npx wrangler secret put
   WHATSAPP_APP_SECRET`. Required: without Meta's signature anybody could post a fake "message from your number".
   `PHONE_CODE_SECRET` must exist too (it does if the old way was set up).
3. Meta app -> WhatsApp -> Configuration -> Webhook fields: subscribe to `messages` (the callback is already
   https://app.mettleup.fit/api/whatsapp/hook).
4. wrangler.jsonc var `WHATSAPP_INBOUND_NUMBER` = the business number people send to (digits, 91 + 10 digits), then
   deploy the panel Worker. `/api/phone-code/status` then answers `{available: true, mode: "inbound"}`.
Off again, on purpose: `PHONE_CODES` = `off`, then deploy. This is the one switch: the alarm below then stays quiet. An
empty `WHATSAPP_INBOUND_NUMBER` counts as a lost setting and starts the alarm.

## The alarm (F551, 23 Dec 2026)

Every 10 minutes HQ asks the panel `https://app.mettleup.fit/api/whatsapp/status` (open to all: no person, number or count
in it). After 2 bad answers in a row the owner gets one email from alarm@mettleup.fit, a reminder each 24 hours, and one
email when it works again (at most one such pair a day for each fault). HQ shows a red line. GitHub's outage watch asks the same address by
itself and opens an "outage" issue, so an alarm also comes when HQ or the email fails.

| Word | What it means | What to do |
|---|---|---|
| `silent` | 5 or more people started to verify after the last message that reached us, and none came | Send "hello" from a phone to our number and open the address again: a new `heardAt` = messages come. If not: WhatsApp Manager (a warning on the number), then Meta app -> WhatsApp -> Configuration (the webhook address and the field `messages`), then the Worker log for "bad signature" (`WHATSAPP_APP_SECRET` changed) |
| `setup` | `WHATSAPP_INBOUND_NUMBER`, `PHONE_CODE_SECRET`, `WHATSAPP_APP_SECRET` or the database binding `WEB` is missing | Put it back and deploy the panel Worker |
| `database` | The small database (D1 `forgeai-web`, table `phone_inbound`) cannot be read | Cloudflare status page, then the D1 page of the account |
| `number` | Meta says that our number is DISCONNECTED, BANNED or DELETED | WhatsApp Manager -> Phone numbers |
| `status` (only from GitHub's watch) | The address itself answers 500 or more, so nobody can tell | The Worker log of the panel, then the last panel deploy |
| `token` (in `replies`) | Meta refuses `WHATSAPP_TOKEN` (or it is missing). People can still verify; they get no answer in WhatsApp | A new permanent token (step 2 at the top), then `npx wrangler secret put WHATSAPP_TOKEN` in deploy/panel |

`sure: false` = "I cannot know": Meta did not say how the number is, or there is no message and no try in the last 2 days.
The Worker log has the reason ("[whatsapp-status]"). `silent` ends only with a new message. `keyOk: true` = Meta took our key;
this alone ends `token`. A new message shows in the answer after up to 60 seconds, Meta's word after up to 5 minutes.

Not seen by any of this: D1 refuses writes (the free daily limit of the account; it ends at 05:30 India time). Reads still work, so
the answer looks well, also to GitHub's watch. Cloudflare sends its own email when the limit is reached; the Worker log says
"[phone-inbound] D1 could not be used".

Our own iPhone and Android tests start tries and never send. They use the numbers 9876500100 to 9876500199 only
(deploy/panel/robotPhones.mjs); their rows are marked `robot-` and the alarm leaves them out. Tries before 24 Dec 2026, 06:00 India
time are never counted (`COUNT_FROM`). A new test that starts a real try takes a number from there.

The alarm keeps two entries in HQ's KV store (binding BACKUP): `alarm/whatsapp-down` and `alarm/whatsapp-replies`, times in
milliseconds (deploy/hq/whatsappAlarm.js). To see the real email: set the first one to
`{"badSince":<ms>,"why":"silent","badRuns":1,"checkedAt":<ms, 10 minutes ago>,"told":false,"test":true}`; within 10 minutes the
email comes with "TEST: " before its subject, and the entry is gone.
