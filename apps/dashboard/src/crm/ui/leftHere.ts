/**
 * R-1363 (design D2, D5): words for what a device still holds for a gym that nobody has open on it. Counts only: the
 * sign-in page is open for everybody, so no name and no sum. Every word went through the member-words pass. PURE.
 */
import type { LeftHere } from '../data/outbox';

/** The sign-in page: one line for everything on this device, or null. `text` goes through t() with `n`. */
export function leftHereLine(rows: readonly LeftHere[]): { text: string; n: number } | null {
  const payments = rows.reduce((sum, r) => sum + r.payments, 0);
  const things = rows.reduce((sum, r) => sum + r.things, 0);
  if (payments === 1) {
    return {
      n: 1,
      text: '1 payment taken on this device is not in the gym’s records yet. Ask the owner of that gym to sign in here once, with internet. Then it is sent, or the top of the page says why not. After that, the owner signs out again on this device.',
    };
  }
  if (payments > 1) {
    return {
      n: payments,
      text: '{n} payments taken on this device are not in the gym’s records yet. Ask the owner of that gym to sign in here once, with internet. Then they are sent, or the top of the page says why not. After that, the owner signs out again on this device.',
    };
  }
  if (things === 0) return null;
  return {
    n: things,
    text:
      things === 1
        ? '1 thing saved on this device is not in the gym’s records yet. Ask the owner of that gym to sign in here once, with internet. After that, the owner signs out again on this device.'
        : '{n} things saved on this device are not in the gym’s records yet. Ask the owner of that gym to sign in here once, with internet. After that, the owner signs out again on this device.',
  };
}

/** After the owner signed in to another branch: what waits here for `branch`. */
export function otherBranchWords(row: LeftHere, branch: string): string {
  if (row.payments === 1) {
    return `1 payment taken on this device for ${branch} is not in its records yet. Open ${branch} here with internet. Then it is sent, or the top of the page says why not.`;
  }
  if (row.payments > 1) {
    return `${row.payments} payments taken on this device for ${branch} are not in its records yet. Open ${branch} here with internet. Then they are sent, or the top of the page says why not.`;
  }
  return `${row.things} saved on this device for ${branch} waiting to send. Open ${branch} here with internet.`;
}

/** D1: before a person is removed or signed out everywhere (only for a person who was ever signed in). */
export function moneyOnTheirPhoneWords(name: string): string {
  return `Did ${name} take payments or add members without internet? Then first ask ${name} to open this panel with internet. When the top of the page says “All sent”, or says nothing, you can go on. What is not sent stays on that device, and your records do not show it.`;
}
