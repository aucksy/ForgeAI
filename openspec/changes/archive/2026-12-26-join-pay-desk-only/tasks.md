## 1. Panel Worker
- [x] 1.1 deploy/panel/wrangler.jsonc: "JOIN_PAY": "off", with the reason in the comment block.
- [x] 1.2 deploy/panel/switches.test.mjs: test "R-1113 slice 0: wrangler.jsonc keeps JOIN_PAY "off"" (fails on the
      old "live", passes on "off"); existing R-555 off tests in joinPay.test.mjs and renewPay.test.mjs run again.

## 2. Ship
- [x] 2.1 Slot from the testing chat; push to land/join-pay-off; read the CI result.
- [x] 2.2 After it lands, deploy the panel Worker from main (holding 1b); read GET https://app.mettleup.fit/api/switches
      and record the time and joinPay false here.
- [x] 2.3 Read a live join page: it says "Pay at the desk" and offers no payment.

Proof (21 Dec 2026): CI 50841332042 green; landed; deployed from main aeae53898 (tag deploy-panel-20261221T162530Z);
live 16:26:19 UTC: /api/switches joinPay false; pay-info online false; join page "Pay at the gym desk."
