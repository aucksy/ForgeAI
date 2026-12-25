# Design: ios-store-review

Every choice is made here; tasks.md only carries it out. Round 2 (21 Dec 2026, code cad85052d) answered the critic and
promises reviews. Round 3 (25 Dec 2026, code e41d90831) corrects every part, the shared files and the tables below; review.md
"Round 3" lists the finds.

## A. Part 1: "Delete my account" also removes the Apple link (Apple 5.1.1(v))

### A1. Today (read on e41d90831, 25 Dec 2026)
- Settings > Your data > Backup and restore > "Delete my account" (AccountCard.tsx `remove`) and Settings > "Erase or
  start over" > "Delete my account" (DataCard.tsx `onChoose('phone-and-account')`, then `runErase`) both call
  `useAccount.getState().deleteAccount()` (store/accountStore.ts) -> `deleteAccount()` (cloud/account.ts): stop the copy
  and wait (fail -> resume, throw), `apiAccountDelete()` (RPC `member_account_delete`), then `forgetAccountHere()` (copy
  tables, LAST_USER_KEY, MERGE_PENDING_KEY, `signOutAccount()`). Answer 'deleted' or 'kept' (gym role login).
- Today's guards against late writes, which this change keeps: `busy` in the store (no sign-in, bring-back or dead-account
  look beside a delete); `deadAccountLook()` is waited for first; `copySitting()` (another value = erased, signed out or
  signed in again: a slow copy stops); `forgetSession` drops the client, so a late renewal writes no sign-in back;
  `forgetAccountHere()` runs only after the server said that the account is deleted, reset or gone.
- The under-18 delete: `startUnder18Delete` (cloud/under18Run.ts) after "Delete and continue" (cloud/under18Ask.ts),
  retried on every app open and after "Sign in once to delete" (accountStore.ts `signIn` runs `runUnder18Job`).
- Nothing anywhere tells Apple. Apple's user id stays in the iPhone keychain (APPLE_USER_KEY) after sign-out and delete,
  and also after a refused sign-in with ANOTHER person's Apple ID (it is written before `adoptSignIn` decides).
- At every iPhone start `checkAppleSignInAtStart()` signs out when Apple says "revoked". After an under-18 revoke whose
  delete is still to do, that would take away the sign-in that the delete needs (A2 closes this).

### A2. Decision: ask Apple for a one-time code at delete time; the Worker deletes, then revokes; nothing is stored
Chosen over R-1057's stored refresh token (proposal, Mentor view). "Apple account" below = `isAppleAccount()`: the
signed-in user has an identity with `provider === 'apple'` (read with `getSupabase().auth.getUser()`, at most 8 s); when
that read fails or takes longer, it counts as an Apple account only if the stored account's `way` is 'apple' (every Apple
account has it). APPLE_USER_KEY never decides it (second review, find 5): older builds saved it before the account was let
in, so it can be another person's. It exists on iPhone only: its helper does nothing on Android.

Delete my account (both entry points), in this order inside `deleteAccount()`:
1. `sitting = await copySitting()`. Stop the copy and wait, exactly as today (a running copy that does not finish ->
   resume, throw, nothing changed).
2. Read "Apple account" (above) and, on iPhone, the session (`auth.getSession()`).
3. Not an Apple account -> today's direct `apiAccountDelete()`. appleLeft = false.
4. Apple account on Android -> today's direct delete. appleLeft = true (W4).
5. Apple account on iPhone, no session -> today's direct call without Apple's sheet. When it fails, ask
   `apiAccountState(userId, 8000)` before giving up: 'gone' or 'reset' -> done as 'deleted', appleLeft = true; else today's
   words show ("Sign in again"). With a session -> `AppleAuthentication.signInAsync({ requestedScopes: [] })` (Apple's
   sheet; no nonce). Closed (ERR_REQUEST_CANCELED) -> resume the copy, throw `AccountError(ACCOUNT_WORDS.appleClosed)`:
   nothing changed. Any other error, or no `authorizationCode` -> today's direct delete, appleLeft = true (W3).
   The sheet can stay open for minutes. So after it, on every way that goes on: `haltCopyAndWait()` once more, and
   `(await copySitting()) === sitting`. If either is false -> resume, throw `copyFailureWords('offline')`: nothing deleted.
6. With Apple's `authorizationCode`: POST `https://app.mettleup.fit/api/account/delete-apple` `{ code }`, header
   `Authorization: Bearer <session.access_token>` (the session read again now, it can have been renewed), 45 s timeout
   (longer than all steps of the Worker together, A3). The Worker deletes the account and THEN revokes, so Apple is never
   told about an account that stays. Answers:
   - `{ ok: true, account: 'deleted'|'kept', revoked: true }` -> done, appleLeft = false.
   - `{ ok: true, account, revoked: false }` -> done, appleLeft = true.
   - 503 `{ error: 'OFF' }` (the Apple key is not set), or 404 (the live panel does not have this route yet) -> today's
     direct delete, appleLeft = true.
   - `{ ok: false, failure }` -> f = 'signed-out' for 'sign-in', else 'offline' (the app's own names; there is no 'server' in
     SendFailure). 'sign-in' can also mean that an earlier delete went through and its answer was lost, so ask
     `apiAccountState(userId, 8000)` first: 'gone' or 'reset' -> done as 'deleted', appleLeft = true. Else nothing was
     deleted: resume the copy, throw `copyFailureWords(f)`. For 'server' the state is not asked.
   - 504 `{ error: 'NOT_KNOWN' }` (the delete had no clear answer in time, A3), a timeout, no answer, or an answer that
     cannot be read -> it is not known (`endOfLostDelete`). The Worker can still be at work, so ask `apiAccountState(userId,
     8000)` every 5 s until 40 s after the sending, and stop at the first clear end:
     - 'gone' or 'reset' ('reset' also means that the user no longer exists) -> done as 'deleted', appleLeft = true;
     - 'here', and this phone had sent something (`readState()` is not empty), and `apiCopyCount()` says 0 items -> the login
       is also a gym's: ask the state once more (the account can go between the two questions). 'here' -> done as 'kept',
       'gone' or 'reset' -> 'deleted'; appleLeft = true in both.
     Still no end after 40 s -> resume, throw `copyFailureWords('offline')`. A retry asks Apple again. All this time `busy`
     stays true: the button on Backup and restore says "Working…" and cannot be tapped; the erase says "Erasing…" as today.
7. After a done delete: `forgetAccountHere()` as today (one call for all ways: deadAccount.test.ts counts them). Return
   `{ what: 'deleted'|'kept', appleLeft }`.
