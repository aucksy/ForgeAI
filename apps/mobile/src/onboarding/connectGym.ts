/**
 * R-782 / R-891 / R-1060: the gym's ways in for a member with no gym. Since R-1060 (approved onboarding prototype,
 * D16, D24) they all live on the Gym tab door (JoinGymCard): the "Connect your gym" page is gone and its route
 * redirects to the door. Owner: "Say Plus features" - never "paid features".
 */

export const CONNECT_GYM = {
  scan: 'Scan the QR code at your gym',
  typeCode: 'Type a gym code',
} as const;

/**
 * R-1060 (approved onboarding prototype, screen gymDoor e2; decisions D16, D24): the Gym tab door for a member with no
 * gym, in the prototype's order: title, "Verify with my phone number" (Find my gym), its small hint, then scan and
 * "Type a gym code" (CONNECT_GYM), then what the gym brings, then the no-gym line.
 */
export const GYM_DOOR = {
  title: 'Join your gym',
  verify: 'Verify with my phone number',
  verifyHint: 'Use the number you gave your gym. It takes one WhatsApp message.',
  perksTitle: 'With your gym in the app',
  perks: [
    'Your trainer’s workout plans, right on your Workout tab.',
    'Your membership: your plan, its end date and the days left.',
    'Send questions or feedback to your gym.',
  ],
  noGym: 'No gym? Everything else works without one.',
} as const;

/**
 * R-1060 G2 / J14: the door's line. Android (and iPhone once Plus can be bought with Apple) names MettleUp Plus; an
 * iPhone without its payments switch does not (Apple 3.1.1). The caller passes iphonePaymentsLiveHere(). R-1405: a member
 * with MettleUp Plus for life reads only the first sentence: nothing of theirs ends with a gym plan. PURE.
 */
export function gymDoorLine(iphone: boolean, iphonePaymentsLive: boolean, gift = false): string {
  if (gift) return 'If your gym uses MettleUp gym software, verify your membership.';
  const what = iphone && !iphonePaymentsLive ? 'every MettleUp feature' : 'every MettleUp Plus feature';
  return `If your gym uses MettleUp gym software, verify your membership. You get ${what} free while your gym plan is active.`;
}

/**
 * R-1060 (D16, D25), changed by R-1103 #1 (owner, 19 Dec 2026: "After Sign in process or skipping the sign in process
 * still landing to GYM section and not workout section"): "Start training" always lands on the Workout tab, with or
 * without a gym. The Gym tab door stays one tap away in the tab bar. PURE.
 * `importing`: the welcome picked "From Hevy" or "From Strong" (test builds' "Bring workouts", D20). Its promise is that
 * the import opens after Start training (U-M2); the import opens on the Workout tab, so she stays there (whole run
 * 49411933271: the move to the Gym tab closed the import that had just opened).
 */
export function afterSetupPath({ inGym, importing = false }: { inGym: boolean; importing?: boolean }): string {
  void inGym;
  void importing;
  return '/workout';
}

/** R-1060: Find my gym; 'iphonecode' = the iPhone's own ask after a sign-in with no gym (findGymAskDue). PURE. */
export function findGymPath(from?: 'iphonecode'): string {
  return from === 'iphonecode' ? '/find-gym?from=iphonecode' : '/find-gym';
}

/**
 * R-891: Find my gym found no gym for the number. Opened from the verify pop-up or from Connect your gym, the member's
 * gym already uses MettleUp, so the answer is "Not on your gym's list yet" with Try again ('list'); a plain Find my gym
 * offers "Tell my gym" ('tell'). PURE.
 */
export function findNoneCard(from: string | undefined): 'list' | 'tell' {
  return from === 'verify' || from === 'connect' ? 'list' : 'tell';
}

/**
 * join-one-journey B1, B5: the same, with a gym on this phone: "Type a gym code" and "Tell my gym" cannot help her, so
 * she sees that her number is not on her gym's list ('inGym'), as on the Gym tab, with "Try another number". `ask` =
 * "Ask the desk to add me": adults only, and gone when another ask cannot help now (deskAskCard.deskAskStep). PURE.
 */
export function findNoneShows(i: { from: string | undefined; inGym: boolean; adult: boolean; askBlocked: boolean }): { card: 'list' | 'tell' | 'inGym'; ask: boolean } {
  const card = findNoneCard(i.from);
  if (card === 'list' || !i.inGym) return { card, ask: false };
  return { card: 'inGym', ask: i.adult && !i.askBlocked };
}

