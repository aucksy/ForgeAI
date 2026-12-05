/**
 * @forgeai/theme — shared by apps/mobile and apps/dashboard.
 *  - palette.ts: the raw palette + spacing/radius scales (platform-neutral plain values).
 *  - brand.ts: gym branding, Level 1 — one brand colour (+ optional background tone) → the full
 *    phone palette with its WCAG checks. The app repaints itself with it; the panel previews it.
 */
export * from './palette';
export * from './brand';
// R-160: the brand colour read from the gym's logo (pixels in, a suggestion out; no AI).
export * from './logoColour';
// R-124: the gym's opening hours (rules, India-time "open now", words), shared so both apps agree.
export * from './gymHours';
// T66 (#30 A): which pack a gym is on and what each pack has; hasFeature() behind PLAN_GATE_ON (off).
export * from './plans';
// F56 (R-461): MettleUp Plus for members without a gym: free vs paid, the free month, the gym and staff unlock.
export * from './memberPlan';
// F137: the ready list of gym machines for "Busy machines" (admin app list, server keys, member app sends).
export * from './busyMachines';
// T74 (R-356): the gym's home-screen shortcut icon (logo edge colour, size inside the safe circle).
export * from './shortcutIcon';
// R-580: every mobile number box keeps only the 10-digit Indian number (autofill "+91 98765 43210" -> 9876543210).
export * from './indianMobile';
// R-795 (A-37): other people's text goes into an AI prompt only inside a fence marked as data (app and Workers).
export * from './untrustedText';
