# Tasks: kept-words (R-1391)

## 1. Tests first
- [x] 1.1 apps/dashboard/test/crm/assistant/keptWords.test.ts (D1 to D4). Proof: it needs functions that the old code does not have.
- [x] 1.2 apps/dashboard/e2e/kept-words.spec.mjs (D2 to D5). Proof: the small try-out.
- [x] 1.3 deploy/panel/assist.test.mjs, deploy/panel/pageChat.test.mjs (D6). Proof: run on the laptop, 27 Dec 2026.

## 2. Build
- [x] 2.1 apps/dashboard/src/crm/assistant/conversation.ts, apps/dashboard/src/crm/assistant/ui/useConversation.ts, apps/dashboard/src/crm/assistant/ui/Cards.tsx (D1 to D3). Proof: 1.1 and 1.2.
- [x] 2.2 apps/dashboard/src/crm/assistant/ui/AssistantHome.tsx, apps/dashboard/src/crm/assistant/ui/VoiceSheet.tsx (D4). Proof: 1.1 and 1.2.
- [x] 2.3 apps/dashboard/src/crm/ui/screens/MemberDetail.tsx, apps/dashboard/src/crm/ui/forms/MemberFormSheet.tsx, apps/dashboard/src/crm/logic/autoReminders.ts, apps/dashboard/src/crm/shop/JoinCode.tsx, apps/dashboard/src/crm/brand/BrandingScreen.tsx, apps/dashboard/src/crm/lang/hinglish.ts (D5). Proof: 1.2.
- [x] 2.4 deploy/panel/assist.js, deploy/panel/pageChat.js, docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md (D6). Proof: 1.3.
- [x] 2.6 apps/dashboard/src/crm/assistant/useAssistant.ts, apps/dashboard/src/crm/assistant/conversation.ts (D7). Proof: apps/dashboard/test/crm/assistant/walletBranch.test.ts and 1.1.
- [x] 2.5 apps/dashboard/src/crm/logic/whatsNew.ts. Proof: apps/dashboard/test/crm/whatsNew.test.ts.

## 3. Check and land
- [x] 3.1 A fresh reader of this plan and the code, openspec/changes/kept-words/review.md. Proof: each point answered there.
- [x] 3.2 Cloud run, pictures read, then land/ together with R-1390, openspec/changes/kept-words/verify.md. Proof: run ids there. Done: run 52248669621, green (28 Dec 2026).
- [x] 3.3 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md. Proof: the line.

## Open from build
