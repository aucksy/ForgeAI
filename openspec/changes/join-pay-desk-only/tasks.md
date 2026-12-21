## 1. Panel Worker
- [x] 1.1 deploy/panel/wrangler.jsonc: "JOIN_PAY": "off", with the reason in the comment block.
- [x] 1.2 deploy/panel/switches.test.mjs: test "R-1113 slice 0: wrangler.jsonc keeps JOIN_PAY "off"" (fails on the
      old "live", passes on "off"); existing R-555 off tests in joinPay.test.mjs and renewPay.test.mjs run again.

## 2. Ship
- [ ] 2.1 Slot from the testing chat; push to land/join-pay-off; read the CI result.
- [ ] 2.2 After it lands, deploy the panel Worker from main (holding 1b); read GET https://app.mettleup.fit/api/switches
      and record the time and joinPay false here.
- [ ] 2.3 Read a live join page: it says "Pay at the desk" and offers no payment.
