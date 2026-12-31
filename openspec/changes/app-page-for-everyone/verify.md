# Verify: "Get the app" opens one page (R-1408)

A fresh helper, not the builder, 30 Dec 2026. Proof: the full cloud run 52712134906 (commit a63afa91f, all jobs green), its tests opened and found in the log, and its 13 pictures read. The rows marked "repaired" were proven after that, in run 52754526437 (commit a06ba8042).

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | Android phone | PASS | R1408-1 android, picture. A tap on a real phone: after the deploy |
| 2 | iPhone, also one that asks for the computer page | PASS | R1408-1 ios, picture; linkPages, appLink |
| 3 | Computer | PASS | R1408-1 other, picture (the address of the QR code is read, not scanned) |
| 4 | The iPhone app is out | PASS (repaired: the computer had no test) | linkPages "/get-app with the App Store set" |
| 5 | From a reel over the website | PASS | R1408-2 |
| 6 | Straight link with a code | PASS | appLink |
| 7 | A strange code | PASS | appLink |
| 8 | Offer off | PASS | R1408-1, 7 pictures; linkPages |
| 9 | The owner starts or stops the offer | PASS in parts | plusLifeStatus, appLink. The real switch: when the owner starts the offer |
| 10 | HQ does not answer | PASS | appLink: down, slow, older |
| 11 | Before the new app is out | PASS | switches, newAppOut |
| 12 | The owner starts the offer (help) | was FALSE, repaired, PASS | A stop before the first gift closed the two articles again. newAppOut, the case is red on the old code |
| 13 | HQ does not answer the help | PASS (repaired: "slow" had no test) | switches |
| 14 | Picture on phone and computer | PASS | R1408-1, pictures |
| 15 | The gym's WhatsApp message | PASS | appLink |

Neighbours: r579-uat 3 of 3, r911-uat, gyms-site-uat 16 of 16, /app straight way: PASS.
Nothing cut off, no word "TestFlight", no Plus card while the offer is off (English and Hinglish).

After the deploy: read the page as an Android phone, an iPhone and a computer. When the owner starts the offer: the card and a help answer after 10 minutes.