Also: `signOutAccount()` removes APPLE_USER_KEY inside the `forgetSession` callback, after `setMeta(NEEDS_SIGN_IN_KEY, '')`:
before the wait for the server, so an app closed in that wait leaves nothing. This covers sign-out, delete, the dead
account, the under-18 delete and the erase. `signInWithApple()` writes APPLE_USER_KEY only AFTER `adoptSignIn` let the
account in: a refused Apple ID never makes a Google member look like an Apple member.

The answer was lost AND no question gets an answer -> the app says "not deleted" though the account can be gone. Two things put
it right (second review, find 1: without them she could be locked out of her own workouts by "another person's workouts"):
- She taps delete again: the sign-in is refused, the state is asked (steps 5 and 6), and the delete ends as done.
- `checkAppleSignInAtStart()` after "revoked" asks `apiAccountState(userId, 8000)` first. 'gone' or 'reset' ->
  `lookForDeadAccount()` (it also clears the owner mark LAST_USER_KEY, so her next sign-in is let in). 'here' -> sign out as
  today. No clear answer -> return false; the next start tries again.
The direct delete of any account asks the same question when the server answers 'signed-out' (same lost answer, same harm).

Under-18 delete (L3):
- `startUnder18Delete`, a NEW job only (never for a job that still runs): the job is saved AT ONCE (with `appleLeft: true`
  when the stored `way` is 'apple'), so an app closed in the first seconds still deletes. Then `isAppleAccount()` (up to 8 s);
  when true, `appleLeft: true` is saved before Apple's sheet, so an app closed on the sheet still says the Apple line.
- Then, only when `apple`, on iPhone, with a live sign-in: Apple's sheet. Code -> POST
  `https://app.mettleup.fit/api/account/apple-revoke` `{ code }` (15 s). `revoked: true` -> read the job again and save it
  with `appleLeft: false` (never the older copy: another run may have moved it on; no job any more -> save nothing).
  Closed sheet, error or any other answer -> nothing to save. Then `runUnder18Job` as today. Android and a signed-out
  phone: no sheet.
- Revoking first is safe only because `checkAppleSignInAtStart()` returns false while the under-18 job's `account` is
  'todo'. Without that line the next start signs her out ("revoked") and the delete can never run by itself.
- "Sign in with Apple" on the under-18 card makes a new link at Apple. So accountStore `signIn`, in its under-18 part,
  after `signInBy` and before `runUnder18Job`: `if (opts.way === 'apple') await noteUnder18AppleLeft()` (saves
  `appleLeft: true` on the job).
- `appleLeft` is an additive field in under18Job.ts, so the 'deleted' line keeps the Apple line after a restart. The
  app-open retries and "Sign in once to delete" never show Apple's sheet for the delete.

### A3. Worker (new file deploy/panel/appleRevoke.js, three routes; checked on e41d90831)
Shared steps, in this order:
- `env.WEB` is not used: no table, no log row. Every answer is JSON with `Cache-Control: no-store` (own small `answer()`, as
  in crash.js).
- Off unless the secrets APPLE_SIGNIN_KEY (the .p8 text) and APPLE_SIGNIN_KEY_ID are both there: 503 `{ ok: false, error:
  'OFF' }`, before anything else.
- Not POST, body over 2000 characters, not a JSON object, or `code` not 10 to 200 characters of `[A-Za-z0-9._-]` -> 400
  `{ ok: false, error: 'BAD_REQUEST' }`.
- **Time limits**, exported: `WAITS = { signIn: 10_000, swap: 8_000, remove: 10_000, revoke: 8_000 }`. Every fetch gets
  `signal: AbortSignal.timeout(waits.<step>)`, and the answer's body is read inside the same try. Together 36 s, under the
  app's 45 s, so the app always gets an answer from us. The handlers take `waits = WAITS` as an option (tests use short ones).
- **The phone may leave in the middle** (round 3, find 4): the two POST handlers get the Worker's `ctx`. The whole job goes into
  `ctx.waitUntil(job)` and is also returned, so the delete and the revoke go on when the phone lost its internet. The job never
  throws. Cloudflare gives such a job up to 30 s after the phone left: swap, delete and revoke need 26 s at most.
- Who asks: GET `${supabase}/auth/v1/user`, headers `apikey: key`, `Authorization: <the request's header>`. No
  Authorization header, or 401 or 403 -> 401 `{ ok: false, failure: 'sign-in' }`. Any other answer than 200, an error or the
  time limit -> 502 `{ ok: false, failure: 'server' }`. In both, Apple is not called and nothing is deleted. The Apple sub =
  the identity with provider 'apple': `identity_data.sub`, fallback `id`; none -> null.
- client_secret: ES256 JWT, header `{ alg: 'ES256', kid: APPLE_SIGNIN_KEY_ID }` (trimmed), claims `{ iss: '6LR22K4WZ9', iat,
  exp: iat + 300, aud: 'https://appleid.apple.com', sub: 'com.mettleup.app' }`, signed with
  `crypto.subtle.importKey('pkcs8', <DER of the PEM body>, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])`,
  `crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, ...)` (raw r||s, as JWT needs). `pemToDer` = the function in
  deploy/hq/push.js, copied (it also takes a key whose line ends became the two characters backslash and n).
- Swap: POST `https://appleid.apple.com/auth/token` form `client_id=com.mettleup.app, client_secret, code,
  grant_type=authorization_code`. The token to revoke = `refresh_token`, else `access_token`. The `id_token` payload's `sub`
  (base64url JSON, no signature check: straight from Apple over TLS) = the code's Apple ID, null when it cannot be read.
  **The swap never throws:** a key that cannot be read, a refusal, the time limit or no token -> `swapped = null`. A bad key
  must never stop a member's delete.
- Revoke: POST `https://appleid.apple.com/auth/revoke` form `client_id, client_secret, token, token_type_hint`
  (refresh_token | access_token). 200 = true; anything else, an error or the time limit = false. It never throws.
- `linkGone(swapped, appleSub)`: swapped null, the code's sub not read, or not the same as the account's Apple sub (also when
  the account has none) -> false, and Apple is NOT called: that Apple ID can belong to another person who uses MettleUp, and
  ending the link would sign that person out. A link that the sheet just made then stays; the app's line says how to remove
  it. The same sub -> revoke; the answer = the revoke worked.
- Logs: one line per call `[apple-revoke] <route> <outcome>`; never the code, a token, a sub, an email or an error's own words.

POST /api/account/delete-apple (the delete):
1. Sign-in read. 2. Swap. 3. Delete: POST `${supabase}/rest/v1/rpc/member_account_delete` with headers `apikey: key`, the
   request's Authorization, `Content-Type: application/json`, body `{}`.
   - 200 -> go on. account = 'kept' when the answer's `account === 'kept'`, else 'deleted'.
   - 401 or 403 -> 401 `{ ok: false, failure: 'sign-in' }`; another 4xx -> 502 `{ ok: false, failure: 'server' }`: the
     database refused, nothing was deleted. STOP, no revoke.
   - The time limit, a network error, or 5xx -> 504 `{ error: 'NOT_KNOWN' }`: the database may still finish the delete, so we
     never say "nothing was deleted". STOP, no revoke. The app then asks the server whether the account is gone (A2 step 6).
