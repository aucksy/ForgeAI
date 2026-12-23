# Tasks: the gym panel warns when a device is full

Read design.md first: "Exact code" and "Words" hold every line to write. Branch: a fresh worktree of origin/main. Both
switches stay `false` on main until his yes to each. Never run a build or the full test set on the laptop. Commit author
simpleapps108@gmail.com.

## 1. Tests first (red)

- [ ] 1.1 apps/dashboard/test/crm/r947DeviceFull.test.ts: give `FakeIdb` a second mode, `failNextPut` (the request's `onerror` and the transaction's `onerror({ target: { error: quotaError() } })` fire while `t.error` is null, then `onabort`). Add for both stores: "A new copy does not fit" and "A payment without internet does not fit" in that mode. Add "Even that is not enough" (rejects with `NOT_KEPT_WORDS` through `CloudCrmData.recordPayment`). Proof: the tests are red in CI.
- [ ] 1.2 apps/dashboard/test/crm/r947DeviceFull.test.ts: with a saved store whose `save` rejects with a quota error, `deskState().full` is true; after a good save false; after a general error unchanged; an older slow failure after a newer good save leaves it false; `saveCopyNow()` answers true and false. Proof: red in CI.
- [ ] 1.3 apps/dashboard/test/crm/r947StorageBudget.test.ts: remove the tests of `browserFreeLevel` and `readBrowserFree`; add `keepForGood` (asked once, null in Firefox, null when missing, null and logged when it throws). apps/dashboard/test/crm/local.test.ts: `storedChars()` is the length of the saved text. Proof: red in CI.
- [ ] 1.4 apps/dashboard/test/crm/r947DeviceFull.test.ts and needsYou.test.ts: `openReceiptGaps` (one missing, 23 hours, arrived later, marked done, a new one after done, branch prefix), `gapsSeenAfter` (no doubles, newest 200), the "Needs you" line for 1 and 3. cloud.test.ts: `receiptGapsSeen` survives a pull and a change of the gym's name; a gym without it saves the same record as before. Proof: red in CI.
- [ ] 1.5 apps/dashboard/e2e/r947-full-browser-uat.spec.mjs (new), test "a real full browser": `const cdp = await page.context().newCDPSession(page); await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1 })`, then a save; write the error name and which handler fired (request or commit) into the test's log, and expect the old copy still in `forgeai-offline`. Proof: the try-out run on `lab/r947-panel-design`; the finding is written here.
- [ ] 1.6 apps/dashboard/test/crm/r947Off.test.ts: pin both switches off; replace "imported by no file in src" with "with the switches off `deskState().full` shows no line, `NeedsYou` gets no receipt items and `keepForGood` is not called". Keep the other tests of the file. Proof: green in CI at the end of part 2.

## 2. Protection (switch A)

- [ ] 2.1 apps/dashboard/src/crm/data/outbox.ts and apps/dashboard/src/crm/data/savedCopy.ts: `requestError`, `R947_FULL_SCREENS`, `fullScreensOn` and both `onerror` handlers as in design.md. Serves "Waiting payments come first". Proof: tests 1.1.
- [ ] 2.2 apps/dashboard/src/crm/data/cloud.ts: `fullBrowserOutbox` third argument, `full`, `keepCopy`, `saveCopyNow`, `DeskState.full`. Proof: tests 1.2.
- [ ] 2.3 apps/dashboard/src/crm/data/storageBudget.ts and apps/dashboard/src/crm/CrmApp.tsx: `keepForGood` and its call; delete the free space reading. Proof: tests 1.3.
- [ ] 2.4 docs/changes/R-947.json: move `switch_proof` to the new line of `R947_FULL_BROWSER` and add `R947_FULL_SCREENS = false` for web. Proof: scripts/ci/card_check.py is green in CI.

## 3. Screens (switch B, off)

- [ ] 3.1 apps/dashboard/src/crm/data/deskGaps.ts, apps/dashboard/src/crm/data/adapter.ts, apps/dashboard/src/crm/data/cloud.ts, apps/dashboard/src/crm/data/local.ts: `openReceiptGaps`, `gapsSeenAfter`, `receiptGapsSeen`, `storedChars` as in design.md. Proof: tests 1.3 and 1.4.
- [ ] 3.2 apps/dashboard/src/crm/ui/deviceFull.tsx (new), apps/dashboard/src/crm/ui/offline.tsx, apps/dashboard/src/crm/store.tsx: the line, the sheet and the browser-only bar as in design.md; `onTryCopy` calls `db.saveCopyNow` and then `syncOffline`. Proof: e2e 4.1.
- [ ] 3.3 apps/dashboard/src/crm/logic/needsYou.ts, apps/dashboard/src/crm/ui/NeedsYou.tsx, apps/dashboard/src/crm/ui/ReceiptGapsCard.tsx (new), apps/dashboard/src/crm/ui/screens/Today.tsx: the count, the line and the card as in design.md. Proof: tests 1.4 and e2e 4.1.
- [ ] 3.4 apps/dashboard/src/crm/lang/hinglish.ts: every row of design.md "Words". Run the member-words skill on both columns and write its changes into design.md first. Proof: apps/dashboard/test/crm/hinglish.test.ts in CI.
- [ ] 3.5 apps/dashboard/src/crm/logic/whatsNew.ts: `ADMIN_NEWS_PENDING` entry `pending-device-full` with the two lines of design.md. The help article in deploy/panel/helpArticles.js is not added here: it is public at once, so it goes in with switch B (5.3). Proof: apps/dashboard/test/crm/whatsNew.test.ts in CI.

