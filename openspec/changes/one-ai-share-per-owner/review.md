# Review: one-ai-share-per-owner (R-1327)

A fresh reader, 26 Dec 2026, on commit 284ad61c4 (read only, nothing was run). No P1 and no P2: no paying gym is stopped or counted, HQ's totals do not change, a failed count breaks no answer and no credit, and no phone number stands in the table or in a log.

| Find | Answer |
| --- | --- |
| P3-1 The old coded rows went only when a later trial question was counted | Repaired: the nightly clean-up of the worker takes them (`deleteOldOwnerRows`) |
| P3-2 The number of a sign-in is not always proven | Written under "Out of scope". Both ways are slow, and the $15 stop holds |
| "The AI is not asked" was only read | The test looks at it now |

Two owners of one gym have a share each, and the gym's own share still holds both. A changed number starts a new share. Both are fine.
