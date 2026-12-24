# Design

## Picks

| Question | Pick | Why |
|---|---|---|
| Which Worker | An own one: `deploy/mail`, name `mettleup-mail`, binding `WEB` only, no web address | No HQ deploy can take the handler away; a heavy email never touches HQ. The ring is HQ's own: it reads the row |
| Where it is saved | D1 `forgeai-web`, table `feedback`, `source` 'email', open `status` 'mail' | No database step. With its own status, the counts and lists of status 'new' never read these rows |
| Order | Headers saved, Gmail, then the text | The heavy part comes at the end |
| Reader | Our own, below | |

**Reader: own or `postal-mime`?** `postal-mime` 4.3.0: right for nearly every email, no dependencies, but 15 files and about 230 KB of a stranger's code. Own: headers, first plain part, else stripped HTML, in about 50 lines; an odd email may show no
text, and Gmail has it. **Pick: own**, because no files are needed. A try on 24 Dec 2026 (laptop, not Cloudflare): same text as `postal-mime` in 5 of 5 plain-text samples; 60 KB took about 3 ms; 6 hostile inputs at most 10 ms.

## What is proven about Cloudflare (read 24 Dec 2026)

- Email Routing keeps nothing and never tries again. With today's rule a "not now" of Gmail reaches the sender's server as a temporary error (421 or 451). [Docs, lifecycle and postmaster]
- **When a Worker throws: not proven.** The docs of the handler say temporary `4xx`. A report in Cloudflare's forum ("Is it possible to return a transient failure from an Email Worker?", 599938; read only through a search summary) says the sender got the
  final error `521 Upstream error`. `forward()` has no documented way to tell "not now" from "never". Another report says that Cloudflare calls a failed Worker 3 times. So task 5.3 tests it, and a final error stops the plan.
- Cloudflare itself refuses an email that fails the check when the sender's own policy says so. The Worker sees the rest. [Docs, lifecycle]
- Free plan: 10 ms processor time for a run; too much ends it (`EXCEEDED_CPU`). The docs do not say what the sender gets then. Task 5.4 tests it.
- **Not in the docs:** that `message.raw` can still be read after `forward()`, also after a failed one. Tasks 5.2 and 5.3 test it.
- Free D1: 5 million rows read a day, for all of MettleUp's web database.

## The way of one email (`deploy/mail/worker.js`)

`async email(message, env)`. No `ctx.waitUntil`, no `reply`, no `setReject`, no `fetch` handler.

1. **Save** from `message.headers` only (wait at most 5 seconds).
2. **Forward** to `FORWARD_TO` = 'simpleapps108@gmail.com' (contact@ goes there today; task 5.1 checks it). It worked: `UPDATE ... SET app = 'copy sent'`. It failed: remember that and go on.
3. **Text**, only when this run or an earlier one saved a row that has no text yet: read at most 65536 bytes of `message.raw`, `reader.cancel()`, `readMail`, fill the row. An error here is logged and goes no further.
4. The forward failed: throw `new Error('not forwarded')`, never the words of Gmail or Cloudflare: Cloudflare can write that error in its log.

A retry whose row says 'copy sent' ends at once: no second copy in Gmail, no error. A retry whose row says 'copy waits' forwards again.

| Stop at | HQ has | Gmail has | What the sender's server does |
|---|---|---|---|
| In 1, by an error of the database | Nothing; log "not saved" | The copy (2 goes on) | Nothing. As today |
| In 1, killed | Nothing or the headers | Nothing | Tries again, if the error is temporary (5.3) |
| In 2, Gmail says "not now" or "never" | Headers and text | Nothing yet | Tries again, if temporary; after days it tells the sender "not delivered". The row stays |
| Between 2 and the update | Headers, 'copy waits' | The copy | If it tries again, Gmail gets a second copy |
| In 3, killed after the copy was sent | Headers; "HQ has no text of this email. It is in the copy in Gmail." | The copy | Not known (5.4). If it tries again, the run ends well at once |
| In 3, killed after a refused copy | Headers, same words | Nothing yet | Tries again, if temporary: forward and text once more |
| 1 and 2 both fail | Nothing | Nothing | Tries again, if temporary |
| Limit reached | No row | The copy | Nothing |
| While this Worker is deployed | The next email gets the new version | same | A cut-off run is like "killed" |

