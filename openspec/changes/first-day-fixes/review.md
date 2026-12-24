# Review: first-day-fixes

goldfish-critic, 21 Dec 2026 (extra high effort): 4 A, 8 B, 5 C. Every one answered below; 15 fixed in the plan,
2 accepted with a reason.

| # | Find | Answer |
|---|---|---|
| A1 | The inbound start serves pin, signup, member and join; raising its address limit moves owner PIN reset and gym sign-up too; panel and join page show "Something went wrong" for an unknown BUSY_HERE; phoneInbound.test.mjs:234-235 expects the 11th signup refused | Fixed: 60 an hour only for purposes 'member' and 'join'; 'pin' and 'signup' keep 10 and TOO_MANY (that test stays green, and a new one proves it). Wave 1: 'member' answers BUSY_HERE; 'join' answers TOO_MANY (the page's own words) until Wave 2 adds BUSY_HERE words EN + HI to join-online.html (1a's file). |
| A2 | `Person` has `staffId`, not `id` | Fixed: scope `<gymId>:<staffId or 'owner'>`; test with two staff of one gym. |
| A3 | `joinLater` on the non-held path shows "Verify your number anytime on the Gym tab to join {gym}" to someone already joined | Fixed: G27 calls `finishOnGymTab(first, joined.gymName)`, through a pure decision function with a test that asserts no toast and no pending-gym save. |
| A4 | Lane: login, sign-out privacy, phone check | Fixed: Lane Full (Full UAT types and a fresh-eyes review). |
| B1 | selfJoin.js allows 10 a day per address on "Become a member" | Fixed: PER_DAY 10 -> 100 (same family; selfJoin.js is no other chat's file). |
| B2 | Wave 2 gate commands cannot pass | Fixed: `git ls-tree` with full paths. |
| B3 | F420: swipe-back keeps the "new" mark; failed saves are swallowed; a typed note saves only on blur; empty routine undecided | Fixed: forget the mark in the unmount cleanup; a pending-saves set plus a `lastSaveFailed` ref; Save first commits every typed note; Save is disabled with 0 exercises, like Start. The empty routine made by "New routine" counting toward Basic's limit is today's behaviour, out of scope. |
| B4 | F394 read race | Fixed: a read generation counter; stale answers ignored; `ready` never goes back to false; a late read never writes over an account set by sign-in. |
| B5 | Proofs that cannot fail or cannot run | Fixed: stuck view is its own component with a render test; G27 pure function; R-850 sign-out clean-up in a tested logic helper plus the existing source-text check pattern; UAT flows go in qa/ files (not frozen) and run when the testing chat says; iPhone Done bar proof added to the existing iPhone welcome flow, try-out round first. |
| B6 | Browser-only gym would lose questions; forget cleared only localStorage | Fixed: browser-only gym uses scope 'local' in localStorage; forgetHelpCopy clears both stores. |
| B7 | A stranger on one address can burn more numbers' daily count | Accepted with a log: the per-number limits are unchanged; a loud log line when one address passes 30 member/join starts in an hour. Written as an accepted risk in design. |
| B8 | Live proof via wrangler is not possible | Fixed: after the deploy, 11 member starts from one address with 11 made-up numbers; the 11th answers 200 (inbound sends nothing to anyone). |
| C1 | ADMIN_NEWS id is the live day | Fixed: ADMIN_NEWS_PENDING id `pending-help-per-person`. |
| C2 | 60 starts is about 20-30 members | Fixed: said in the owner summary. |
| C3 | TOO_MANY words say "today/tomorrow" for the hourly limit | Accepted as a follow-up: one server code covers both limits; splitting it is its own change. Listed in the proposal's out of scope. |
| C4 | Branch switch | Fixed: scenario added (each branch has its own list; switching back shows it again). |
| C5 | whatsNew.ts and 1a's `useWaCheckPhase` may clash | Fixed: tasks say rebase on the new main and let TypeScript name every switch on CheckProblem. |
