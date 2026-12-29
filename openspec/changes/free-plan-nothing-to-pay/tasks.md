## 1. Build
- [x] 1.1 `apps/dashboard/public/join-online.html`: `freePlan()`, `canPayOnline()`, the words `freeNote` and `doneFree` (en, hi).
- [x] 1.2 Test in `apps/dashboard/e2e/joinpay-uat.spec.mjs`: "R-1370 page: a free plan has nothing to pay …".
## 2. Proof
- [x] 2.1 The test is red on the old page and green on the new one (cloud); pictures joinpay-page-10 and 11 read. Red: run 52088309014. Green: run 52089558826.
- [x] 2.2 joinpay-uat, selfjoin-uat and jointrial-uat stay green. Run 52089558826: 1,179 of 1,179 browser tests.
- [x] 2.3 Live with the gym panel after the one of 27 Dec. Live since 28 Dec 2026, 19:30 IST (panel of a824396b4). Read on 29 Dec, 08:57: the live page is the same file, letter for letter.
