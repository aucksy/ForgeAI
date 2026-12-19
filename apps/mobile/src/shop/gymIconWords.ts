/**
 * R-77 (owner, 22 Oct 2026): after joining, "automatically shows a pop-up to add the icon on the
 * screen ... we want the default app icon to be gone". Android never lets an app delete its own
 * icon or draw it from a downloaded logo (only icons built into the app can be swapped, and a hidden
 * icon can leave the app impossible to open). So: the pop-up adds the gym's logo with Android's own
 * question (gymShortcut.ts) and closes once it is on the home screen. R-1103 #12 (owner, 19 Dec 2026): no second page
 * about taking the MettleUp icon off ("They can do it themselves"). PURE, tested.
 * Member words: never "volume", "PR" or "session".
 */

export const GYM_ICON_WORDS = {
  addTitle: (gym: string) => `Put ${gym} on your home screen`,
  addBody: (gym: string) => `${gym}'s logo opens MettleUp in your gym's look.`,
  add: 'Add to home screen',
  notNow: 'Not now',
  confirmBody: "Tap Add on your phone's question. Then come back here.",
  checkAgain: 'I added it',
  notAddedTitle: 'Not added',
  notAddedBody: "Your gym's icon was not added. You can add it any time in Settings → Your gym.",
  close: 'Close',
  // R-780: the phone blocked Android's question (Realme, Oppo, Vivo, Xiaomi keep it off until the member allows it).
  blockedTitle: 'Your phone stopped it',
  blockedBody: (retry: string) =>
    'Your phone did not show the question, so the icon was not added. Some phones, like Realme, Oppo, Vivo and ' +
    'Xiaomi, need your OK first. Tap "Open phone settings". Find "Home screen shortcuts" (it can be under ' +
    '"Permissions" or "Other permissions") and turn it on. Then come back and tap "' +
    retry +
    '".',
  openSettings: 'Open phone settings',
  /** The Settings → Your gym row that adds the icon (also its "try again"). */
  settingsRow: 'Gym logo on my home screen',
  tryAgain: 'Try again',
} as const;

/** When the gym lets this phone go (the Gym tab disappears): the title of the notice. PURE. */
export const UNLINKED_TITLE = (gym: string): string => `No longer in ${gym}`;