4. `revoked = await linkGone(...)`. 5. 200 `{ ok: true, account, revoked }`.
POST /api/account/apple-revoke (under-18 only): sign-in read; swap; `swapped` null -> 502 `{ ok: false, failure: 'server' }`;
else 200 `{ ok: true, revoked: await linkGone(...) }`. The app waits 15 s here; when it stops earlier, the under-18 delete
goes on and the done line says how to remove the link, also if it is gone already (accepted).
GET /api/account/apple-revoke/selftest (live proof of the key; no member data, no input; another method -> 400): builds the
client_secret and swaps the fixed code 'selftest.invalid' (8 s); Apple's `error` 'invalid_grant' -> `{ key: 'ok' }`;
'invalid_client', or a key that cannot be read -> `{ key: 'bad' }`; secrets missing -> `{ key: 'off' }`; anything else ->
`{ key: 'unknown', apple: <Apple's error word, or 'no answer'> }`. Always status 200. What Apple said is kept 5 minutes in
`caches.default` (round 3, find 6; as `kept` in whatsappStatus.js). 'off' and a key that cannot be read ask nobody and are not kept. A cache fault only means asking again. After a
new key is set, wait 5 minutes before the live read.
worker.js: import; three route lines after the `/api/crash` line:
`if (url.pathname === '/api/account/delete-apple') return handleAppleDelete(request, env, { supabase: SUPABASE, key: KEY, ctx });`
`if (url.pathname === '/api/account/apple-revoke') return handleAppleRevoke(request, env, { supabase: SUPABASE, key: KEY, ctx });`
`if (url.pathname === '/api/account/apple-revoke/selftest') return handleAppleSelfTest(request, env);`

### A4. Member words (final: member-words skill with the Gemini style pass, 21 Dec 2026; facts read after it)
- W1 `ACCOUNT_WORDS.deleteAppleConfirm`: 'When you tap "Delete account", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple".'
- W2 `ACCOUNT_WORDS.appleClosed`: 'We did not delete your account because you closed Apple\'s screen. To delete it, tap "Delete my account" again and confirm with Apple.'
- W3 `ACCOUNT_WORDS.appleLeftIphone`: 'We could not remove MettleUp from "Sign in with Apple". To remove it yourself, open iPhone Settings, tap your name, then "Sign-In & Security", then "Sign in with Apple", then MettleUp, and stop using it.'
- W4 `ACCOUNT_WORDS.appleLeftAndroid`: 'Your account also uses "Sign in with Apple". To remove MettleUp from it, sign in at account.apple.com, open "Sign-In and Security", then "Sign in with Apple", then MettleUp, and stop using it.'
- `deleteAccountBody(appleSubscription, appleAccount = false)`: body, then W1 when appleAccount, then the existing
  subscription line. appleAccount (shown before any network read) = `onIphone() && account?.way ===
  'apple'` (second review, find 5: no `hasAppleUserKey()`).
- Erase screen (DataCard.tsx): the question body in `onChoose` gets ' ' + W1 under the same condition, only for
  'phone-and-account' (its button there is "Delete my account", so W1 there names that button:
  `ACCOUNT_WORDS.deleteAppleConfirmErase`: 'When you tap "Delete my account", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple".').
  When `deleteAccount()` answered W2, the card shows W2 instead of `ERASE_WORDS.accountNotDeleted`, with no "Try again"
  button: W2 already says what to tap.
  The Apple line there is a notice that she closes, `await tell(eraseDoneLine(doneScope), appleLine)`, in place of the
  1.2 s wait of the done line (`DONE_LINE_MS`): 40 words cannot be read in 1.2 s, nor in the 5 s bar on the welcome. It
  shows after the phone is cleared and before the welcome. The done line and the bar keep today's words. `appleLine` is
  W3 (iPhone) or W4 (Android) when the new accountStore field `lastDeleteAppleLeft` is true (set by deleteAccount, reset
  to false at its start). `said === ACCOUNT_WORDS.deletedKeptSignIn` becomes `said.startsWith(...)`.
- `deletedKeptSignIn`: "Your Google sign-in stays because your gym uses it." becomes "Your sign-in stays because your
  gym uses it." (true for Google, Apple and phone logins).
- Under-18: the "Delete and continue" question body (cloud/under18Ask.ts) gets, under the same condition, ' ' + W1 with
  its own button's name (`ACCOUNT_WORDS.deleteAppleConfirmUnder18`): 'When you tap "Delete and continue", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple".'
  `under18DeleteWords(s, os, appleLeft = false)`: 'deleted' + (appleLeft ? ' ' + (os === 'ios' ? W3 : W4) : '');
  'signInNeeded' on both phones: 'We cannot delete your saved copy while you are signed out. Sign in so we can delete it, or write to us in Settings > Help and feedback.'
- Under18Status.tsx: the R-715 rule goes. On Android, today's button. On iPhone, two buttons: 'Sign in with Apple'
  (`useAccount.getState().signIn({ way: 'apple' })`) and 'Sign in with Google' (`signIn({ way: 'google' })`), each
  'Signing in…' while busy (`signIn` has `way` on e41d90831).

### A5. Legal, help and data map (English and Hindi; checked on e41d90831)
The lines about the review-number log go live with the panel deploy (round 3, find 3): from then on the log exists. The Apple
lines are published only after the self-test says key ok AND an iPhone build with package C is on TestFlight: the older app
does not ask Apple. Find each place by its words, not by a line number.
**The date "Last updated: 21 Dec 2026" of the privacy notice does not move** (nor the Hindi one, nor the line at the top). It is
tied to `TERMS_AGREED_VERSION` in the member app (shop/joinTerms.ts; termsReask.test.ts and legal_pages.py --check): a new date
turns the tests red, and with the app's version raised every member must tick the terms again and sharing with the gym
pauses until then. This change is small and only for members with Sign in with Apple, so it is added the way that the gym owners'
lines of 24 Dec were: a paragraph "Added after that, ...".
- docs/legal/privacy.body.html, section 4A item "With Apple (iPhone only)", append: "When you delete your
  account in the app on iPhone and confirm with Apple, we also ask Apple to remove MettleUp from "Sign in with Apple".
  The one-time code Apple gives us for this is used once and not kept." Hindi (privacy-hi.body.html, the same item):
  "जब आप iPhone पर ऐप में अपना खाता डिलीट करते हैं और Apple के साथ पुष्टि करते हैं, तो हम Apple से MettleUp को "Sign in with
  Apple" से हटाने के लिए भी कहते हैं। इसके लिए Apple जो एक बार का कोड देता है, उसे हम एक बार इस्तेमाल करते हैं और रखते नहीं हैं।"
