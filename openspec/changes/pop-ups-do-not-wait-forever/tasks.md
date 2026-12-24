# Tasks (deploy/hq)

- [x] 1.1 `deploy/hq/pushWait.test.mjs`: one address that never answers next to one that does, for campaign, notes and browser; the token call; and a test that reads `push.js` and `webpush.js` and wants a `signal` in every `fetchImpl(` call to an outside company. Also 6 that hang next to 4 good ones, 2 desk browsers that hang, and the 20 seconds. Proof: `node --test deploy/hq/pushWait.test.mjs`, red before.
- [x] 1.2 `deploy/hq/push.js`, `deploy/hq/webpush.js`, `deploy/hq/panelPush.js`: the limit, groups of 6, the 20 seconds. Proof: the test green; `push.test.mjs`, `webpush.test.mjs`, `panelPush.test.mjs` still green.
- [x] 1.3 `docs/changes/R-1232.json`. `apps/dashboard/src/crm/logic/whatsNew.ts`: none, nothing new to see.

## Open from build

None.
