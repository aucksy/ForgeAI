# Design

- `MemberDetail.tsx`: the button, its sheet and its two states go. The card "Training pattern" stays.
- `WorkoutCodeCheckSheet.tsx`, `logic/claimMatch.ts`, `logic/claimCode.ts` and `test/crm/claimMatch.test.ts` go: nothing else reads them.
- `ExtendMembershipSheet.tsx`: the prop `gift` goes, its only caller was the sheet. The reason "Gift - Extra days" stays a choice.
- `OffersSection.tsx`: the sentence for a server without the offers names the way that works.
- The member app is not changed. It still holds the old code maker (`apps/mobile/src/shop/claimCode.ts`), which no screen shows.
- News for owners: one line in the waiting list, moved to the news of the day by the deploy of 27 December.
