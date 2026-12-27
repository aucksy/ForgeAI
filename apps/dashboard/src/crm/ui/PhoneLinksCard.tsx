/**
 * "Numbers to confirm" on Today (0048, R-287): a member who checks in with the gym's poster typed
 * the mobile number the gym has for them; the desk says whether it is really theirs. Yes links the
 * app member to that number and checks them in for today (R-687 round 5: the poster trip counts as a
 * visit; only the person the server links, only for a number typed today, see linkVisitor); No leaves
 * them unlinked and records no visit. A visit that fails to save shows a short notice. Owner and desk
 * alike. Pending ones only; hidden when there are none, until the gym server has 0048, and when
 * signed out of the cloud. When the app user's first name is not the member's, one line says so (R-1259). Read again with Today (every minute, and when the page comes back).
 * Rules and words: logic/phoneLinks.ts.
 */

import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import {
  answerPhoneLink,
  linkErrorWords,
  linkOtherName,
  linkQuestion,
  linkVisitor,
  linkWho,
  pendingLinks,
  PHONE_LINK_WORDS as W,
  type PhoneLinkRow,
} from '../logic/phoneLinks';
import { decidePhoneLink } from '../shop/phoneLinkApi';
import { useCrm } from '../store';
import { useNeedsYou } from './NeedsYou';
import { Button, Card, ErrorBanner, Row, SectionTitle, Toast, color, font, space } from './kit';

export function PhoneLinksCard() {
  const { session } = useAuth();
  const { checkIn, snapshot, today } = useCrm();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);
  // Review 2: the row goes once the Yes is saved, so a visit that did not save is told in a notice that outlives it.
  const [notice, setNotice] = useState<{ id: number; text: string } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 8000);
    return () => window.clearTimeout(t);
  }, [notice]);
  // R-319 item 8a: Today's "Needs you" count drops at once after an answer.
  // R-522: the list itself comes from Needs you too (one read a minute for the whole panel, never with the tab
  // hidden), so this card no longer asks the server on its own timer.
  const needs = useNeedsYou();
  const { linkRows } = needs;
  const rows = useMemo<PhoneLinkRow[] | null>(() => (linkRows ? pendingLinks(linkRows) : null), [linkRows]);

  const toast = notice ? <Toast key={notice.id} message={notice.text} /> : null;
  if (!key || !rows || rows.length === 0) return toast;

  const decide = async (r: PhoneLinkRow, decision: 'approved' | 'declined'): Promise<void> => {
    setBusy(r.id);
    setProblem(null);
    try {
      const done = await answerPhoneLink(r, decision, {
        decide: (id, d) => decidePhoneLink(key, id, d),
        checkIn: (m) => checkIn(m, 'app'),
        visitor: linkVisitor(r, snapshot.members, today),
      });
      if (done === 'check-in-failed') setNotice({ id: Date.now(), text: W.visitFailed });
    } catch (e) {
      console.warn('[ForgeErr] numbers to confirm: answering', e);
      setProblem({ id: r.id, text: linkErrorWords(e) });
    } finally {
      await needs.refresh(['links']);
      setBusy(null);
    }
  };

  return (
    <Card pad={space.lg} style={{ marginBottom: space.md }}>
      <section aria-label={W.title}>
        <SectionTitle>{W.title}</SectionTitle>
        <p style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>{W.why}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: space.md }}>
          {rows.map((r) => (
            <div key={r.id} data-request-row={r.id} tabIndex={-1} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Row gap={space.md}>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>{linkWho(r)}</div>
                  <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>{linkQuestion(r)}</div>
                  {linkOtherName(r, snapshot.members) ? (
                    <div data-testid="link-other-name" style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.warning, marginTop: 4 }}>{W.otherName}</div>
                  ) : null}
                </div>
                <Row gap={space.sm} wrap={false}>
                  <Button variant="ghost" disabled={busy !== null} onClick={() => decide(r, 'declined')} ariaLabel={`${W.no}: ${linkWho(r)}`}>
                    {W.no}
                  </Button>
                  <Button disabled={busy !== null} onClick={() => decide(r, 'approved')} ariaLabel={`${W.yes}: ${linkWho(r)}`}>
                    {busy === r.id ? W.working : W.yes}
                  </Button>
                </Row>
              </Row>
              {problem?.id === r.id ? <ErrorBanner>{problem.text}</ErrorBanner> : null}
            </div>
          ))}
        </div>
      </section>
      {toast}
    </Card>
  );
}
