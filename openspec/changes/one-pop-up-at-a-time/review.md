# Critic review of one-pop-up-at-a-time (goldfish-critic, 24 Dec 2026, 17:17)
Code: `D:/Apps/ForgeAI/wt-mobile-t2red/apps/mobile/`. Nothing was run. **Serious finds: none** (no money, data or privacy). **Verdict: repair the plan first.** Worth it: the free-month part before 17 January 2027, and the gym icon part is small.

| # | P | Find | Repair of the plan |
|---|---|---|---|
| C1 | P1 | The update hides itself for a LATER question (design.md 5, `!questionOpen`). When "Your gym let this phone go" (`src/shop/GymIconOffer.tsx:102`) comes while the update is up, the two swap in one frame. The update never notes its closing (`src/components/UpdatePrompt.tsx:143`), so the question waits 0 ms (`src/components/ui/ConfirmSheet.tsx:121`). If Android loses it, all pop-ups stay hidden until a restart. | A question blocks only the OPENING. Once up, the update stays, and a later question opens on top, as today. If this is not taken: drop the `UpdatePrompt` part, its gain is P4. |
| C2 | P1 | Task 1.3: the plain tap on "^Close$" is a known faulty tap; it can hit the backdrop (`qa/uat-rel-r461-plus.yaml:73-79`). | Add `below: "^See your plan$"`. |
| C3 | P2 | Test 1.3 may be green on the old code: the qa-plan link leaves the tabs and returns, so the update can open again above the notice and hide it from Maestro; after "Later" the notice shows on old code too. | After picture 1: `stopApp`, `launchApp`, wait 30 seconds for the notice. Old code already marked it as seen (`src/plan/PlanNotice.tsx:32`), so it never comes back. This also proves P4. "Later" in a second pass with `behind=6`. Run the flow one time on old code. |
| C4 | P2 | U1 and G1 have no working proof. | U1: open a delete question on the Workout tab, open `qa-update?behind=7`, see no update, tap Cancel, see the update. G1: join as in `qa/uat-lab-1b-icon.yaml`, finish a workout; on the summary press Home and open again: no offer; tap Done: offer. Put that flow and `uat-rel-t74-gym-icon.yaml` in the impact map. |
| C5 | P2 | The notice now opens 4 seconds into use, over any sheet that the member opened on a tab; the app only knows when sheets close (`src/components/ui/Sheet.tsx:60`). | Accept it, but correct "no other pop-up is up" in the summary and the spec. |
| C6 | P3 | `phoneUpdateUp: s.popup` can be true with nothing drawn (`src/lib/updateStore.ts:233`, `UpdatePrompt.tsx:122`). | `s.popup && s.kind != null`. |
| C7 | P3 | The watch check also starts at 4 seconds (`src/components/WatchUpdatePrompt.tsx:81`), so the free month can come first. | "Last in the line" is not guaranteed; correct that comment. |
| C8 | P3 | Task 3.4 names no system-map file. | Name it. |

Checked and good: no two pop-ups wait for each other for ever; join link, terms page, under 18, no net and iPhone hold; the restore question can no longer open (`src/cloud/restoreAsk.ts:191`). Not checked: other tests that read these files.

## Answers (24 Dec 2026, each find read again in the code)
| Find | Taken? | Where |
|---|---|---|
| C1 | Yes, by its second way: the `UpdatePrompt` part is dropped. The safe form (blocks only the opening, then stays) is 10 lines, over the limit of 5; the 4-line form can lose the update on Android. The update over an open question stays as today (P4) | design.md 6 (with the code), proposal.md "Out"; the U1 requirement is out of spec.md |
| C2 | Yes, on every "Close" of the new test | design.md 9 |
| C3 | Yes: close and open the app after picture 1; "Later" is pass 2 with `behind=6`; one round on the old code | design.md 9 and 11, tasks 1.3 and 1.7 |
| C4 | G1 yes, as added lines in `uat-lab-1b-icon.yaml`, not a new file. U1 no: its part is dropped (C1). Both icon tests are in the impact map. Added: pass 3, the workout summary (P3), which had only a loose helper step | design.md 7, 9 and 10, tasks 1.4 |
| C5 | Yes, accepted, and the words are corrected | proposal.md summary, spec.md first requirement, design.md 6 |
| C6 | Yes: `s.popup && s.kind != null` | design.md 4, checked in design.md 8 |
| C7 | Yes: the comment no longer says "last in the line". No double pop-up comes from it: the watch pop-up waits for an open question (`WatchUpdatePrompt.tsx`, `otherPopup`) | design.md 2 |
| C8 | Yes: `docs/system-map/features.json`, rows F-phone-1702 and F-phone-937 | tasks 3.3 |

Also changed: the task that only corrected two comments (`memberPlanStore.ts`, `_layout.tsx`) is out, because it touches shared files for no gain. The unit tests were planned on a `try/` branch, but ci.yml does not run there; they now run on `land/`.
