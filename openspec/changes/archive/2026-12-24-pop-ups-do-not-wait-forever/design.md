# Design

`PUSH_WAIT_MS = 5_000` in `deploy/hq/webpush.js`, used as `signal: AbortSignal.timeout(PUSH_WAIT_MS)` in five calls: `push.js` (one pop-up, the
Google token, campaign group, member notes) and `webpush.js` (a browser). The signal also covers the reading of the answer.

A stopped call throws, and each place has its catch already: `retry` in push.js, `{ ok: false, gone: false }` in webpush.js, `skipped: 'google'` for the
token. So nobody's address is dropped, and nothing new is written. A pop-up that Google took but answered too late can come two times, as today when
the connection breaks.

Cloudflare lets 6 calls of one run wait for an answer; the others stand in a queue while their own time runs. So `PARALLEL` goes from 10 to 6, and the desk
alerts (`panelPush.js`) go in groups of 6 in place of one by one. After 20 seconds (`CLAIM_MS`) a run asks for no new pop-ups; the next minute takes the
rest. Before, slow phones could make a run longer than the 90 seconds after which a second one starts.

Known limits: a run that `/push/run` starts gets about 30 seconds from Cloudflare; a run that is stopped there loses the pop-ups that it had asked for, as today.

Not changed: the calls to our own gym server (`rpc`). The nightly copy needs up to 55 seconds there.

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| Member notes, offers, fee requests | none | still works: member notes, offers, fee requests (`deploy/hq/push.test.mjs`) |
| Desk pop-ups in the browser | none | still works: desk pop-ups in the browser (`deploy/hq/panelPush.test.mjs`) |
| Outage and WhatsApp alarms | none | still works: outage and WhatsApp alarms (`deploy/hq/outageAlarm.test.mjs`) |

## Who sees what

| Who | Sees |
|---|---|
| Member | Pop-ups in time, also when another phone's address hangs |
| Desk | The same for alerts in the browser, up to 6 at once |

## Other side

| One side | The other side |
|---|---|
| The gym sends a message | Each member's phone gets it in the same minute; the one that hangs is counted as failed |
| A member pays or asks | The desk's browsers get the alert in the same minute |
