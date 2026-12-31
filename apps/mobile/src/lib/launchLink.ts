/**
 * Which link a freshly made app screen opens. PURE (the caller in `app/+native-intent.tsx` reads
 * expo-linking's record; on iPhone it also clears it).
 *
 * 12 Nov 2026 (0.77.0 gate, UAT UK5, default-profile run 43106098012): the app-icon shortcut
 * "Log body weight" showed "Start Push Day A?" (the question of the Start link opened a minute
 * earlier) instead of Measures. A launcher shortcut starts the app with NEW_TASK | CLEAR_TASK, so
 * Android makes a NEW app screen and closes the old one. The JS is already running, so the new
 * screen's first render asks React Native for "the link the app was opened with" at once. React
 * Native (IntentModule.getInitialURL) answers from the screen it calls current, and that pointer
 * only moves to the new screen when the new screen resumes (or is cleared when the old one is
 * destroyed). When the question comes first, the answer is the OLD screen's link: the member gets
 * the previous link's page. When the old screen is already gone but the new one has not resumed,
 * React Native waits, and expo-router gives up after 150 ms and opens the app's first page instead
 * (the likely cause of the 31 Oct UK2 "Resume workout shortcut left me on the Workout tab").
 *
 * expo-linking keeps its own record of this launch's link, and a link in it wins over React Native's answer.
 *
 * R-1342 (TF-213): on Android expo-linking writes that record too late: Expo starts the new page first and tells
 * expo-linking after it, so the page could find the record empty and get the old link. MainActivity now writes the
 * record itself before the page starts, a link or none. The record belongs to the newest screen: nothing clears it, the
 * next new screen writes over it, and an empty one says "this start has no link", so the first page opens.
 *
 * On iPhone the app delegate writes the record, and no new screen is made. The caller clears it after every link it
 * handles, so a later launch WITHOUT a link (which never writes the record) cannot pick an old one up; with no record,
 * React Native's answer stands.
 */

/** A link we can open: "scheme:" then something (forgeai://, mettleup://, https://, content://). */
const LINK = /^[a-z][a-z0-9+.-]*:\S+$/i;

/** The app's first page; the router takes a path that begins with "/" as it is. */
export const FIRST_PAGE = '/';

export function launchLinkPath(o: {
  /** What expo-router got from React Native (after its redirects): may be the old screen's link. */
  path: string;
  /** expo-linking's record of the link this launch was opened with; null when none. */
  launchRecord: string | null | undefined;
  /** Android: each new screen has written its own record, so an empty one means "no link". */
  ownRecord: boolean;
}): string {
  const rec = typeof o.launchRecord === 'string' ? o.launchRecord.trim() : '';
  // Android: the record is this screen's own, so it goes on as it is (a link with a raw space too); empty = no link.
  if (o.ownRecord) return rec || FIRST_PAGE;
  return LINK.test(rec) ? rec : o.path;
}

/** A link for the log, without its query (a Start link's one-shot key never reaches the log). */
export function linkForLog(url: string | null | undefined): string {
  if (!url) return '(none)';
  const q = url.search(/[?#]/);
  return q < 0 ? url : url.slice(0, q);
}