- Section 5, the row that starts `<tr><td>Apple</td>`, purpose cell (after "you choose to share"; it has no full stop, so
  put ". " first), append: "Removes MettleUp from Sign in with Apple when you delete
  your account on iPhone." Hindi row: "जब आप iPhone पर अपना खाता डिलीट करते हैं, तो MettleUp को Sign in with Apple से हटाता है।"
- Section 6 (retention table), new row after "WhatsApp number checks" (Hindi: "WhatsApp से नंबर की जाँच"): "Log of uses of the app-review phone number | 1 year. It holds the time, the
  step, whether it worked and a coded form of the internet address. It is not linked to any member." Hindi: "ऐप-रिव्यू
  फोन नंबर के इस्तेमाल का लॉग | 1 साल। इसमें समय, चरण, सफल हुआ या नहीं, और इंटरनेट पते का कोड किया हुआ रूप होता है। यह किसी
  सदस्य से जुड़ा नहीं है।"
- Section 7, the "Your saved copy and MettleUp account" item, append at its end: "On iPhone, if you signed in with
  Apple, Apple asks you to confirm, and we also ask Apple to remove MettleUp from "Sign in with Apple". If that does not
  work, the app tells you how to remove it yourself." Hindi: "iPhone पर, अगर आपने Apple से साइन इन किया था, तो Apple आपसे
  पुष्टि करवाता है, और हम Apple से MettleUp को "Sign in with Apple" से हटाने के लिए भी कहते हैं। अगर यह नहीं हो पाता, तो ऐप
  आपको बताता है कि आप इसे खुद कैसे हटाएं।" In the same item, after
  "or email us from your Google email address.", new: "For an account made with Sign in with Apple, email us from the email
  address of that Apple Account. If you chose "Hide My Email", also send us the address that ends in
  @privaterelay.appleid.com. We cannot remove Sign in with Apple for you from an email. To remove it yourself, open iPhone
  Settings, tap your name, then "Sign-In &amp; Security", then "Sign in with Apple", then MettleUp, and stop using it." Hindi,
  after "या अपने Google ईमेल पते से हमें ईमेल करें।": "Sign in with Apple से बने खाते के लिए, उस Apple Account के ईमेल पते से हमें
  ईमेल करें। अगर आपने "Hide My Email" चुना था, तो @privaterelay.appleid.com पर खत्म होने वाला पता भी हमें भेजें। ईमेल मिलने पर हम
  आपके लिए Sign in with Apple नहीं हटा सकते। इसे खुद हटाने के लिए iPhone Settings खोलें, अपने नाम पर टैप करें, फिर "Sign-In
  &amp; Security", फिर "Sign in with Apple", फिर MettleUp चुनें, और इसका इस्तेमाल बंद करें।"
- Section 13, straight after the `<p>` "Added after that, for gym owners and staff only: ...", two `<p>`:
  1. With the panel deploy: "Added after that, for people who test the app for Apple or Google: section 6 now lists the log of
     uses of the app-review phone number." Hindi: "इसके बाद जोड़ा गया, उन लोगों के लिए जो Apple या Google की ओर से ऐप को टेस्ट
     करते हैं: सेक्शन 6 में अब ऐप-रिव्यू फोन नंबर के इस्तेमाल का लॉग भी है।"
  2. Held: "Added after that, for members who use Sign in with Apple: on iPhone, deleting your account in the app now also asks
     Apple to remove MettleUp from "Sign in with Apple" (sections 4A, 5 and 7)." Hindi: "इसके बाद जोड़ा गया, Sign in with Apple
     इस्तेमाल करने वाले मेंबरों के लिए: iPhone पर, ऐप में अपना खाता डिलीट करने पर अब हम Apple से MettleUp को "Sign in with Apple"
     से हटाने के लिए भी कहते हैं (सेक्शन 4A, 5 और 7)।"
  Then `python scripts/legal_pages.py`.
- apps/dashboard/public/delete-account.html (hand-written; its own date is tied to nothing):
  - "Delete it in the app": a fourth step after "Confirm with Delete account.": `<li>On iPhone, if you signed in with Apple,
    confirm with Apple. We then also ask Apple to remove MettleUp from Sign in with Apple.</li>`
  - "No app any more? Email us": "your iPhone shows it in Settings, under your name, then <strong>Sign in with
    Apple</strong>, then <strong>MettleUp</strong>" becomes "your iPhone shows it in Settings: tap your name, then
    <strong>Sign-In &amp; Security</strong>, then <strong>Sign in with Apple</strong>, then <strong>MettleUp</strong>".
  - A new `<p>` after that paragraph: "We cannot remove Sign in with Apple for you from an email. To remove it yourself, open
    iPhone Settings, tap your name, then Sign-In &amp; Security, then Sign in with Apple, then MettleUp, and stop using it. You
    can also do this at account.apple.com."
  - Last line: "Last updated: 24 Dec 2026. What changed: what we have if" becomes "Last updated: <deploy day, as 26 Dec
    2026>. What changed: on iPhone, deleting your account also asks Apple to remove MettleUp from Sign in with Apple. Before
    that (24 Dec 2026): what we have if"; the rest of the line stays.
- deploy/panel/helpArticles.js: **no new article.** Used on e41d90831: 45,756 of 46,500 characters; newer branches use about
  46,200. The article 'spreadsheet-erase-and-app-info' (63 of 120 words) gets one line of 121 characters, straight before the
  line `'"What\'s new" lists what changed in the last 3 updates. ' +`:
  `'To delete your account, open "Backup and restore" and tap "Delete my account". On iPhone, confirm with Apple if it asks. ' +`
  The delete page holds the rest. If the test says that the total is 46,500 or more after the rebase, leave this line out.
- docs/legal/data-flows.json (this part lands with the code: package B, task B8):
  - Row `member-apple-sign-in`: in `keep_for`, "the phone's copy of Apple's user id until sign-out or Apple says the sign-in
    was taken back" becomes "the phone's copy of Apple's user id until sign-out, account delete, or Apple says the sign-in was
    taken back". In `how_deleted`, "token cancel on account delete is a later card (blocks App Store submission)" becomes
    "deleting the account on iPhone also asks Apple to end the link (row apple-sign-in-end)".
  - Two new rows straight after it:
