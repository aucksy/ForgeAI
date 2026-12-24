# Tasks

## 1. Admin panel (apps/dashboard)
- [x] 1.1 Move the three hooks to `src/crm/ui/cornerHooks.ts`; `AssistantFab.tsx` imports them. Proof: assistant-uat.spec.mjs
- [x] 1.2 `src/crm/ui/InviteFab.tsx`, mounted in `CrmApp.tsx`; room in `AppShell.tsx`. Proof: invite-button-uat.spec.mjs
- [x] 1.3 What's new line `pending-invite-button`; help step 1 of "invite-poster-and-gym-code". Proof: whatsNew.test.ts, helpArticles.test.mjs

- [ ] 1.4 F596: `useStandsOnButton` in `src/crm/ui/cornerHooks.ts`, used by `InviteFab.tsx` on a phone. Proof: `test/crm/inviteFab.test.ts`, the F596 case of `e2e/invite-button-uat.spec.mjs`
- [x] 1.5 F596: no round button while a payment QR shows (`data-pay-qr` in `src/crm/pay/PayQr.tsx`, read in `cornerHooks.ts`). Proof: the Shop order in `e2e/desk-money-parts.spec.mjs`, phone and computer

## 2. Tests
- [x] 2.1 `test/crm/inviteFab.test.ts`: place and hidden pages
- [x] 2.2 `e2e/invite-button-uat.spec.mjs`: every scenario above, pictures r1190-*.png

## 3. Proof
- [x] 3.1 Critic; `openspec/changes/invite-button-always-there/review.md`. Proof: review.md
- [x] 3.2 Cloud run on lab/invite-button; read the pictures; fresh eyes. Done: run 51443093033 (landing run, green), pictures read
- [x] 3.3 land/ push; pictures and the yes line for the live deploy. Done: on main 2c902beac, 24 Dec 2026, 03:18 IST; line in READY-FOR-MY-YES.md
- [ ] 3.4 Live read after the deploy; verify.md

## Open from build
