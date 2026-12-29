# Tasks (member app only)

- [x] 1. Rules in `apps/mobile/src/lib/feedbackButton.ts`: screenStrip (fills), buttonRestsOn, tabFills, tabSpacer (tab), buttonAfterScroll, listEndRoom. Proof: `apps/mobile/test/lib/bubbleStrip.test.ts`
- [x] 2. `apps/mobile/src/components/ui/PageFill.tsx`; its use in `ui/Screen.tsx`, `ui/Sheet.tsx`, `BubbleRoom.tsx`, `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `tracker/components/TrackerTabBar.tsx`. Proof: `bubbleStrip.test.ts`, `typingRoom.test.ts`
- [x] 3. The 17 pages with their own list (design.md, 1). Proof: `apps/mobile/test/lib/bubbleListRoom.test.ts`, "each list that fills holds the room itself"
- [x] 4. `apps/mobile/src/components/feedback/FeedbackButton.tsx`: steps aside; no touch and not read while away; never with a screen reader on. Proof: `bubbleStrip.test.ts`
- [x] 5. Phone flow `apps/mobile/qa/uat-rel-r872-strip.yaml` turned round; `sub-help-back.yaml` before the 5 waits in `uat-rel-r482-a-add.yaml`, `-d-swap.yaml`, `-g-shoulder.yaml`. Proof: parts uat and u482 green
- [x] 6. Picture part u1410look in `apps/mobile/qa/run-device-qa.sh` with `u1410-look.yaml`. Proof: 24 pictures, read by MAIN and shown to the owner
- [x] 7. One whole Android round on the branch (`python scripts/ci/qa_dispatch.py`). Proof: run id in `docs/changes/R-1410.json`
- [x] 8. `docs/changes/R-1410.json` gates, `docs/system-map/features.json`, `PROGRESS.md`. Proof: card check in the quick check

## Open from build

None.