```
    {
      "id": "apple-sign-in-end",
      "what": "A one-time Apple code when a member deletes the account on iPhone; our panel server swaps it at Apple for a token, asks Apple to end MettleUp's Sign in with Apple link, and keeps nothing",
      "from": "member app (iPhone)",
      "to": "MettleUp's panel server, then Apple (appleid.apple.com)",
      "platform": "iPhone, server",
      "who_sees": "Apple; the panel server only while it asks",
      "why": "Apple's rule 5.1.1(v): deleting the account also ends Sign in with Apple",
      "keep_for": "not kept by MettleUp; at Apple: set by Apple",
      "how_deleted": "nothing to delete; the log line holds no code, token or Apple id; under 18: Apple's one-time code is used one time to delete the account and the link, and nothing is kept",
      "switch": "panel Worker secrets APPLE_SIGNIN_KEY and APPLE_SIGNIN_KEY_ID; the member confirms on Apple's own screen",
      "live_or_test": "on when the key is set",
      "under18": "delete",
      "notice_section_en": "none",
      "notice_section_hi": "none",
      "source_link": "deploy/panel/appleRevoke.js",
      "code": { "hosts": ["appleid.apple.com"], "in": ["deploy/panel/appleRevoke.js"] }
    },
    {
      "id": "review-number-uses",
      "what": "A log of each use of the app-review phone number: the time, the step, if it worked, and a coded form of the internet address; no number, no code, no member",
      "from": "member app, when someone types the app-review phone number",
      "to": "web server D1 (review_number_uses)",
      "platform": "Android, iPhone, server",
      "who_sees": "MettleUp",
      "why": "limits wrong review codes and shows each use",
      "keep_for": "1 year; the nightly copy of the web database (deploy/hq/backup.js) holds it up to 7 days more",
      "how_deleted": "nightly clean-up",
      "switch": "panel Worker secret REVIEW_PHONE_CODE",
      "live_or_test": "on when the key is set",
      "under18": "keep",
      "notice_section_en": "keep",
      "notice_section_hi": "hi-keep",
      "source_link": "deploy/panel/migrations/0021_review_number_uses.sql",
      "code": { "tables": ["panel:review_number_uses"] }
    },
```
  - "none" means "not in the notice yet". The held words change `apple-sign-in-end` to "collect/A, others, delete" and
    "hi-collect/A, hi-others, hi-delete".

## B. Part 3: the review number with a fixed code (Apple 2.1). Round 3, read on e41d90831 (25 Dec 2026)

### B1. Today (the code that this part changes)
- Server: every app verify calls `startCheck` (shop/findGymApi.ts) -> POST /api/phone-code/inbound/start {purpose
  'member'} -> `start()` in deploy/panel/phoneInbound.js. The member sends "MettleUp code 123456 ..." by WhatsApp to our
  business number 8690560741 -> Meta's webhook -> `oneMessage()` marks the row verified -> the app asks every 3 s ->
  'verified' and a 15-minute proof.
- **Different from round 2:** (1) a new start no longer ends the waiting row of the same number, so the old step "skip
  the UPDATE that kills the waiting one" falls away: that UPDATE does not exist now. (2) The limits stand inside ONE
  `INSERT INTO phone_code_asks ... SELECT ... WHERE (SELECT COUNT(*) ...)` statement. (3) The WhatsApp alarm (whatsappStatus.js `fromRows`) reads
  `phone_inbound`: tries without an answer, and `MAX(verified_at)` as "the last message". It leaves out rows whose
  `phone_key` starts with 'robot-'.
- App: four places open WhatsApp by themselves after a start: `goOnce` in app/find-gym.tsx, `goOnce` in
  components/settings/PhoneBackup.tsx, `goOnce` in onboarding/components/WelcomePhone.tsx, and `startChecked` in
  onboarding/gymFirstApi.ts (the join page, the switch page, /verify-gym and welcome back).
- **Different from round 2:** (4) the page with the button stays until the app has left for WhatsApp (`here`,
  `useWaCheck` in WaCheckWaiting.tsx, record in waCheckTrack.ts). `here` is true only in the phase 'opening', and that
  phase needs `openedAt`. So a review start must leave `openedAt` null: then the card shows at once. (5) The button says
  "Opening WhatsApp…" from the tap until the server answers (`setOpens(true)`): the app cannot know earlier that it is
  the review number, so these words can show for about a second. (6) One proof now serves the next join: `keepLooseProof`
  keeps a proof for 15 minutes when Find my gym finds no gym. The app does not keep the review number's (B3). (7) After every proof the app asks
  the gym server if the number signs in to ANOTHER account (`numberCheckNow`). Only a phone sign-in makes such an
  account, and the review number can never be one (B3), so a second reviewer is not stopped.

### B2. Server (deploy/panel/phoneInbound.js)
New in the file, all PURE helpers exported for the tests:
- `reviewNumber(env)`: `inboundNumber(env)` without its '91' when it is '91' + 10 digits that start with 6 to 9, else null.
- `reviewLimit(env)`: the Worker setting `REVIEW_WRONG_PER_DAY`, a whole number from 1 to 100; missing or anything else -> null.
  It is set like a key (`wrangler secret put`): a plain var would stand in the public wrangler.jsonc.
- `reviewOn(env)`: true when `REVIEW_PHONE_CODE` is exactly 6 digits AND `reviewLimit(env)` is a number, else false. So a missing
  setting switches the review code off.
- `NO_LIMIT`. Import `took` from './oneStep.js'.

`start()`, changes only when `const review = purpose === 'member' && reviewOn(env) && phone === reviewNumber(env);`:
1. `rowKey` = `` `robot-${pk}` `` (today `markRobot(phone, pk)`): the alarm then never counts a reviewer's try.
2. A review start uses the limits of the code.
3. After the `INSERT INTO phone_inbound`, inside the same `try`: `INSERT INTO review_number_uses (at, what, ok, ip_key)
   VALUES (?, 'start', 1, ?)` with `ik`. When it fails, today's catch answers 503 NOT_AVAILABLE: no use without a log row.
4. The answer gets `review: true`. Every other start has no `review` key at all.

NEW `POST /api/phone-code/inbound/review` `{ id, code }`: one line in `handleInbound`, function `review(request, env,
now)`, in this order:
1. `readJson` as start. `!inboundConfigured(env) || !reviewOn(env) || !reviewNumber(env)` -> 503 `{ error: 'OFF' }`.
   `id` not 36 characters of `[0-9a-f-]`, or `code` not exactly 6 digits -> 400 `{ error: 'BAD_REQUEST' }`.
2. The row by `id_key = await idKey(secret, id)`. No row, purpose not 'member', or `phone_key` not
   `` `robot-${await phoneKey(secret, reviewNumber(env))}` `` (`sameText`) -> 400 `{ error: 'NOT_REVIEW' }`. State
   'verified' -> 200 `{ ok: true }` (the first answer was lost; no slot, no comparison). `stateOf(row, now)` not
   'waiting' and not 'wrong_number' -> 400 NOT_REVIEW.