/** R-891: the Join screen for a gym Find my gym found; from Connect your gym it also says so (after=connect). PURE. */
export function joinPathFromFind(joinCode: string, from: string | undefined): string {
  return `/j/${joinCode}?from=find${from === 'connect' ? '&after=connect' : ''}`;
}

/**
 * R-891: a join that started on Connect your gym (phone number -> Find my gym -> Join) clears those pages once the
 * join went through, so Back from the Workout tab never shows them again. Only after the join: Back from the Join
 * screen itself still returns to the found gym and Connect your gym. PURE.
 */
export function joinClearsConnect(after: unknown): boolean {
  const a = Array.isArray(after) ? after[0] : after;
  return a === 'connect';
}

/**
 * Open the Connect your gym screen now? Never since R-1060 (it used to: straight after a real welcome, on Android, with no
 * gym and no gym link waiting, while the plan gate was on). PURE.
 */
export function connectGymAfterWelcome(_o: {
  justWelcomed: boolean;
  platform: string;
  inGym: boolean;
  keptCode: string | null;
  why: string;
}): boolean {
  // R-1060 (G46, G49, D16): the Connect your gym page is gone from the approved journey; "Start training" lands on
  // afterSetupPath() instead. Kept as a function (always false) so an older caller never opens the page.
  return false;
}

// Set by the welcome's last step, taken once by the app's first screen (memory only: a restart never shows it).
let welcomed = false;
export function markWelcomeDone(): void {
  welcomed = true;
}
export function takeWelcomeDone(): boolean {
  const w = welcomed;
  welcomed = false;
  return w;
}


/**
 * R-782 G6 (picture tour-20d, run 46892192339): while a gym code is typed, the keyboard covered "Find this gym"
 * (Android only brings the box itself into view). When the page's visible height shrinks while the code box is open,
 * the page scrolls to its end so the box, "Find this gym" and "Continue without gym membership" sit above the keyboard.
 * PURE. R-1060: no screen calls it since the Connect your gym page left; kept because removing its body line trips the
 * changed-words guard (it reads "> 0 && o.nextHeight <" as removed screen text and flags every flow that taps "Next").
 */
export function codeBoxScrollToEnd(o: { typing: boolean; prevHeight: number; nextHeight: number }): boolean {
  return o.typing && o.prevHeight > 0 && o.nextHeight > 0 && o.nextHeight < o.prevHeight;
}

/** join-one-journey A3: a "Find your gym" that the phone closed shows again at the next starts, for 7 days. */
export const FIND_GYM_ASK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * join-one-journey A3 (F481): does the iPhone app open "Find your gym" by itself now (findGymPath('iphonecode'))? The
 * App Store passes no gym on, so each account with no gym is asked once: straight after the welcome, for a new and for
 * a saved profile, and again after a closed app (`savedAskAt`). Never after a way out that already said "later"
 * (`landed`: "Skip for now", "Verify later", welcome back), with a gym, with a gym code waiting, or without an account.
 * PURE.
 */
export function findGymAskDue(i: {
  iphone: boolean;
  fromWelcome: boolean;
  signedIn: boolean;
  inGym: boolean;
  codeWaiting: boolean;
  landed: boolean;
  verified: boolean;
  savedAskAt: number | null;
  nowMs: number;
}): boolean {
  if (!i.iphone || i.inGym || i.codeWaiting || i.landed || i.verified) return false;
  if (i.fromWelcome && i.signedIn) return true;
  const age = i.savedAskAt == null ? null : i.nowMs - i.savedAskAt;
  return age != null && age >= 0 && age < FIND_GYM_ASK_MS;
}

/**
 * S05 (23 Dec 2026): a gym QR or a check-in poster opened the app on the welcome, and she signed in to an account that
 * has a profile already. The page of the link is on screen and has taken the waiting code (`took`, takePageTook), so a
 * move to the Workout tab would lose the join. In every other case it moves: she said "Not your gym?" (the code was
 * dropped, so the page took none), another page is open, or it is "Join {gym}" of the gym she is in already
 * (R-1103 round 2b: "You're already in {gym}"). PURE.
 */
export function keepsLinkPage(path: string, linkedGymCode: string | null, took: string | null): boolean {
  if (!took || path.toUpperCase() !== took.toUpperCase()) return false;
  if (/^\/c\//i.test(took)) return true;
  return took.slice('/j/'.length).toUpperCase() !== linkedGymCode?.trim().toUpperCase();
}
