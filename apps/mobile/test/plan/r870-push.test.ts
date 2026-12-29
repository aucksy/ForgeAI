/**
 * R-870 (openspec/changes/plus-buying-safe, design D7): a purchase notice counts only with Google's own signed token, for
 * our address and from our sender. No network: the keys are made here.
 */
import { createSign, generateKeyPairSync, type KeyObject } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { verifyPush } from '../../../../supabase/functions/plus-check/push';

const NOW = Date.parse('2026-12-30T06:00:00Z');
const AUD = 'https://example.test/plus-check?google=1';
const MAIL = 'notices@example.test';
const google = generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });
const keys = [{ ...google.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' }];

const b64 = (x: unknown): string => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const good = { iss: 'https://accounts.google.com', aud: AUD, email: MAIL, email_verified: true, iat: NOW / 1000 - 10, exp: NOW / 1000 + 3600 };
function token(claims: Record<string, unknown> = {}, head: Record<string, unknown> = {}, key: KeyObject = google.privateKey): string {
  const body = `${b64({ alg: 'RS256', kid: 'k1', typ: 'JWT', ...head })}.${b64({ ...good, ...claims })}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(key).toString('base64url')}`;
}
const ask = (header: string | null) => verifyPush(header, { nowMs: NOW, audience: AUD, email: MAIL, keys });

describe('R-870: only Google can send a notice', () => {
  it("Google's token for our address and our sender is good", async () => {
    expect(await ask(`Bearer ${token()}`)).toEqual({ ok: true });
    expect(await ask(`bearer ${token({ iss: 'accounts.google.com' })}`)).toEqual({ ok: true });
    expect(await ask(`Bearer ${token({ exp: NOW / 1000 - 59 })}`)).toEqual({ ok: true }); // 60 seconds of play
  });

  it('NEGATIVE: each wrong token is refused with its reason', async () => {
    const no = async (header: string | null, reason: string) => expect(await ask(header), reason).toEqual({ ok: false, reason });
    await no(null, 'token');
    await no('', 'token');
    await no(token(), 'token'); // no "Bearer"
    await no('Bearer a.b', 'token');
    await no('Bearer a.b.c', 'token');
    await no(`Bearer ${token({ pad: 'x'.repeat(4096) })}`, 'token');
    await no(`Bearer ${token({}, { alg: 'none' })}`, 'token');
    await no(`Bearer ${token({}, { alg: 'HS256' })}`, 'token');
    await no(`Bearer ${token({}, { kid: 'k2' })}`, 'key');
    await no(`Bearer ${token({}, {}, stranger.privateKey)}`, 'signature');
    const [h, , s] = token().split('.');
    await no(`Bearer ${h}.${b64({ ...good, email: 'other@example.test' })}.${s}`, 'signature'); // changed after signing
    await no(`Bearer ${token({ iss: 'https://example.test' })}`, 'issuer');
    await no(`Bearer ${token({ aud: 'https://example.test/other' })}`, 'audience');
    await no(`Bearer ${token({ aud: [AUD] })}`, 'audience');
    await no(`Bearer ${token({ email: 'other@example.test' })}`, 'sender');
    await no(`Bearer ${token({ email_verified: false })}`, 'sender');
    await no(`Bearer ${token({ email_verified: 'true' })}`, 'sender');
    await no(`Bearer ${token({ exp: NOW / 1000 - 61 })}`, 'time');
    await no(`Bearer ${token({ exp: undefined })}`, 'time');
    await no(`Bearer ${token({ iat: NOW / 1000 + 301 })}`, 'time');
  });

  it('NEGATIVE: with no address or no sender set, nothing is good', async () => {
    const h = `Bearer ${token({ aud: '', email: '' })}`;
    expect(await verifyPush(h, { nowMs: NOW, audience: '', email: '', keys })).toEqual({ ok: false, reason: 'audience' });
    expect(await verifyPush(`Bearer ${token({ email: '' })}`, { nowMs: NOW, audience: AUD, email: '', keys })).toEqual({ ok: false, reason: 'sender' });
  });
});
