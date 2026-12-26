/**
 * R-658 (F292): on the admin panel's WhatsApp check, coming back from WhatsApp shows only "Checking your number…" (old words on purpose)
 * for 20 seconds: no "Send the message in WhatsApp" title, no message box, no big green button. After 20 seconds
 * with no message: "We have not got your message yet", what to check, and "Open WhatsApp again".
 * Design: docs/designs/R-658.md. R-448's 20-second rule (waitPhase) stays; this adds what each phase draws.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { WAIT_WORDS, waitLook, waitPhase } from '../../src/crm/auth/WhatsAppVerify';

describe('what each phase of the WhatsApp check draws', () => {
  it('before leaving: the send title, the message box, the waiting line and the green button', () => {
    expect(waitLook(waitPhase(null, 0))).toEqual({ title: 'send', messageBox: true, statusLine: 'waiting', slowNote: false, openButton: true, startAgain: true });
  });

  it('back for under 20 seconds: only the checking line and the way out (no send title, no box, no button)', () => {
    expect(waitLook(waitPhase(1_000, 5_000))).toEqual({ title: null, messageBox: false, statusLine: 'checking', slowNote: false, openButton: false, startAgain: true });
  });

  it('back for 20 seconds with no message: the "not got it yet" title, what to check, and the button again', () => {
    expect(waitLook(waitPhase(1_000, 21_000))).toEqual({ title: 'slow', messageBox: true, statusLine: 'still', slowNote: true, openButton: true, startAgain: true });
    // Feel review (G5): the slow look never says "Waiting…" next to "We have not got your message yet".
    expect(waitLook('slow', false).statusLine).toBe('still');
    expect(WAIT_WORDS.stillChecking).toBe('Still waiting for your WhatsApp message…');
  });

  it('on a computer (QR code) nothing is hidden: the person still needs the code; only the lines change', () => {
    for (const phase of ['waiting', 'checking', 'slow'] as const) {
      const look = waitLook(phase, false);
      expect(look.messageBox && look.openButton && look.startAgain, phase).toBe(true);
    }
    expect(waitLook('checking', false).statusLine).toBe('checking');
    expect(waitLook('slow', false).slowNote).toBe(true);
  });

  it('the phone layout draws the title, box and green button only when the phase allows it', () => {
    const src = readFileSync(resolve(__dirname, '../../src/crm/auth/WhatsAppVerify.tsx'), 'utf8');
    expect(src).toContain('const look = waitLook(phase, phone);');
    expect(src).toContain('{look.title && (');
    expect(src).toContain('{look.messageBox && (');
    expect(src).toContain('{!ended && look.openButton && (');
    expect(src).not.toContain("t('Checking your message");
  });
});

describe('the words (member-words) and their Hinglish copies', () => {
  it('checking: the same words as the phone app', () => {
    expect(WAIT_WORDS.checkingTitle).toBe('Verifying your number…');
    expect(WAIT_WORDS.checkingBody).toBe('This takes a few seconds.');
  });

  it('slow: the title is said once, the note does not repeat it', () => {
    expect(WAIT_WORDS.slowTitle).toBe('We have not got your message yet');
    expect(WAIT_WORDS.slowNotePhone).not.toContain(WAIT_WORDS.slowTitle);
    expect(WAIT_WORDS.slowNoteDesk).not.toContain(WAIT_WORDS.slowTitle);
    expect(WAIT_WORDS.slowNotePhone).toContain('Open WhatsApp again');
  });

  it('every new line has a Hinglish copy', () => {
    for (const line of Object.values(WAIT_WORDS)) expect(HINGLISH[line], line).toBeTruthy();
  });
});

describe('the online join page (join-online.html) has the same phases', () => {
  const page = readFileSync(resolve(__dirname, '../../public/join-online.html'), 'utf8');

  it('the new lines exist in English and in Hindi', () => {
    for (const key of ['waChecking', 'waSlowTitle', 'waSlowBody', 'waSlowBodyComputer', 'waStillChecking']) expect(page.split(`${key}: '`).length - 1, key).toBe(2);
    expect(page).toContain("waChecking: 'Verifying your number… This takes a few seconds.'");
    expect(page).toContain("waSlowTitle: 'We have not got your message yet'");
  });

  it('back from WhatsApp: the button and the how-to line hide for 20 seconds; the QR code never hides', () => {
    expect(page).toContain('var WA_CHECK_MS = 20000');
    // A computer hides nothing (feel review, G5): the member scans and sends from their own phone.
    expect(page).toContain("var hideNow = ph === 'checking' && !onComputer();");
    expect(page).toContain("show('wa-open', !hideNow);");
    expect(page).toContain("show('wa-how', !hideNow);");
    // R-1328: with no internet a phone shows the words and no button that asks to send again.
    expect(page).toContain('if (noNet && !onComputer()) hideNow = true;');
    // "Verify with WhatsApp" would start a new code: hidden while checking.
    expect(page).toContain("show('verify', !hideNow);");
    expect(page).toContain("'(min-width:720px) and (hover:hover) and (pointer:fine)'");
    expect(page).toContain("if (S.waState !== 'waiting' || !waBackAt) return 'send';");
    const phaseCode = page.slice(page.indexOf('var ph = waPhase();'), page.indexOf('drawWaQr($(\'wa-open\').href);'));
    expect(phaseCode).not.toContain('wa-qr');
  });

  it('slow: "still checking", never "waiting" next to "not got yet"; a computer gets the scan-again note; a wrong number hides the waiting line', () => {
    expect(page).toContain("ph === 'slow' ? 'waStillChecking' : 'waWaiting'");
    expect(page).toContain("t(noNet ? 'waNoNetBody' : onComputer() ? 'waSlowBodyComputer' : 'waSlowBody')");
    expect(page).toContain("show('wa-wait', S.waState === 'waiting' && !noNet);");
  });

  it('a new check starts at the send look again', () => {
    expect(page).toContain('waStartAgain();');
  });

  it('G6 life event: a reload while a check waits means they came back, so "Checking your number…" at once', () => {
    expect(page).toContain("if (S.waState === 'waiting') waCameBack();");
    // Leaving and coming back uses the same helper, so the two ways back can never drift apart.
    expect(page.match(/waCameBack\(\);/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
