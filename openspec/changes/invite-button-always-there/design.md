# Design

**Where:** `InviteFab.tsx`, mounted once in `CrmApp.tsx` beside `AssistantFab`. The three hooks that say "a sheet is open",
"the person types" and "the page scrolls down" move unchanged from `AssistantFab.tsx` to `ui/cornerHooks.ts`; both buttons use them.

**Place:** right edge 16 px (phone) or 28 px (computer), like the AI button. Bottom: the AI button's place when it does not
show for this person; else above it with a 12 px gap. Height 48 px. Under sheets and toasts (zIndex 34, AI button 35).

**Look:** raised surface, thin border, normal ink, the QR icon and the words. No orange: one loud button in the corner.

**Room:** `--invite-fab-space` (56 px phone, 40 px computer) is added to the page's bottom padding in `AppShell.tsx`.

**Source of truth:** none. The button only opens `/settings/invite`. No server call.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner, AI Assistant on | Both buttons, invite above | Open either |
| Owner, no AI Assistant or offline | The invite button in the AI button's place | Open the invite page (it works without internet as today) |
| Front desk | The invite button in the AI button's place | Open the invite page (allowed today) |
| Demo gym | No button | - |
| Anyone on Invite members or on the AI Assistant's page | No button | - |

## Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| Tap on the button | nobody | the invite page opens on this device only | - | at once |
| Link or poster used from there | the member | the same join page as today | as today | as today |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| `AssistantFab.tsx`, `cornerHooks.ts` | The AI Assistant's button and side panel | still works: the AI Assistant button | `assistant-uat.spec.mjs`, `today-fit-uat.spec.mjs` |
| `AppShell.tsx` bottom padding | Every page of the panel | still works: the end of every page | `invite-button-uat.spec.mjs` (4 pages, phone; Members, computer) and all browser journeys |
| `CrmApp.tsx` | The demo gym | still works: the demo gym | `invite-button-uat.spec.mjs`, demo journeys |
| "Invite poster" on Today | Quick buttons | still works: the quick buttons on Today | `quickactions.spec.mjs` |
| Help article "Put up the join poster" | Help page, HQ's list of names | still works: the help article | `helpArticles.test.mjs`, `english.test.mjs` |