3. **The guess slot, in ONE statement, BEFORE the code is compared:** `INSERT INTO review_number_uses (at, what, ok,
   ip_key) SELECT ?1, 'code', 0, ?2 WHERE (SELECT COUNT(*) FROM review_number_uses WHERE what = 'code' AND ok = 0 AND at >
   ?3) < ?4` bound with now, ip key, now - DAY, `reviewLimit(env)`. `took(r)` false -> 429 `{ error: 'LOCKED' }`. A
   database error -> 503 `{ error: 'TRY_AGAIN' }`: the code is refused and never compared. The slot row is the log row.
   The ip key is start's: `ipKey(secret, 'members:' + callerNet(address))`.
4. `sameText(code, env.REVIEW_PHONE_CODE)`.
   - Right: `sealPhone(secret, row.id_key, reviewNumber(env))`, then `UPDATE phone_inbound SET state = 'verified',
     sender_box = ? WHERE id_key = ? AND state IN ${LIVE}`. **`verified_at` stays NULL**: the alarm reads its newest
     value as "a WhatsApp message arrived", and none did. 1 row changed -> `UPDATE review_number_uses SET ok = 1 WHERE
     rowid = ?` (`meta.last_row_id` of step 3; a failure here only logs) -> 200 `{ ok: true }`. 0 rows -> 400 NOT_REVIEW.
   - Wrong: `UPDATE phone_inbound SET wrong_msgs = wrong_msgs + 1, state = CASE WHEN wrong_msgs + 1 >= ?1 THEN 'dead'
     ELSE state END WHERE id_key = ?2 AND state IN ${LIVE} RETURNING wrong_msgs` with MAX_WRONG -> 400 `{ error:
     'WRONG_CODE', triesLeft: Math.max(0, MAX_WRONG - wrong_msgs) }`; no row back -> triesLeft 0. Never the state
     'wrong_number': the app would say that the message came from a different number.
   - A database error after the slot -> 503 TRY_AGAIN; the slot stays taken.
- Status, the proof and the clean-up of `phone_inbound` stay as they are (`status()` opens the sealed number as today).
- NEW `deleteOldReviewUses(db, nowMs)` beside `deleteOldInbound`: `DELETE FROM review_number_uses WHERE at < ?` (now - 365
  days). worker.js `scheduled` calls it after the `deleteOldInbound` part, in the same then/catch style.
- Log lines: `[review-number] start`, `[review-number] code ok=<0|1>`, `[review-number] LOCKED`; never the code or number.
- D1 file deploy/panel/migrations/0021_review_number_uses.sql (task B5). Before it is applied live, only the review number
  fails (503). Every other number works as today.