The log holds one word (`saved`, `again`, `limit`, `not saved`, `not forwarded`, `no text`), never an address, a subject or a word. `wrangler.jsonc`:
`"observability": { "enabled": true, "logs": { "invocation_logs": false } }`, because Cloudflare's own line for each run holds sender and receiver.

### The row

`at` now; `source` 'email'; `screen` 'mail/contact'; `status` 'mail'; `app` 'copy waits' or 'copy sent'; `device` = the **envelope** sender `message.from` in small letters (200), used for the limits only;
`input` = the kind; `ip_hash` = 'mail:' + key; other columns empty. `text`:

```
From: <name>
Address: <address in the From header>
Answer to: <address in Reply-To, else Address>
Subject: <subject>
Proven: yes | no

<text, or nothing>
```

Header values: coded words decoded, control characters and the marks U+202A to U+202E and U+2066 to U+2069 removed, white space to one space, at most 200 letters. So a typed subject makes no line of its own.
Text: `readMail`, the same marks removed, at most 4,000 letters. `Proven` is 'no' until step 3 reads the **first** `Authentication-Results` field of the raw email. It is 'yes' only when that field names `mx.cloudflare.net` and `dmarc=pass`, the `header.from=` beside it is the domain of `Address`, and the From header holds one address only.
Addresses and results are read after (comments), also nested ones, and "quoted words" are taken out, in one pass; what never closes runs to the end.

**Key:** SHA-256 of a JSON list of the values as they came, never decoded: `message.to`, Message-ID, From, Date, Subject (missing = '').

**Kind**, from the headers in step 1, so it is there also when the text cannot be read:
- **robot:** `message.from` empty or '<>'; or the part before @ of From or `message.from` is mailer-daemon, postmaster, no-reply, noreply, do-not-reply or donotreply; or `Auto-Submitted` other than 'no'; or `Precedence` bulk, list or junk;
  or `List-Id` or `List-Unsubscribe`; or Content-Type `multipart/report`.
- **doubt:** `Authentication-Results` starts with `mx.cloudflare.net` and its first `dmarc=` is 'fail', or its first dmarc, spf and dkim are all not 'pass'. This joined header is used only to take the ring away, never to call a sender proven.
- **person:** all others, also without a result.

### Saving: one database step

`?1` at, `?2` text, `?3` envelope sender, `?4` 'mail:' + key, `?5` kind, `?6` 24 hours before, `?7` '@' + domain of `?3`, or '' for a public one (gmail.com, googlemail.com, yahoo.com, yahoo.co.in, yahoo.in, outlook.com, hotmail.com, live.com, icloud.com, me.com, rediffmail.com).

```sql
INSERT INTO feedback (at, source, text, app, device, screen, status, ip_hash, input)
SELECT ?1, 'email', ?2, 'copy waits', ?3, 'mail/contact', 'mail', ?4, ?5
WHERE NOT EXISTS (SELECT 1 FROM feedback WHERE ip_hash = ?4)
  AND (SELECT COUNT(*) < 3000 AND COALESCE(SUM(length(text)), 0) < 4000000
         AND COALESCE(SUM(same AND status = 'mail'), 0) < IIF(?5 = 'person', 400, 200)
         AND COALESCE(SUM(same AND at > ?6), 0) < IIF(?5 = 'person', 200, 50)
         AND COALESCE(SUM(same AND at > ?6 AND device = ?3), 0) < 10
         AND (?7 = '' OR COALESCE(SUM(same AND at > ?6 AND substr(device, -length(?7)) = ?7), 0) < 20)
       FROM feedback WHERE ip_hash >= 'mail:' AND ip_hash < 'mail;')
-- same: (input = 'person') = (?5 = 'person')
```

`meta.changes` 0: read the row by `ip_hash`; found = `again`, not found = `limit`.

| Limit | Persons | Robots and doubtful, together |
|---|---|---|
| One envelope address, 24 hours | 10 | 10 |
| One domain, not a public one, 24 hours | 20 | 20 |
| All, 24 hours | 200 | 50 |
| All that wait | 400 | 200 |
| All that HQ keeps, closed ones too | 3,000 emails or 4 million letters, both groups together | |

