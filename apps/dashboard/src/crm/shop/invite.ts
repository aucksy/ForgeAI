/**
 * Invite link + front-desk QR (14 Oct 2026). ONE link per gym — the same in every WhatsApp invite
 * and on the printed poster: https://app.mettleup.fit/j/<JOIN CODE> (MettleUp, R-105; links sent and
 * posters printed before carry https://forgeai.aakashpahuja.in/j/..., which works for good).
 *  - On a phone with the MettleUp app, Android opens the app on "Join <gym>" (one tap to join).
 *  - Without the app on Android: Google Play with the gym code in the install referrer, no page (R-1013,
 *    deploy/panel/appLink.js, once the Worker var JOIN_LINK_PLAY is on); the app opens the gym after install.
 *  - An iPhone without the app: TestFlight (F480; the App Store once it is set). The gym does not open by itself after
 *    that install: the member taps the link again.
 *  - A computer or an in-app browser (Instagram...): the web page of the link (deploy/panel/join.html) has the gym's name, how to
 *    get the app, and the code to type as the fallback.
 * No name or number rides in the link: it is forwarded, printed and photographed. The app fills
 * in the member's name from their own profile.
 *
 * The app reads the same links (apps/mobile src/shop/pendingInvite.ts — keep the two in step).
 */

import { phoneDigits, validateE164 } from '../logic/members';

export const INVITE_ORIGIN = 'https://app.mettleup.fit';

/** The gym's invite link. PURE. */
export function inviteLink(joinCode: string): string {
  return `${INVITE_ORIGIN}/j/${encodeURIComponent(joinCode.trim().toUpperCase())}`;
}

