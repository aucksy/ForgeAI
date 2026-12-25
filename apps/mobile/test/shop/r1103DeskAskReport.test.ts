import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { askDeskFrom, askDeskShape } from '../../src/shop/frontDesk';

/**
 * R-1103 #5 (owner, 19 Dec 2026, with 0167 live): "I tapped ... and I went to the try again screen on the phone".
 * Proof read on the live database (Crispy Curves, read-only): the request WAS made (enquiry ask-1e3f…, gym alert
 * desk_ask 08:53 IST). The screen was the "Request sent" view, whose main button said "Try again"; nothing recorded
 * why a desk request fails. Lesson a-try-again-message-must-log-the-error: every failure path reports its kind.
 */
const src = (rel: string): string => readFileSync(path.resolve(__dirname, '../../src', rel), 'utf8');

describe('R-1103 #5: a failed desk request is recorded, never silent', () => {
  it('the call failure and an unreadable answer each send a caught report (old code: console.warn only)', () => {
    const api = src('shop/gymApi.ts');
    const fn = api.slice(api.indexOf('export async function apiAskDesk'), api.indexOf('export async function apiDeskRead'));
    expect(fn).toContain("reportDeskFailure('gym-tab/desk-ask-call', new Error(`member_ask_desk ${r.error.kind}`));");
    expect(fn).toContain("if (!a.ok && a.problem === 'OTHER') reportDeskFailure('gym-tab/desk-ask-answer'");
    expect(fn).not.toContain("console.warn('[gym] the desk request failed'");
    expect(api).toContain("import('@/lib/reportCaught').then((m) => m.reportCaught(where, error))");
  });

  it('R-1135: a photo that could not be sent or removed is recorded too: the failed call, and an answer that cannot be read', () => {
    const api = src('shop/gymApi.ts');
    const fn = api.slice(api.indexOf('async function deskPhotoCall'), api.indexOf('export function apiSendDeskPhoto'));
    expect(fn).toContain("else reportDeskFailure('gym-tab/desk-photo-call', new Error(`${fn} ${r.error.kind}`));");
    expect(fn).toContain("if (!a.ok && a.problem === 'OTHER') reportDeskFailure('gym-tab/desk-photo-answer', new Error(`${fn} answer ${askDeskShape(r.data)}`));");
  });

  it('the report names only the answer\'s keys and error code, never her name, number or ids', () => {
    expect(askDeskShape({ ok: true, sent: false, name: 'Sita Rao', phone: '+919876543210' })).toBe('keys=name,ok,phone,sent');
    expect(askDeskShape([{ error: 'NO_GYM', gymName: 'Crispy Curves' }])).toBe('keys=error,gymName error=NO_GYM');
    expect(askDeskShape(null)).toBe('null');
    expect(askDeskShape('oops')).toBe('string');
    expect(askDeskShape({ error: 'x; drop' })).toBe('keys=error error=');
  });

  it('his live answer (sent) reads as sent, so the app shows "Request sent", not a failure', () => {
    expect(askDeskFrom({ ok: true, linked: false, sent: true, gymName: 'Crispy Curves' })).toEqual({ ok: true, linked: false });
    // Negative: the gym link gone is a real failure (reported).
    expect(askDeskFrom({ error: 'NO_GYM' })).toEqual({ ok: false, problem: 'OTHER' });
  });

  it('both waiting views say Refresh; the offline card keeps Try again', () => {
    const verify = src('shop/VerifyMembership.tsx');
    const asked = verify.slice(verify.indexOf("if (show.view === 'asked')"), verify.indexOf("if (show.view === 'declined')"));
    expect(asked).toContain('COME_BACK_WORDS.refresh');
    expect(asked).not.toContain('COME_BACK_WORDS.tryAgain');
    expect(src('shop/MembershipCard.tsx')).not.toContain('COME_BACK_WORDS.tryAgain');
    expect(verify).toContain('label={reading || asking ? COME_BACK_WORDS.tryingAgain : COME_BACK_WORDS.tryAgain}');
  });
});
