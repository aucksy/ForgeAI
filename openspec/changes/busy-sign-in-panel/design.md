# Design: busy-sign-in-panel

## D1. One rule in `routedFetch` (apps/dashboard/src/lib/serverAddress.ts), part 3

After an answer by our address, in this order:
1. The answer has no stamp of the gym server: as before (R-55, R-1264 D3a).
2. Else, when the status is 429 and the path after our base starts with `/auth/v1/`, but not with `/auth/v1/logout`: `tryDirect(path, init)`, one time. Its answer is given back.
3. `tryDirect` gives null (no answer, more than 4 s with no sign, more than 8 s in all, or a page that is not JSON): the first answer is given back.
4. The caller cancelled: the cancel goes on to the caller, as for every request.

A sign-out is not asked again: its good answer is empty, and D1.3 would call that no answer.

Nothing is remembered: `directUntil`, `ourUntil`, `fails` and `proven` do not change, so the next request takes the same way as before.

Why the 8 seconds: some networks shut the direct address. The sign-in part holds a lock while it waits; with no end the open panel would stand still.