A forged From does not use up the places of the real owner: the envelope address counts, and an email that fails the check counts among the doubtful ones. A flood from 10 or more domains can still fill the persons' places of a day; then HQ says so and Gmail has the copies.
The letters: 3,000 of the biggest emails would be over 40 MB, and the nightly copy of the web database is one text of at most 25 MB.
At most 3,000 rows are read for one email. After a `limit` the Worker's memory keeps that address, domain or "all" of that kind for 10 minutes; the database is then asked only for the one row with the key of the email, so that an email that is saved already is updated and never sent two times.

## HQ (deploy/hq, apps/hq)

- `web.js`: `webNeeds` counts the rows with status 'mail' (at most 600): `mailsWaiting` (person), `mailsQuiet` (others). `mailFull`: 400 persons wait, 200 came in 24 hours, or 3,000 emails or 4 million letters are kept.
  The last three read all emails, so they are counted one time in 10 minutes (kept in memory; "Delete" clears it): 3,000 rows each minute would be 4.3 of the 5 million free rows of a day.
  All its other counts ask by the statuses they have today, so they never read a mail row. The date is made in SQL (`strftime`), without `bind`.
  `webTotals` and `listFeedback` leave `source` 'email' out of "Everything" and each status. `status: 'mail'` is their own list: waiting persons first, then other waiting ones, then closed; newest first; 500.
  `setFeedbackStatus` takes 'mail' only for a row with `source` 'email'. `deleteMail(db, id)` deletes one such row.
  `nightlyWeb` also deletes: 'spam' with `sorted_at` older than 30 days; robots with `at` older than 30 days. The 1-year rule stays.
