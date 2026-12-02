/**
 * R-782: the gate QR sends a phone without the app to Google Play with the gym code in the install referrer
 * (join.html: &referrer=gym%3DCODE). After install, the app reads it once and keeps the code like a gym invite
 * link, so the gym's join screen opens after the welcome with no second scan. The join screen still asks first.
 */
const CODE = /^[A-Za-z0-9]{6}$/;

/** The gym code in a Play install referrer ("gym=RAMS01", maybe among other fields or still encoded once), else null. PURE. */
export function gymCodeFromReferrer(referrer: string | null | undefined): string | null {
  if (!referrer) return null;
  let text = referrer.trim();
  if (!text.includes('=')) {
    try {
      text = decodeURIComponent(text);
    } catch {
      return null;
    }
  }
  for (const part of text.split('&')) {
    const eq = part.indexOf('=');
    if (eq < 0 || part.slice(0, eq) !== 'gym') continue;
    let value = part.slice(eq + 1);
    try {
      value = decodeURIComponent(value);
    } catch {
      return null;
    }
    return CODE.test(value) ? value.toUpperCase() : null;
  }
  return null;
}