## 4. Real pictures (never drawn)

- [ ] 4.1 apps/dashboard/e2e/r947-full-browser-uat.spec.mjs, on branch `lab/r947-panel-design` only, where one commit sets both switches to `true`. A full browser is played by an init script: while `localStorage['e2e-full'] === '1'`, `IDBObjectStore.prototype.put` on the database `forgeai-offline` throws `new DOMException('full', 'QuotaExceededError')`. Helpers from apps/dashboard/e2e/support.mjs: openApp, startOnlineGym, addDeskPerson, secondPhone, signIn, expectFitsPhone, clockTo. The missing receipt is made for real: three payments without internet (D1-0001 to D1-0003), back online, the row of D1-0002 deleted from the server mock, the clock 25 hours on, the owner signs in on a second phone. Proof: the spec is green in CI.
- [ ] 4.2 Same spec, pictures at 360 x 800 and 1280 x 900, light and dark, saved the way joinpay-uat.spec.mjs saves them: owner and desk with the line (internet on); desk with the line under "Offline" and one payment waiting; the sheet before, with "There is room again" and with "Still out of space"; owner's Today with 1 missing receipt, with 14, and after "Done, hide this"; desk's Today with nothing extra; the browser-only line (a saved gym of 4 million characters) and the demo gym without it; one Hinglish picture of each at 360. `expectFitsPhone` on each phone picture. Proof: artifact dashboard-uat-pictures.
- [ ] 4.3 Push to `lab/r947-panel-design`, then run `gh workflow run ci.yml --ref lab/r947-panel-design` (a push to a lab branch does not make the picture download). Read every picture beside design.md "Words", every number beside its label, and the sheet's height on 360 x 800; run the impeccable critique; fix; at most 2 rounds. Proof: the run ids and one line per picture in this file.
- [ ] 4.4 Publish one design board that holds only these pictures with their run id, before and after, phone and computer; put its link in the proposal's Gate line "Design board". Proof: the link opens and every picture on it is from the run.
- [ ] 4.5 STOP. Ask his yes for switch A and, on the board, for switch B, each by name. Write his words with date and time in the Gate. Proof: the Gate lines.

## 5. Landing and proof

- [ ] 5.1 Push parts 1 to 3 as one commit with both switches `false` to `land/r947-panel`; read the CI result. Proof: CI green, run id here.
- [ ] 5.2 Fresh-eyes review of the pictures (fresh-eyes-screens helper) and a code review by a fresh helper with design.md; fix each real finding with a test. Proof: review.md rows.
- [ ] 5.3 After his yes to A: `R947_FULL_BROWSER = true`, r947Off.test.ts and docs/changes/R-947.json changed in the same commit, to `land/r947-a`. After his yes to B: the same for `R947_FULL_SCREENS`, plus the help article, in `land/r947-b`. Each goes live with the next panel deploy he approves (release playbook); the news entry moves with B. Proof: CI green and a dated live read of the panel's version.
- [ ] 5.4 Live test in Crispy Curves only (his standing yes): after B, open Today as the owner; compare the card's numbers with the gym's receipts list; take one payment without internet and see it arrive once. Proof: dated live read and picture in verify.md.
- [ ] 5.5 UAT types of the quality playbook, run ids here: interruption (reload while full), offline and back, edges (14 receipts, 4 million characters), two devices, older panel (a gym record with an unknown key), both switches off. Phone app, watch and install over: not touched. Proof: the table here.
- [ ] 5.6 docs/system-map/features.json: name data/storageBudget.ts and data/deskGaps.ts in F-panel-1023 and F-panel-711; docs/system-map/FIX-QUEUE.md row D-14 and docs/OWNER-INBOX.md rows R-947: panel part's new state. Proof: scripts/ci/test_system_map.py in CI.
- [ ] 5.7 A fresh agent runs openspec-verify-change and writes verify.md with one row per scenario title of the spec. Proof: verify.md with PASS rows.

## Open from build
