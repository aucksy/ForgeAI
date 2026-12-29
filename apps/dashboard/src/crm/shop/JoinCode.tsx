/**
 * The gym's join code, big enough to read out across a front desk, with a copy
 * button. When this browser has no cloud gym there is no real code yet — showing
 * the CRM's local placeholder would send members to type a code that does
 * nothing — so it offers to turn the shop on instead.
 */

import { useRef, useState } from 'react';

import { Button, Card, ErrorBanner, SectionTitle, color, font, radius, space } from '../ui/kit';
import { useCan } from '../auth/AuthProvider';
import { useShop } from './ShopProvider';
import { inviteMessage, whatsAppHref } from './invite';
import { useGymLink, gymLinkMessage } from './oneLink';
import { useJoinPayOn } from '../gympage/pagesOpen';
import { useJoinOrigin } from './linkOrigin';
import { useSelfJoinReady } from './selfJoinReady';
import { navigate } from '../ui/router';
import { t } from '../lang/lang';

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the old way
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function JoinCodeCard({
  compact = false,
  flush = false,
  title,
}: {
  compact?: boolean;
  flush?: boolean;
  /** A section title drawn INSIDE the card, like every other settings section. */
  title?: string;
}) {
  const { cloud, connectShop, online } = useShop();
  // R-513: the join link share, only once the gym server has the page (0077).
  const joinOnline = useSelfJoinReady(cloud?.joinCode);
  // R-539: the join link's address (join.mettleup.fit once connected).
  const joinOrigin = useJoinOrigin();
  // R-563: the gym's ONE link (its web page once pages are open and it is published, else the join link).
  const gymLink = useGymLink(cloud?.joinCode ?? '');
  const joinPay = useJoinPayOn();
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const codeRef = useRef<HTMLSpanElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Turning the shop on changes the gym: an owner's job (permissions.ts).
  const canManage = useCan()('manageGym');

  if (!cloud && !canManage) {
    return (
      <Card style={{ marginBottom: flush ? 0 : space.lg }}>
        {title && <SectionTitle>{title}</SectionTitle>}
        <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
          {t('The member app and shop are not turned on yet. Only an owner can turn them on.')}
        </p>
      </Card>
    );
  }

  if (!cloud) {
    return (
      <Card style={{ marginBottom: flush ? 0 : space.lg }}>
        {title && <SectionTitle>{title}</SectionTitle>}
        <div style={{ fontFamily: font.display, fontSize: 16, fontWeight: 600, color: color.ink }}>
          {t('Let members order from your gym in the MettleUp app.')}
        </div>
        <p style={{ margin: `6px 0 0`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
          {t('Turn on the shop to get your gym code. It comes with 12 sample products you can change or delete.')}
        </p>
        {error && (
          <div style={{ marginTop: space.md }}>
            <ErrorBanner>{error}</ErrorBanner>
          </div>
        )}
        <div style={{ marginTop: space.md }}>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await connectShop();
              } catch (e) {
                setError(e instanceof Error ? e.message : t('Something went wrong. Please try again.'));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? t('Turning on…') : t('Turn on the shop')}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card style={{ marginBottom: flush ? 0 : space.lg }} pad={space.xl}>
      {title && <SectionTitle>{title}</SectionTitle>}
      <div style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
        {t('Members join in the MettleUp app with this gym code:')}
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: space.md,
          flexWrap: 'wrap',
          marginTop: space.sm,
        }}
      >
        <span
          ref={codeRef}
          aria-label={`Gym code ${cloud.joinCode.split('').join(' ')}`}
          style={{
            fontFamily: font.mono,
            userSelect: 'all',
            fontSize: compact ? 30 : 40,
            fontWeight: 700,
            letterSpacing: 6,
            color: color.accentBright,
            background: color.surfaceSunken,
            border: `1px dashed ${color.borderStrong}`,
            borderRadius: radius.md,
            padding: '4px 14px',
            lineHeight: 1.2,
          }}
        >
          {cloud.joinCode}
        </span>
        <Button
          variant="ghost"
          onClick={async () => {
            const ok = await copyText(cloud.joinCode);
            if (!ok && codeRef.current) {
              // The browser refused the clipboard: select the code so Ctrl+C works.
              const range = document.createRange();
              range.selectNodeContents(codeRef.current);
              const sel = window.getSelection();
              sel?.removeAllRanges();
              sel?.addRange(range);
            }
            setCopied(ok ? 'yes' : 'no');
            window.setTimeout(() => setCopied(null), 3000);
          }}
        >
          {copied === 'yes' ? `${t('Copied')} ✓` : t('Copy code')}
        </Button>
      </div>
      {copied === 'no' && (
        <div role="status" style={{ marginTop: space.sm, fontFamily: font.body, fontSize: 12, color: color.warning }}>
          {t('This browser blocked copying. The code is selected. Press Ctrl+C to copy it.')}
        </div>
      )}
      <div style={{ marginTop: space.sm, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
        {/* Fresh eyes (14 Nov 2026): joining and shop orders were one run-on line; two sentences, two lines. The member
            app's tab is called Gym now (it was Shop). */}
        {t('The easiest way for members to join is your gym’s link: they tap it, and they are in the app. They can also type this code on the app’s Gym tab.')}
      </div>
      <div style={{ marginTop: space.xs, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
        {t('When members order from your shop in the app, the orders show up in Shop.')}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
        <Button onClick={() => window.open(whatsAppHref(inviteMessage(cloud.name, cloud.joinCode)), '_blank', 'noopener')}>
          {t('Send link on WhatsApp')}
        </Button>
        <Button variant="ghost" onClick={() => navigate('/settings/invite')}>
          {t('Invite & QR poster')}
        </Button>
      </div>
      {/* R-513 Join online: for people who are not members yet, on a phone or a computer, no app needed. Shown once the
          gym server has the page (0077) and the gym is open with a plan. R-563: the gym's one link. */}
      {joinOnline && (
      <div style={{ marginTop: space.lg, paddingTop: space.md, borderTop: `1px solid ${color.border}` }}>
        <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.ink }}>{gymLink.kind === 'page' ? t('Your gym’s web page') : t('Your gym’s join link')}</div>
        <div style={{ marginTop: 4, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
          {gymLink.kind === 'page'
            ? joinPay
              ? t('People see your fees, timings and photos on a phone or a computer, and ask to join. They pay online or at the desk.')
              : t('People see your fees, timings and photos on a phone or a computer, and ask to join. They pay at the desk.')
            : joinPay
              ? t('People pick a plan on a phone or a computer and send it to you. They pay online or at the desk.')
              : t('People pick a plan on a phone or a computer and send it to you. They pay at the desk.')}
        </div>
        <div style={{ marginTop: space.sm }}>
          <Button variant="ghost" onClick={() => window.open(whatsAppHref(gymLinkMessage(cloud.name, gymLink, cloud.joinCode, joinOrigin, joinPay)), '_blank', 'noopener')}>
            {gymLink.kind === 'page' ? t('Send your page on WhatsApp') : t('Send join link on WhatsApp')}
          </Button>
        </div>
      </div>
      )}
      {!online && (
        <div style={{ marginTop: space.sm, fontFamily: font.body, fontSize: 12, color: color.warning }}>
          {t('No internet right now. The code still works. New orders show up when the internet is back.')}
        </div>
      )}
    </Card>
  );
}
