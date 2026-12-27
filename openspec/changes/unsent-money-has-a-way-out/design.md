# Design: unsent-money-has-a-way-out

Paths under apps/dashboard/src/crm. Find the place by name, not by line.

## D1. The boxes "Remove {name}?" and "Sign {name} out everywhere?"
auth/PeopleScreen.tsx, the `ConfirmSheet` for 'remove' and 'signout': give it `more` (exists in ConfirmSheet) when the person is not `me` and was ever signed in (`devices > 0 || lastSeenAt`). A person who never signed in, or your own other devices: no line.

## D2. The sign-in page of a device that holds something
- data/outbox.ts: `export interface LeftHere { gymId: string; things: number; payments: number }`, pure `leftHereOf(docs: readonly unknown[]): LeftHere[]` (one row for each gym with 1 or more items; each doc through `usableOutbox` with its own gymId; `payments` = items with a `payment` record that is not a cancel, `isReceiptCancel(i)` false; `things` = all items), and `browserLeftHere(): Promise<LeftHere[]>`: `getAll()` of the store, read only; no IndexedDB, or an error: `[]` and one console.warn. It never writes. The demo gym never makes this store (only CrmApp's SessionRoot does), so nothing to leave out.
- ui/Welcome.tsx: read once when the page opens, and again when `authNotice` changes. Add up all gyms. Not while the page of a waiting PIN shows (`pinWaits`), and not on the old address (`window.location.hostname === OLD_HOST` of move/move.ts: its own banner says it already). A line under the notice, role="status", data-testid="left-here-line", colour `color.warning`, the style of the notice box. No line when `things` is 0.
- A sum, a member's name and a gym's name are never shown: a signed-out screen is open for everybody.
- After somebody of the gym signs in, today's code sends it (`flushOutbox('opening')`).

## D3. Why things wait
- data/cloud.ts: private `blockedBy: 'plan' | 'paused' | null`. `flushOutbox` sets it to null at its start (after the two early returns), to 'paused' where `isSuspended(e)` stops the loop, to 'plan' where `PLAN_(READ_ONLY|BASIC|NO_NEW_MEMBERS)` stops it. Not for busy, 503, BAD_KEY. `DeskState.blocked` carries it; `OfflineInfo.blocked` too (null in NO_OFFLINE).
- 'waits' (code review, 27 Dec): online, and each thing that was not refused has its own reason in the bar (another person must send it; no space). Nothing is on its way, so sign out and the branch switch are allowed. "Sign out of this device?" says: {n} saved on this device cannot be sent now. The top of the page says why. If you sign out, everything stays on this device. The owner must sign in here again.
- A change of `blockedBy` must redraw the bar: `refresh()` returns true for it too (the way `stuckChanged()` does).
- ui/offline.tsx, `DeskBar`: when online, `sending > 0` and `state.blocked`: the words of the table in place of "Internet is back. Sending…". 'plan' and owner: a link `PAY_NOW` to `#${PAY_PATH}`, as LapseBanner does. While offline nothing changes.
- auth/PeopleScreen.tsx, "Sign out of this device?": with `unsent > 0` and `blocked`: the words of the table, and `blocked={unsent > 0 && !deskBlocked}`.
- branches/BranchSwitch.tsx, AllBranches.tsx, BranchesCard.tsx (one shared helper `cannotLeaveBranch`): `blocked = offline || (waiting > 0 && !deskBlocked)`; the line WAIT_FIRST_WORDS shows only when it blocks.

## D4. "Open their page"
- `DeskState.held[]` gets `onList: boolean`: the member is in `onScreen` of `deskState()` (this includes a member who still waits on this device; fine, they have a page).
- ui/offline.tsx: first in the row of a held item: Button "Open their page", data-testid="held-open-member", when `h.kind !== 'member' && h.onList && !h.memberMissing`, for every role that sees the bar. It calls `navigate('/members/' + h.memberId)` of ui/router.tsx. For the front desk the row of buttons now shows, with this one only.

## D5. The other branch's money
New branches/OtherBranchHere.tsx, placed in CrmApp's SessionRoot as the first child inside `CrmProvider` (so it can read `useOffline`). When `multi && canOpenOthers`: read `browserLeftHere()` once when the branch list is there. For each row whose gymId is another branch of the list: the line of the table and a Button "Open {branch}" (data-testid="other-branch-open") that does what BranchSwitch's `pick` does (`replace('/')`, `switchTo(gymId)`, the same error words). The button is off while BranchSwitch is off (one shared helper `cannotLeaveBranch(info)` in ui/offlineContext.ts, used by both). A gym that is not one of the owner's branches: no line (its own owner must sign in; the sign-in page says "the owner of that gym"). The panel starts again after a switch, so the line is read again.

## Words (copy letter by letter; Hinglish through lang/hinglish.ts where the neighbours have it)

| Where | Words |
| --- | --- |
| D1 | Did {name} take payments or add members without internet? Then first ask {name} to open this panel with internet. When the top of the page says “All sent”, or says nothing, you can go on. What is not sent stays on that device, and your records do not show it. |
| D2, 1 payment | 1 payment taken on this device is not in the gym’s records yet. Ask the owner of that gym to sign in here once, with internet. Then it is sent, or the top of the page says why not. After that, the owner signs out again on this device. |
| D2, more payments | {n} payments taken on this device are not in the gym’s records yet. Ask the owner of that gym to sign in here once, with internet. Then they are sent, or the top of the page says why not. After that, the owner signs out again on this device. |
| D2, no payment, 1 thing | 1 thing saved on this device is not in the gym’s records yet. Ask the owner of that gym to sign in here once, with internet. After that, the owner signs out again on this device. |
| D2, no payment, more | {n} things saved on this device are not in the gym’s records yet. Ask the owner of that gym to sign in here once, with internet. After that, the owner signs out again on this device. |
| D3, paused | {n} saved on this device waiting: MettleUp has paused this gym. Everything is sent by itself when the gym is switched on again. |
| D3, plan, owner | {n} saved on this device waiting: your MettleUp plan has run out. Everything is sent by itself after you pay. |
| D3, plan, others | {n} saved on this device waiting: the gym’s MettleUp plan has run out. Everything is sent by itself after the owner pays. |
| D3, sign out, paused | {n} saved on this device cannot be sent now, because MettleUp has paused this gym. If you sign out, everything stays on this device. The owner must sign in here again when the gym is switched on. |
| D3, sign out, plan | {n} saved on this device cannot be sent now, because the gym’s MettleUp plan has run out. If you sign out, everything stays on this device. The owner must sign in here again after the plan is paid. |
| D4 | Open their page |
| D5, 1 payment | 1 payment taken on this device for {branch} is not in its records yet. Open {branch} here with internet. Then it is sent, or the top of the page says why not. |
| D5, more payments | {n} payments taken on this device for {branch} are not in its records yet. Open {branch} here with internet. Then they are sent, or the top of the page says why not. |
| D5, no payment | {n} saved on this device for {branch} waiting to send. Open {branch} here with internet. |
| D5, button | Open {branch} |

## Each state

| State | Sees |
| --- | --- |
| Removed person, payment waits | The two lines on the sign-in page |
| Signed out by the owner ("sign out everywhere"), payment waits | The signed-out words and the line |
| Signed out by hand with only refused things | The line (today's box said that they stay) |
| Removed person, nothing waits | As today |
| Private window, no IndexedDB | As today |
| The old web address | Its own banner, not the new line |
| Two gyms of two owners on one computer | One line with all of it added up; each owner sends the part of their gym, and the line then shows the rest |
| Owner with 2 branches; the PIN opens branch A, the money waits for B | Sign-in page: the line. After sign-in: the D5 line with "Open B". B opens and sends it |
| The same, and branch A has unsent things too | The button is off until A is sent |
| Online, gym active | "Sending 3…", as today |
| Paused gym, things wait | The paused words; sign out and the branch switch work |
| Offline | As today |
| Refused payment, member archived | The button opens the page; an archived member has a page |
| Refused payment, member not on the list | Today's words "is not on your member list", no button |
| Two tabs | Both read the same list; the line is read when the page opens |

## Neighbours that must still work
Sign out is blocked while something can still be sent; `Clear offline copy`; "All sent"; the lapse banner; the waiting PIN page; the demo gym; two tabs; the branch switch; the banner of the old address; the update line.