### B3. App (both phones; shared code)
- shop/findGym.ts: `CheckStart` gets `review?: true`. `checkStartFrom` adds the key ONLY when `raw.review === true`
  (never `review: false`: findGym.test.ts compares the whole object). New here, PURE: `REVIEW_GYM = '<demo gym code>'`,
  `REVIEW_WORDS` (R1 to R8 below) and `waitingMode(o: { review: boolean; reviewGym: string | null; signedIn: boolean })`:
  1. not review -> 'whatsapp' (today's card, every phase as today);
  2. reviewGym null -> 'reviewRefused' (R6: phone sign-in in Settings and on the welcome, signed in or not);
  3. not signed in -> 'reviewSignIn' (R7);
  4. reviewGym 'find', or equal to REVIEW_GYM in capitals -> 'reviewCode';
  5. any other gym -> 'reviewRefused' (R6).
- shop/findGymApi.ts:
  - `startCheck` keeps the number of a review start in a module variable `reviewMobile` (`if (start?.review) reviewMobile
    = mobile10`). `keepLooseProof` with that number sets `loose = null` and returns. Both callers (find-gym.tsx `search`,
    gymFirstApi.ts `backGo`) stay as they are.
  - NEW `sendReviewCode(id, code): Promise<ReviewAnswer>` with `fetchJson(CHECK_BASE + '/review', POST)`: 2xx -> `{ kind:
    'ok' }`; WRONG_CODE -> `{ kind: 'wrong', triesLeft }`; LOCKED -> 'locked'; OFF -> 'off'; NOT_REVIEW -> 'notReview'; no
    answer -> 'offline'; anything else -> 'retry'.
- WaCheckWaiting.tsx: new prop `reviewGym?: string | null` (default null). Order inside: `busyLine` first, as today; then
  `mode !== 'whatsapp'`; then today's phases. `signedIn` = `useAccount((s) => s.account != null)`. In a review mode the
  card ignores `phase`: a reviewer who leaves the app to read the code would else see 'checking' and then 'slow'. Every
  review mode keeps the button `startAgainLabel` (`onStartAgain`). 'reviewSignIn' shows R7, 'reviewRefused' R6,
  'reviewCode' the new box with `key={start.id}`.
- NEW onboarding/components/ReviewCodeBox.tsx, props `{ start, error, noAnswer }`:
  - R1; a box with the label R2 (digits only, 6 at most, `keyboardType="number-pad"` inside `WithPadDone
    screen="review-code"`, `textContentType="oneTimeCode"`, testID review-code-input); the button R3 (`PrimaryButton`,
    `loading` while it sends, testID review-code-verify). One send at a time with a ref, as `working` in VerifyMembership.
  - Fewer than 6 digits at the tap -> R4, no call. 'ok' -> the spinner row with WA_CHECK_WORDS.checkingTitle
    ("Verifying your number…", testID review-code-sent) until the 3-second question brings the proof; `noAnswer` then adds
    WA_CHECK_WORDS.offlineBody. 'wrong' with triesLeft above 0 -> R4, the box stays. 'wrong' with 0, or 'notReview' -> R8, no
    box. 'locked' -> R5b, no box. 'off' -> R5, no box. 'offline' -> `checkProblemWords('OFFLINE')` ("No internet. Connect
    and try again."); 'retry' -> `checkProblemWords('TRY_AGAIN')`; in both the box keeps the code.
  - The box keeps its own line in its own state: the 3-second question must never clear R4. From outside: `error ===
    stateWords('too_many')` -> R8 and no box; `error === stateWords('expired')` -> that line and no box; another `error` ->
    `InlineError` under the box. When the box goes, R1 and R2 go too: they ask for a code. Typing clears the box's own line.
    The rules are pure in findGym.ts (`reviewAnswerShows`, `reviewPollEnds`); WRONG_CODE with no `triesLeft` keeps the box.
- Who opens WhatsApp. Never put the check inside `openWa` or `openWhatsApp` (two tests pin their first lines):
  - find-gym.tsx, PhoneBackup.tsx, WelcomePhone.tsx, in `goOnce` after `startCheck`: the old line `openWa(r.start);` becomes
    `if (!r.start.review) openWa(r.start);`. In WelcomePhone the made-up test line `openWa(start);` stays.
  - gymFirstApi.ts `startChecked`: `openedAt: Date.now()` in the line `useGymFirst.setState({ step: 'waiting', start:
    r.start, noAnswer: false, openedAt: Date.now() });` becomes `openedAt: r.start.review ? null : Date.now()`. After the
    line `startPoll(r.start.id);` add `if (r.start.review) return;`: before `if (!saved)`, whose words ask for WhatsApp.
- After the app was closed: `resumeCheck` (gymFirstApi.ts) brings the check back with `parseCheck` (gymFirst.ts), which
  keeps the whole `start`, so `review` stays. It never sets `openedAt` and never opens WhatsApp. No code; one test (C12).
  Find my gym, PhoneBackup and WelcomePhone keep no check over a closed app: she starts again, as today.
- Callers of the card (all four in the app): find-gym.tsx `reviewGym="find"`; PhoneBackup.tsx and WelcomePhone.tsx
  `reviewGym={null}`; VerifyMembership.tsx works it out itself from the stores, so its hosts (WelcomeScreen, InviteScreen,
  /verify-gym) do not change: `held?.code ?? joined?.code ?? (backFind ? 'find' : (link?.joinCode ?? null))`.
- No phone account can hold the review number: the code box needs a signed-in member, `signInAfterVerify` is false for
  her, and PhoneBackup and WelcomePhone (the two other callers of `signIn({ phone })`) never show a box.
- Words (reviewers only, English only; member-words + Gemini, 21 Dec 2026):
  R1 'This phone number is for app review. Enter the 6-digit review code we gave you instead of verifying with WhatsApp.'
  R2 '6-digit review code'; R3 'Verify'
  R4 'That review code is wrong. Enter the 6-digit code we gave you and tap "Verify" again.'
  R5 'We turned off the review code. Write to us at contact@mettleup.fit.'
  R5b 'Review codes are paused for today. Write to us at contact@mettleup.fit.'
  R6 'You can use the app review phone number only at the demo gym. Enter your own mobile number.'
  R7 'Sign in with Apple or Google first. Then join the demo gym.'
  R8 'This review attempt has ended. Tap "Start again" and enter the code once more.'

### B4. Demo gym data
- Crispy Curves gets list member "Review Apple", 8690560741, a running plan ending 10 years later (task 6.4).
  member_find_gyms and member_claim_phone then find and link only Crispy Curves.
- During the review (review.md N2): we read the log on each day of the review, and the notes give our
  email.
- When 0151 (reinstall joins up) goes live, a new reviewer's link may merge an older reviewer's demo entry. Test gym
  only; accepted.
- Google Play's reviewer: Android shows the same box (shared code), but Play Console's "App access" instructions are
  not part of this change (follow-up row).

### B5. Review notes (docs/ios/APP-STORE-LISTING.md section 2)
**Different from round 2:** after the sign-in, an iPhone with no gym opens "Find your gym" by itself and asks for the
phone number first. There the search uses the reviewer's own first name, so it would not find "Review Apple". The notes
send the reviewer past it. The notes are steps 1 to 6 in the
listing file (that file is the source of the words; 25 Dec 2026): "Skip" on "Find your gym", the workout, then the Gym tab with
"Type a gym code", the name Review Apple, the number 8690560741, the review code, "Check in" with the attached QR picture, and
delete. The tab "Progress" is gone, so the notes name the Profile tab. The gym code is a placeholder there too. The delete line:
"If you signed in with Apple, Apple asks you to confirm, and MettleUp is then removed from Sign in with Apple." REVIEW_CODE is never written in the file (L4). The blockers list is edited only
as his answer to question 1 says.

## C. Part 4: the iPhone share picture at the right size (T155)

### C1. Cause (react-native-svg 15.15.4, apple/Elements/RNSVGSvgView.mm:331 and :379)
`toDataURL(cb, { width, height })` on iPhone makes a canvas of width x height POINTS at the screen scale (3 on most
iPhones) but draws the view at its on-screen size (`drawToContext:withRect:[self bounds]`), the small preview. Result:
a 3240-pixel-wide picture with the workout in its top-left corner. Android draws into the asked size. All share
pictures use ShareSheet.tsx (finish, saved workout, monthly report and year in review, Profile feed, before/after).

### C2. Decision (pure JS, iPhone only)
- tracker/share/exportSize.ts (new, PURE): `exportBox(picture, os, scale)` -> Android `{ width: picture.width, height:
  picture.height }`; iPhone `{ width: picture.width / scale, height: picture.height / scale }` (points). `pngSize(base64)`
  reads width and height from the PNG header (bytes 16-23).
- Read again on e41d90831 and react-native-svg 15.15.4 (25 Dec 2026): the cause and this fix stand. The native part turns
  width and height into whole numbers: 1080, 1350 and 1920 divide evenly by 3 and by 2, so nothing is cut.
- ShareSheet.tsx, iPhone (`onIphone()`, scale `PixelRatio.get()`), the non-preparing branch only: an outer `View` of `previewW` x `previewW * picture.height /
  picture.width` with `overflow: 'hidden'`, holding an inner wrapping `View` of `box.width` x `box.height` with
  `transform: [{ scale: previewW / box.width }]` and `transformOrigin: 'top left'`; the SceneSvg inside the inner View
  with `width={box.width}`. The transform sits on the wrapping View, never on the Svg (an Svg transform prop is an SVG
  transform). The preparing Skeleton stays exactly as today. toDataURL gets `{ width: box.width, height: box.height }`.
  Android: today's render and call, unchanged.
- After the PNG is written: `console.log('[share] picture ' + w + 'x' + h)`; when they differ from the picture size,
  `console.warn('[ForgeErr] share picture size ' + w + 'x' + h + ' wanted ' + pw + 'x' + ph)`.

## D. Part 2: R-1062 (question 1). 1A: nothing here; "account-recovery-by-phone" is planned next. 1B: stop and re-plan.

## E. Part 5: F356 (question 2). 2A: nothing built; the F356 row says "Waiting for your iPhone check". 2B:
photos/index.tsx swaps the open viewer's full-size image for its thumbnail on AppState 'background' and back on
'active'; proof = two nightly ios-save-to-gallery steps saying "MettleUp is still running after Save to phone gallery".

## F. Stale fixes
- cloud/ageRule.ts signInNeeded (A4 words, both phones); tests holding the old words updated in the same commit.
- docs/ios/APP-STORE-LISTING.md section 6 first bullet ("The privacy notice still says Android…") removed: the notice
  already names iPhone (privacy.body.html:32).
- Tracker (done in planning, 21 Dec 2026): T55 -> Done; T155, F464, F356 notes.

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| iPhone member, Apple account, online | delete question with W1 (both entry points); Apple's sheet; done line (on the erase: the done line, then the welcome) | delete; or close Apple's sheet: W2, nothing changed |
| iPhone member, Apple account, Apple key not set or Apple sheet error | done line + W3 (on the erase: W3 in a notice with "Close") | remove the link in iPhone Settings |
| iPhone member, Google or phone account | today's delete, no Apple sheet | as today |
| Android member, account with an Apple link | today's delete + W4 | remove the link at account.apple.com |
| Under-18 member, iPhone, signed out | new line + "Sign in with Apple" and "Sign in with Google" buttons | sign in, or write to us |
| Reviewer, signed in, demo gym or Find my gym, review number | R1, code box, Verify; the same card after the app was closed (join page) | verify with the review code; start again |
| Reviewer, signed out, review number on a join page | R7 | sign in, then join the demo gym |
| Review number at another gym or at phone sign-in | R6 | use another number |
| iPhone member sharing a picture | the preview as today; the file at the picked size | share |

## Other side

| Action | Who must know | What they see | How told, how fast |
|---|---|---|---|
| Member deletes (Apple account) | Apple | MettleUp leaves her Apple ID's Sign in with Apple list | our server tells Apple in the same request, after the delete (the app waits at most 45 s) |
| Member deletes | her gym | as today | as today |
| Reviewer verifies | Crispy Curves desk | "Review Apple" using the app, as for any member | as today (panel refresh) |
| Review code used or guessed | MettleUp | a D1 log row; too many wrong codes pause the review code | at once |
| Reviewer's try never gets a WhatsApp message | HQ's WhatsApp alarm | nothing: the row is marked 'robot-' and has no verified_at | never rings, and never looks like a message |

## Source of truth and refresh
Apple account: Supabase auth identities at the moment of delete (fallback: stored way, secure store). Review mode: the
Worker, told to the app in the start answer. Share size: the picture's own size. Nothing new polls.

## Android and iPhone differences
Part 1: Apple sheet and Worker delete only on iPhone; Android adds W4 when the account has an Apple link. Under-18:
iPhone gets Apple and Google sign-in buttons, Android keeps its button. Part 3: the same on both. Part 4: iPhone only.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| cloud/account.ts deleteAccount, signOutAccount | AccountCard, DataCard erase, accountStore, every sign-out | still works: delete for a Google account; still works: delete offline | test/cloud/accountWords.test.ts, test/onboarding/eraseQuietRetry.test.ts (rerun) + new test/cloud/accountDeleteApple.test.ts; every sign-out: test/cloud/signOutEndsHere.test.ts (rerun) and the case "at the delete and at every sign-out" of accountDeleteApple.test.ts |
| DataCard erase words and done line | Erase or start over | still works: erase with a kept gym login | eraseQuietRetry.test.ts + new case; flows uat-rel-r632-erase, uat-rel-r704-b-erase |
| under18Run / under18Job / under18Ask / Under18Status / ageRule | app-open retries, ProfileCard, BackupReminderCard, WelcomeScreen | still works: under-18 retries on app open | test/cloud/under18Job.test.ts, ageRule.test.ts + new cases, new under18Apple.test.ts. ProfileCard (asks at an age under 18): under18Job.test.ts, case "17, then 30, then 16". BackupReminderCard (never under 18): test/cloud/phoneAccount.test.ts, backupCardDue at 17 and 18. WelcomeScreen (reads only the phone backup words of ageRule): ageRule.test.ts, "names the phone backup per platform" |
| WaCheckWaiting.tsx + callers | find-gym, PhoneBackup, WelcomePhone, VerifyMembership (welcome, join page, switch, /verify-gym) | still works: a normal number (the page stays until WhatsApp opens, then the card) | test/onboarding/waCheckPhase, verifyTapPages, verifyTapAnswers, r974OneCheckPerTap + new reviewCode.test.ts. find-gym, PhoneBackup, WelcomePhone and VerifyMembership: waCheckPhase, verifyTapPages and reviewCode read all four. Flow uat-r658-wa-check: WelcomePhone only |
| findGymApi.ts keepLooseProof | Find my gym, welcome back, the next join | still works: a kept number joins without a second WhatsApp | test/onboarding/keptProof.test.ts, test/shop/askDeskAfterFind.test.ts + new case; the gym that welcome back found: keptProof.test.ts, case "a join that is on its way" |
| findGym.ts checkStartFrom | every verify | still works: a normal number | every verify reads its start answer here: test/shop/findGym.test.ts + new case (a normal start gets no `review` key) |
| phoneInbound.js | panel Forgot PIN, new-gym page, join web page, member app | still works: the panel's Forgot PIN, new-gym check and the join web page | deploy/panel/phoneInbound.test.mjs, limitsAtOnce.test.mjs + new cases |
| table phone_inbound | HQ's WhatsApp alarm (whatsappStatus.js) | still works: the alarm rings when real people wait, and a review code never counts as a message | deploy/panel/whatsappStatus.test.mjs + new case |
| worker.js routes | every /api route | still works: /api/crash answers | deploy/panel/crash.test.mjs (rerun; the crash handler). Every other /api route through worker.js: hosts.test.mjs and switches.test.mjs (rerun); the three new lines: appleRevoke.test.mjs |
| ShareSheet.tsx | finish, saved workout, report, Profile feed, before/after | still works: Android share picture; still works: preview on iPhone | test/tracker/phase3PhoneReview.test.ts, r690BoxesAfterTurn.test.ts, shareFrame.test.ts + new exportSize.test.ts. Finish: iPhone flow ios-share-r858, Android uat-rel-r858-b-more-reps. Report and Profile feed: Android flow uat-rel-r858-d-neighbours; on iPhone no flow opens these two, they use the same ShareSheet.tsx |
| privacy, delete page, help, data-flows, listing | website, Play Data Safety, App Store privacy | legal pages build; data-flows scan | scripts/legal_pages.py --check (the website's notice page is the same as its source), apps/dashboard/test/legal/dataFlows.test.ts in CI. App Store privacy: no test can read App Store Connect; read by hand against section 3 of docs/ios/APP-STORE-LISTING.md before the submission |

## Shared files
None to wait for: the join journey, onboarding-signup-fixes, desk-adds-missing-member and gym-links-open-the-app are in
the code. Packages A, B and C of tasks.md have no file in common. Two joins between them: C calls B's review route and
Apple routes; before B is live the app gets no `review` key and the answer OFF or 404, and does what tasks C say for it.

## Test parts this change needs
CI (unit tests, type check, panel Worker tests, dashboard legal tests). iPhone trials: ios-share-r858, ios-first-screens
and the flow of task C13. Android parts: u632, u704, u203. Deploy: D1 migration
0021 first, then the panel Worker. No Supabase change.
