/**
 * R-1011 device UAT stand-in, QA builds only (qa-device.yml writes 'googleSignIn' into app.json's
 * extra.qaStandIns). The cloud phone has no Google account, so mettleup://qa-google?answer=ok|cancel|error&first=&last=
 * sets the made-up answer the first screen's "Continue with Google" gets for this run; SignFirst says on screen that
 * it was made up. No server account is made: "ok" goes on as a new account with no profile. A store or release build
 * has no 'googleSignIn' in its list, so the link does nothing there. PURE apart from the one kept answer.
 */
export type QaGoogleAnswer = 'ok' | 'cancel' | 'error';

export interface QaGoogle {
  answer: QaGoogleAnswer;
  first: string | null;
  last: string | null;
  /** R-1081 (D1b): late=1: the name comes 1,500 ms after the account counts as signed in (the real Google order). */
  late?: boolean;
}

/** Does this build carry the stand-in? Pass Constants.expoConfig?.extra. PURE. */
export function hasQaGoogleStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('googleSignIn');
}

/** The answer from the link's words (the qa-google route hands them over as params). null = no valid answer. PURE. */
export function qaGoogleFrom(p: Record<string, string | undefined>): QaGoogle | null {
  const a = p.answer;
  if (a !== 'ok' && a !== 'cancel' && a !== 'error') return null;
  const name = (s: string | undefined): string | null => {
    const t = (s ?? '').trim();
    return t ? t : null;
  };
  return { answer: a, first: name(p.first), last: name(p.last), ...(p.late === '1' ? { late: true } : {}) };
}

/** mettleup://qa-google?answer=... (two or three slashes). null = not a qa-google link with a valid answer. PURE. */
export function qaGoogleFromUrl(url: string | null | undefined): QaGoogle | null {
  const m = /^[a-z][a-z0-9+.-]*:\/\/\/?qa-google\/?(?:\?(.*))?$/i.exec(String(url ?? '').trim());
  if (!m) return null;
  const p: Record<string, string> = {};
  for (const part of (m[1] ?? '').split('&')) {
    if (!part) continue;
    const at = part.indexOf('=');
    const k = at < 0 ? part : part.slice(0, at);
    const v = at < 0 ? '' : part.slice(at + 1);
    try {
      p[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
    } catch {
      // quiet: a broken %-escape in a test link; that word is left out, as a link with it missing.
    }
  }
  return qaGoogleFrom(p);
}

let kept: QaGoogle | null = null;

/** Keep the answer for this run; only in a build with the stand-in. True when kept. */
export function keepQaGoogle(qa: QaGoogle | null, extra: unknown): boolean {
  if (!qa || !hasQaGoogleStandIn(extra)) return false;
  kept = qa;
  console.log(`[QA] google stand-in: answer=${qa.answer}`);
  return true;
}

/** The made-up answer set by a qa-google link this run, or null (the real Google sign-in). */
export function qaGoogleAnswer(): QaGoogle | null {
  return kept;
}