- `api.js`: the three fields in `/api/needs`; the list of emails has `more: true` when there are more than 500, and the page says "Showing the first 500 emails."; `POST /api/mail/delete` `{ id }`, log line `mail_delete` with the id only (in the Log page's words of `logic.js`: "Deleted an email from HQ").
- `logic.js` `needsLines`: after `calls`: `mails`, "Answer 1 email to contact@mettleup.fit" / "Answer 2 emails to contact@mettleup.fit"; `mail-full`, tone bad, "HQ can take no more emails now. New ones may be only in Gmail. Delete some to make room." (true for each of its reasons);
- Short words (24 Dec 2026, after the join with the alerts of R-1245): `subject` = "1 email to answer" and "HQ has no room for more emails". An alert on a phone and the subject of an alarm email use them: they hold no web address and no full stop in the middle.
  after `feedback`: `mail-quiet`, "Look at 1 email from a robot or a sender that failed the check" / "Look at 2 emails from robots or senders that failed the check". All go to `#feedback/mail`.
  `needsTotal` counts `mailsWaiting` and `mailFull`, not `mailsQuiet`. `needsRose` knows `mails` and `mail-full`, never gives `mail-quiet`.
- `needsMail.js`: `mails` and `mail-full` in `read` and in the list for `needsLines`: counts only. `mail-full` goes out one time, and again only after there was room; under the one-hour limit and the night. When `calls` rose, the one-hour limit does not stop the email; the night does. New words in the email and on "Needs you":
  "at most one an hour, sooner when an owner cannot sign in, and none from 10 pm to 8 am."

**The card** (`mailCard`, in the choice "Emails" after "Asks for a call")

| Part | Words |
|---|---|
| Top line | "Waiting" / "Done" / "Not real", the time, "Email to contact@mettleup.fit"; for a robot "From a robot" |
| Proof | Unless `Proven` is yes: "Sender not proven" |
| Head | The subject, or "No subject"; "From: Asha, asha@example.com" |
| Text | As plain text in the box of a feedback text; nothing in it can be tapped. Empty: "HQ has no text of this email. It is in the copy in Gmail." |
| Gmail | 'copy sent': "Files and the rest of a long text are in the copy in Gmail." 'copy waits': "Gmail has not taken the copy yet. Files are only in that copy." |
| Other answer address | "Your answer goes to another address: x@example.com." |
| Always | "Anybody can write a name in an email. Before you give a code, or change or delete something, call the number that is saved for the gym." |
| Buttons | Waiting: "Answer", "Done", "Not real". Closed: "Put it back". Always "Delete", which asks "Delete this email from HQ? The copy in Gmail stays. Delete it there too if the person asked for it." |
| No good address, or a robot | No "Answer"; for no good address "This email has no address to answer to." |

"Answer": `mailto:` + address + `?subject=` + `encodeURIComponent("Re: " + subject)`, one "Re: " only. Address only if `/^[A-Za-z0-9._+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/` (no `%`, no comma). It does not close the card.
Under the heading: "Emails to contact@mettleup.fit. “Answer” opens your mail program. Then tap “Done”." Empty list: "No emails here." "Needs you" with only things to read: "Nothing to do. Only messages to read."

**A person asks us to delete their emails:** "Delete" on each card, and the same emails by hand in Gmail. The nightly copy keeps them for up to 7 more days, as the privacy page says for other data.

**Source of truth:** the row in D1. HQ asks each minute; the list is read fresh on opening and after each button. HQ is a web page: no difference between Android and iPhone.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Aakash in HQ | The line, the card, the quiet line | Answer, close, put back, delete |
| Aakash in Gmail | The copy with its files, when Gmail takes it | As today |
| A person who writes | Nothing new | Write, get his answer |
| Member, gym owner, staff, trainer | Nothing new in their apps | - |
| A reader of the privacy page | What we keep of an email and how long | Ask us to delete it |

## Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| A person writes | Aakash | The line and the card | HQ open: sound, pop-up. HQ closed: email of HQ | Open: 60 seconds. Closed: within 10 minutes if none went out in that hour, not from 10 pm to 8 am; Gmail can delay it |
| A robot writes, or a sender fails the check | Aakash | The quiet line | No ring | 60 seconds |
| An owner asks for a call | Aakash | As today | The email of HQ skips the hour | Within 10 minutes, not at night |
| Aakash answers | The person | His email | His mail program | As today |
| "Done", "Not real", "Delete" | nobody | - | - | - |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| `web.js`, `api.js`, `logic.js` | "Needs you", feedback, calls | still works: the other lines and lists | `hq.test.mjs`, `logic.test.mjs` |
| `needsMail.js` | The email of HQ | still works: the email of HQ | `needsMail.test.mjs`, `hq-system-uat.spec.mjs` |
| `nightlyWeb` | Feedback, calls, demo requests | still works: the nightly clean-up | `hq.test.mjs` |
| `backup.js` `copyWeb` (no change) | The nightly copy: one text of all rows | still works: the nightly backup | `backup.test.mjs` |
| `deploy/panel/feedback.js` `dayCounts` | Help and feedback of both apps | still works: help and feedback | `feedback.test.mjs` |
| `scripts/feedback.py` | Sorting feedback | still works: sorting feedback | `scripts/ci/test_contact_mail_scripts.py` |
| `scripts/ci/deploy_gate.py` | Deploys of panel, HQ, gate | still works: the deploy check | `test_deploy_gate.py` |
| Privacy page, `TERMS_AGREED_VERSION` | The terms tick of the member app | still works: the terms question | `termsReask.test.ts`, `joinAgreement.test.ts`, `dataFlows.test.ts` |
| The Cloudflare rule | The Gmail copy | still works: the copy in Gmail | live, task 5.2 |

## Going live and the way back

The privacy words go in under the date of 21 Dec 2026, as "Added after that, for people who write to us or ask us for a call" (changed 24 Dec 2026). So no member is asked to agree again: the lines are not about what the member app keeps. A find: today's page does not name Gmail as a place where emails to us are kept.

Claude deploys `deploy/mail` by hand (`npx wrangler deploy` there) from a fresh copy of main, each time with the owner's yes. `deploy_gate.py` knows the name `mail`. Order: panel with the privacy page, HQ, `deploy/mail`, test address, contact@.
The rule is made by hand; `wrangler.jsonc` never gets `addresses`, because then a deploy would change live mail by itself.

**Way back:** set the one rule of contact@ back to "Send to an email" with the old address. Nothing else has to change; saved emails stay in HQ.

**Left as a risk:** when the 100,000 free requests of a day are used up, this Worker may stop too; the docs do not say. HQ's weekly check of that limit stays.
