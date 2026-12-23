// F551 (R-1223): the made-up numbers of our own phone tests, 9876500100 to 9876500199: iPhone (.github/workflows/ios.yml)
// and Android (apps/mobile/qa/run-device-qa.sh, part u1023). Those tests start a real "Verify with WhatsApp" on the live
// server and never send the message, so the alarm (whatsappStatus.js) must leave them out. A test that starts a real try
// takes its number from this list only: the prefix, then two digits made from the run or the clock. A hundred, because one
// number may start only a few times a day (TF-244).

export const ROBOT_PREFIX = '98765001';

/** All 100 numbers, 10 digits each. */
export const ROBOT_PHONES = Array.from({ length: 100 }, (_, i) => `${ROBOT_PREFIX}${String(i).padStart(2, '0')}`);

/**
 * The key of a number as table phone_inbound keeps it: "robot-<key>" for a number of the list, the plain key for all
 * others. phoneInbound.js uses it when a try starts AND when a message comes, so a real person who owns such a number
 * still verifies; the alarm then leaves the robots out with no keyed hash of its own. PURE.
 */
export const markRobot = (phone, key) => (ROBOT_PHONES.includes(phone) ? `robot-${key}` : key);
