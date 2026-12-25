# Design: terms, link preview, pamphlet, help (R-1248)

Files:
- `docs/legal/terms.body.html` is the source; `apps/dashboard/public/terms.html` and the other public pages come from the same script.
- `apps/dashboard/public/home/index.html`: the line `og:description`.
- `apps/dashboard/public/home/home.js` keeps the word after `?from=` for the visit; `deploy/panel/leads.js` (SOURCES) lets it in; `apps/hq/public/logic.js` (`leadFrom`) turns it into words for `apps/hq/public/app.js`.
- `deploy/panel/helpArticles.js`: 7 articles lose their line `unreleased`. Texts were read against the code of the app 0.86.0 and of the live panel 3358059ff.
- `deploy/panel/helpArticles.test.mjs`: the lock. A reason starts with `off: `, `app <version>: ` or `db <number>: `. The test reads the version in `apps/mobile/app.json` and the live database parts in `docs/release/live-db.json`. The commit that raises the version, or that notes a database part as live, deletes the line in the same commit.
- `deploy/hq/english.test.mjs`: the limit goes from 9,000 to 9,500 letters, because two owner articles add their button names.

The first source of a tab stays: a person who came from a pamphlet and opens another page of the site in the same tab still counts for the pamphlet. A word that is not on the list says nothing.

`TERMS_VERSION` stays: it asks every owner to agree again, and no rule changed.

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| A gym owner asks for a demo on the website | the demo form, R-1248 | still works: the demo form, R-1248 (`apps/dashboard/e2e/landing-lead.spec.mjs`) |
| A member or owner asks the help box | the help answers, R-1248 | still works: the help answers, R-1248 (`deploy/panel/helpArticles.test.mjs`) |
| MettleUp writes a reply in HQ with better English | the reply helper of HQ, R-1248 | still works: the reply helper of HQ, R-1248 (`deploy/hq/english.test.mjs`) |

## Who sees what

| Who | Sees |
|---|---|
| A visitor | the terms and the link preview with the true words |
| A member | 5 more help answers |
| A gym owner | 2 more help answers |
| MettleUp in HQ | which pamphlet brought a gym |

## Other side

| One side | The other side |
|---|---|
| An owner sends the demo form after a scan | HQ shows the request at once with the pamphlet's name |
| A member taps "Ask the desk to add me" | the owner's help now explains the card "Members not on your list" |
