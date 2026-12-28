# Tasks: gym-money-out-of-hq (R-1394)

## 1. Tests first
- [x] 1.1 deploy/hq/hq.test.mjs: the five answers (list, one gym, status, trial, plan) have no money of the gym. Proof: red before 2.1, green after, on the laptop.
- [x] 1.2 apps/dashboard/e2e/hq-gym-money.spec.mjs: both pages at 360 and 1280, with pictures. Proof: the try-out.

## 2. Build
- [x] 2.1 deploy/hq/api.js (D1). Proof: 1.1.
- [x] 2.2 apps/hq/public/app.js (D2). Proof: 1.2.
- [x] 2.3 docs/legal/data-agreement.body.html, apps/dashboard/public/data-agreement.html (D3). Proof: scripts/legal_pages.py --check.

## 3. Check and land
- [x] 3.1 A fresh reader of this plan, openspec/changes/gym-money-out-of-hq/review.md. Proof: each point answered there.
- [x] 3.2 Whole cloud run together with R-1392, openspec/changes/gym-money-out-of-hq/verify.md. Proof: run ids there. Done: run 52248669621, green (28 Dec 2026).
- [x] 3.3 The question to Aakash names the removal and the order (HQ first, then the panel), D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md. Proof: the line.

## Open from build
