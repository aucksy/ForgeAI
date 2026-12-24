/**
 * R-1188 (known devices): every line of the page "Your new PIN is waiting", of the question on the panel, and of
 * sign-in while a new PIN waits. English here, Hinglish in lang/hinglish.ts. `{when}`, `{end}`, `{name}`, `{device}`
 * and `{time}` are filled in. PURE (no React, no network), so signin.ts can read it too.
 */
export const NEW_PIN_WORDS = {
  // The page of the person who asked. The page puts 1, 2, 3 in front of the ways (waitSteps).
  waitTitle: 'Your new PIN is waiting',
  wait: 'This phone or computer is new for your login. To keep your gym safe, your new PIN starts on {when}.',
  oldPin: 'Your old PIN still works until then.',
  noPin: 'You have no PIN until then. The fastest way in is a sign-in code from an owner of your gym.',
  soonerTitle: 'Do you need it now?',
  openElsewhere: 'Open MettleUp on a phone or computer where you are signed in. Tap “Yes, let it in”.',
  anotherOwner: 'Another owner of your gym can tap it too, or make you a sign-in code.',
  yourOwner: 'Your gym owner can tap it too, or make you a sign-in code.',
  // With no old PIN this way comes first, before the Yes button is named.
  anotherOwnerFirst: 'Another owner of your gym can make you a sign-in code.',
  yourOwnerFirst: 'Your gym owner can make you a sign-in code.',
  // R-1194: the button of CallMe.tsx stands under the list.
  callUs: 'Not signed in anywhere? Ask us to call you. We confirm that it is you, then give you a sign-in code.',
  closePage: 'You can close this page. Sign in with your new PIN between {when} and {end}.',
  // An owner's lines about a stop end with the call: its button stands under them.
  stoppedTitle: 'Your new PIN was stopped',
  stopped:
    'It was stopped on a phone or computer that is signed in. Your old PIN still works. If you asked for the new PIN, get a sign-in code from an owner, or ask us to call you.',
  stoppedNoPin: 'It was stopped on a phone or computer that is signed in. If you asked for the new PIN, get a sign-in code from an owner, or ask us to call you.',
  stoppedStaff: 'It was stopped on a phone or computer that is signed in. Your old PIN still works. If you asked for the new PIN, ask your gym owner for a sign-in code.',
  stoppedStaffNoPin: 'It was stopped on a phone or computer that is signed in. If you asked for the new PIN, ask your gym owner for a sign-in code.',
  overTitle: 'This request has ended',
  over: 'If you still need a new PIN, go back and tap “Forgot your PIN?” again.',
  offline: 'We cannot reach MettleUp. This page tries again by itself.',
  readyTitle: 'Your new PIN is ready',
  ready: 'Tap “Sign in” to open your gym. Do it before {end}: after that, this new PIN stops working.',

  // The question on the panel.
  askMe: 'Someone asks for a new PIN for your login. Was it you?',
  askOther: 'Someone asks for a new PIN for {name}. Is it {name}?',
  askMeNumber: 'Someone asks for a new PIN and a new mobile number for your login. Was it you?',
  askOtherNumber: 'Someone asks for a new PIN and a new mobile number for {name}. Is it {name}?',
  askMeReady: 'The new PIN for your login works now. Did you ask for it?',
  askOtherReady: 'The new PIN for {name} works now. Did {name} ask for it?',
  askedOn: 'Asked on: {device}, {time}.',
  startsAlone: 'If nobody answers, the new PIN starts on {when}.',
  askedOnReady: 'Nobody has used the new PIN yet. It can be used until {end}.',
  careMe: 'Did someone tell you to send a WhatsApp message or to tap Yes? Tap “No, stop it”.',
  careOther: 'Call {name} first. If {name} did not ask for it, tap “No, stop it”.',
  newNumber: 'This also moves the login to a new mobile number that ends in {end}.',
  yes: 'Yes, let it in',
  no: 'No, stop it',
  sureTitle: 'Let this phone or computer in?',
  sureForMe: 'This is a new PIN for your login.',
  sureForOther: 'This is a new PIN for {name}.',
  sureOwner: 'The new PIN will open your gym, with members, payments and settings.',
  sureStaff: 'The new PIN will open your gym’s front desk, with members and payments.',
  sureMe: 'Tap Yes only if you asked for it yourself.',
  sureOther: 'Tap Yes only if {name} told you on a call that they asked for it.',
  saidYes: 'The new PIN for {name} works now.',
  saidYesMe: 'Your new PIN works now.',
  saidNo: 'Stopped. The new PIN will not work.',
  saidNoNumber: 'Stopped. The new PIN will not work, and the new number is cancelled.',
  saidNoNext: 'If that was a mistake, ask again with “Forgot your PIN?”.',
  already: 'This was already answered.',
  changed: 'This login has changed, so the new PIN will not work. If a new PIN is still needed, tap “Forgot your PIN?” and ask again.',
  notSent: 'Your answer was not sent. Connect to the internet and tap again.',

  // Sign-in while a new PIN waits, or after it ended. A new line starts the second part (WaitNotice in SignInForms.tsx).
  signInWaits:
    'Your new PIN starts on {when}. Your old PIN works until then.\nDo you need it now? Tap “Yes, let it in” where you are signed in, ask another owner for a sign-in code, or tap “Forgot your PIN?” and ask us to call you.',
  signInWaitsStaff:
    'Your new PIN starts on {when}. Your old PIN works until then.\nDo you need it now? Tap “Yes, let it in” where you are signed in, or ask your gym owner for a sign-in code.',
  signInWaitsNoPin: 'Your new PIN starts on {when}.\nDo you need it now? Ask another owner for a sign-in code, or tap “Forgot your PIN?” and ask us to call you.',
  signInWaitsStaffNoPin: 'Your new PIN starts on {when}.\nDo you need it now? Ask your gym owner for a sign-in code.',
  signInOver: 'This new PIN has ended, because it was not used in time. Tap “Forgot your PIN?” to set a new one, or to ask us to call you.',
  signInOverStaff: 'This new PIN has ended, because it was not used in time. Tap “Forgot your PIN?” to set a new one, or ask your gym owner for a sign-in code.',
  tooManyTries: 'Too many tries for this number. Wait until {when}, or ask an owner of your gym for a sign-in code.',
} as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "24 Dec, 6:10 pm" in India time, whatever this device's own time zone is. PURE. */
export function waitWhen(ms: number): string {
  const ist = new Date(ms + 330 * 60_000);
  const h = ist.getUTCHours();
  return `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]}, ${h % 12 || 12}:${String(ist.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** The ways to get in sooner, in the order they are read. With no old PIN a sign-in code comes first. PURE. */
export function waitSteps(role: 'owner' | 'staff', hasOldPin: boolean): string[] {
  const W = NEW_PIN_WORDS;
  const code = hasOldPin ? (role === 'owner' ? W.anotherOwner : W.yourOwner) : role === 'owner' ? W.anotherOwnerFirst : W.yourOwnerFirst;
  return [...(hasOldPin ? [W.openElsewhere, code] : [code, W.openElsewhere]), ...(role === 'owner' ? [W.callUs] : [])];
}
