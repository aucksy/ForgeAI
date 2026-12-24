// F551 (R-1223, 23 Dec 2026): an email to the owner from our own server, for alarms only. Cloudflare Email Service through
// the binding ALARM_MAIL (wrangler.jsonc "send_email"), which may send to this ONE address: HQ can never write to a
// member or a gym from here. Free. Needs, once, in the Cloudflare dashboard: the address below is a verified destination
// address, and mettleup.fit may send email. Until then a send fails: one log line, answer false, and the alarm tries again.

export const ALARM_TO = 'simpleapps108@gmail.com';
const FROM = { email: 'alarm@mettleup.fit', name: 'MettleUp alarm' };

/** "23 Dec 2026, 10:54 am (India time)". PURE. */
export function mailTime(ms) {
  const at = new Date(ms).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
  return `${at} (India time)`;
}

/** "24 Dec, 12:38 pm", for the short words of an alert (R-1245). PURE. */
export function alertTime(ms) {
  return new Date(ms).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
}

/** "1 minute", "89 minutes", "3 hours". PURE. */
export function howLong(ms) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return minutes === 1 ? '1 minute' : minutes < 90 ? `${minutes} minutes` : `${Math.round(minutes / 60)} hours`;
}

/** Sends one plain-text email to the owner. True when Cloudflare took it. Never throws. */
export async function sendAlarmMail(env, { subject, text }) {
  if (!env || !env.ALARM_MAIL) {
    console.error('[alarm-mail] not sent: the binding ALARM_MAIL is missing');
    return false;
  }
  try {
    await env.ALARM_MAIL.send({ from: FROM, to: ALARM_TO, subject, text });
    return true;
  } catch (e) {
    console.error('[alarm-mail] not sent, code', (e && e.code) || (e instanceof Error ? e.name : 'error'));
    return false;
  }
}