/** The first word of a name, for a friendly "Hi Rahul". PURE. */
export function firstName(fullName: string | null | undefined): string {
  return (fullName ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * The WhatsApp message: one short English line, the link on its own line so WhatsApp makes it tappable, and the code last as the
 * way in when the link will not open. PURE.
 */
export function inviteMessage(gymName: string, joinCode: string, memberName?: string | null): string {
  const hi = firstName(memberName);
  const gym = gymName.trim() || 'our gym';
  return [
    hi ? `Hi ${hi}!` : 'Hi!',
    `Join ${gym} in the MettleUp app. The app is free: track your workouts, see your membership and send feedback to the gym.`,
    '',
    `Tap to join:`,
    inviteLink(joinCode),
    '',
    `Gym code: ${joinCode.trim().toUpperCase()}`,
  ].join('\n');
}

/**
 * R-579: the smart app link with no gym (the Worker sends each phone to its own store: deploy/panel/appLink.js). With a gym,
 * the gym's invite link above is the smart link: it also opens an installed app straight on "Join <gym>".
 */
export const APP_LINK = `${INVITE_ORIGIN}/app`;

/**
 * R-579 "Share app link" on a member's page. R-917 (owner, 5 Dec 2026, design note section 4 F): with a gym code the
 * message carries the GYM's link (/j/<CODE>): Android opens an installed app on "Join <gym>", and a new install reads
 * the gym from Google Play, so the app joins that gym first and then asks for ONE WhatsApp message to check this number
 * against the gym's list. The old "Continue with your phone number" step is gone (that button moved under "Used
 * MettleUp before?"). The gym code stays as the last line, only for when the app asks for it. A member already on the
 * app gets words for a new phone or a reinstall. A gym that is not online yet (no code) shares the plain smart app
 * link /app (deploy/panel/appLink.js). PURE.
 *
 * INVITE_GYM_FIRST (coordinator, 5 Dec 2026): the new message goes live only with the app release that has the gym-first
 * join (R-917); until then (false) the panel keeps the old message. Flip to true in the release commit.
 */
export const INVITE_GYM_FIRST = false;

export function appLinkMessage(
  gymName: string,
  joinCode: string | null | undefined,
  memberName?: string | null,
  onApp = false,
  gymFirst: boolean = INVITE_GYM_FIRST,
): string {
  if (!gymFirst) return phoneStepAppLinkMessage(gymName, joinCode, memberName, onApp);
  const code = (joinCode ?? '').trim().toUpperCase();
  const hi = firstName(memberName);
  const gym = gymName.trim();
  if (!code) {
    return [
      hi ? `Hi ${hi}!` : 'Hi!',
      onApp
        ? `Here is the MettleUp app link${gym ? ` from ${gym}` : ''}, in case you need to install the app again or use a new phone.`
        : `Get the free MettleUp app${gym ? ` from ${gym}` : ''} to track your workouts.`,
      '',
      'Tap to get the app:',
      APP_LINK,
    ].join('\n');
  }
  return [
    hi ? `Hi ${hi}!` : 'Hi!',
    onApp
      ? `Here is the MettleUp app link${gym ? ` from ${gym}` : ''}, in case you need to install the app again or use a new phone.`
      : `Join ${gym || 'your gym'} in the MettleUp app. The app is free: track your workouts, see your membership and send feedback to the gym.`,
    '',
    onApp ? 'Tap to get the app:' : 'Tap to join:',
    inviteLink(code),
    '',
    'The app asks you to verify this number with one WhatsApp message.',
    '',
    `Gym code, only if the app asks for it: ${code}`,
  ].join('\n');
}

/**
 * The message before R-917 (owner, 25 Nov 2026): the smart app link /app, then "Continue with your phone number" in the
 * app; the gym code as the last line. Shown while INVITE_GYM_FIRST is false. PURE.
 */
export function phoneStepAppLinkMessage(gymName: string, joinCode: string | null | undefined, memberName?: string | null, onApp = false): string {
  const code = (joinCode ?? '').trim().toUpperCase();
  const hi = firstName(memberName);
  const gym = gymName.trim();
  const lines = [
    hi ? `Hi ${hi}!` : 'Hi!',
    onApp
      ? `Here is the MettleUp app link${gym ? ` from ${gym}` : ''}, in case you need to install the app again or use a new phone.`
      : `Get the free MettleUp app${gym ? ` from ${gym}` : ''} to track your workouts.`,
    '',
    'Tap to get the app:',
    APP_LINK,
  ];
  if (code) {
    lines.push(
      '',
      `Then open the app, tap "Continue with your phone number" and use this same number. The app connects you to ${gym || 'the gym'} by itself.`,
      '',
      `Gym code, only if the app asks for it: ${code}`,
    );
  }
  return lines.join('\n');
}

/**
 * R-513 Join online: the gym's "Become a member" page (public/join-online.html). Not /j/: the MettleUp app claims
 * /j/ and /c/ on a phone, and this page is for people with no app. R-539: `origin` is join.mettleup.fit once the
 * panel's Worker says so (linkOrigin.ts useJoinOrigin), outside the admin app; app.mettleup.fit otherwise. PURE.
 */
export function joinOnlineLink(joinCode: string, origin: string = INVITE_ORIGIN): string {
  return `${origin}/m/${encodeURIComponent(joinCode.trim().toUpperCase())}`;
}

/** R-513: the WhatsApp message with the "Become a member" link, for people who are not members yet. PURE. */
export function joinOnlineMessage(gymName: string, joinCode: string, origin: string = INVITE_ORIGIN, joinPay = false): string {
  const gym = gymName.trim() || 'our gym';
  return [
    'Hi!',
    // Fresh-eyes review (15 Nov 2026): "You pay at the gym desk" only while paying online on joining is off (JOIN_PAY).
    `Become a member of ${gym} online. Pick a plan and send your details.${joinPay ? '' : ' You pay at the gym desk.'}`,
    '',
    'Open this link to join:',
    joinOnlineLink(joinCode, origin),
  ].join('\n');
}

/**
 * F484: the private link to one receipt. What stands after "#" never leaves the browser that opens it, so the secret is in
 * no request log and no link preview sees it. No name, number or amount is in the address. PURE.
 */
export function receiptLinkUrl(ticket: string): string {
  return `${INVITE_ORIGIN}/r#${ticket}`;
}

/**
 * A wa.me link that opens WhatsApp with the message typed in: to one member's number, or with no
 * number (WhatsApp then asks who to send it to — a person, a group or the gym's broadcast list).
 * A number that is not a full international one (+ and country code) is left out rather than sent
 * to the wrong country (wa.me reads "9876543210" as Iran, +98). PURE.
 */
export function whatsAppHref(text: string, phone?: string | null): string {
  const e164 = phone ? validateE164(phone) : null;
  return `https://wa.me/${e164 ? phoneDigits(e164) : ''}?text=${encodeURIComponent(text)}`;
}
