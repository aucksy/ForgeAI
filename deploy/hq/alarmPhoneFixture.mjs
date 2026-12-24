// Tests only: one saved device that gets HQ's alarms (R-1238), for the tests of the three alarms and of the sign-out.
import { b64u } from './webpush.js';

const ec = (name, uses) => crypto.subtle.generateKey({ name, namedCurve: 'P-256' }, true, uses);
export const PHONE_KEY = 'alarm/phone/test';

/** The part of a KV store that lists keys. `names()` gives every key that the store holds. */
export const listOf = (names) => async ({ prefix }) => ({ keys: names().filter((k) => k.startsWith(prefix)).map((name) => ({ name })) });

/** What a browser sends for itself, with real keys. */
export async function browserPhone(n = 'phone') {
  const { publicKey } = await ec('ECDH', ['deriveBits']);
  return { endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, p256dh: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', publicKey))), auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
}

/** Puts one device into the test's HQ `w` ({ env, data: Map, fetchImpl }). -> the list of rings: it grows with each one. */
export async function withPhone(w, signedAt = 1) {
  const rings = [];
  w.env.VAPID_PRIVATE_JWK = JSON.stringify(await crypto.subtle.exportKey('jwk', (await ec('ECDSA', ['sign', 'verify'])).privateKey));
  w.env.BACKUP.list = listOf(() => [...w.data.keys()]);
  w.data.set(PHONE_KEY, JSON.stringify({ ...(await browserPhone()), signedAt, seen: 1 }));
  const before = w.fetchImpl;
  w.fetchImpl = async (url, init) => {
    if (!String(url).startsWith('https://fcm.googleapis.com/fcm/send/')) return before(url, init);
    rings.push(init.headers.Urgency);
    return new Response(null, { status: 201 });
  };
  return rings;
}
