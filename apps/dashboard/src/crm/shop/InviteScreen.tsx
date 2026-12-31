/**
 * Settings → Invite members (14 Oct 2026): the gym's ONE invite link, three ways out.
 *  - "Send on WhatsApp": WhatsApp opens with the invite typed in; the owner picks a person, a
 *    group or the gym's broadcast list. (Each member's own page has "Share app link" too.)
 *  - "Copy link" / "Copy message": for anywhere else (Instagram bio, SMS, the gym's status).
 *  - The front-desk QR poster: printed (A4, from the browser's print — "Save as PDF" works on a
 *    phone too) or downloaded as a picture to send to a print shop.
 * The link and words are built in invite.ts; the member's side is the app's "Join <gym>" screen.
 * Without the app: Android goes to Google Play with the gym code (R-1013, once the Worker var JOIN_LINK_PLAY is on);
 * an iPhone, a computer or an in-app browser gets the link's web page (deploy/panel/join.html).
 */

import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import type { GymBrand } from '@forgeai/theme';

import * as api from './api';
import { JoinCodeCard, copyText } from './JoinCode';
import { useShop } from './ShopProvider';
import { inviteLink, inviteMessage, whatsAppHref } from './invite';
import * as machinesApi from './machinesApi';
import { MemberPosterPreview, MemberPrintSheet, downloadMemberPoster } from './MemberPoster';
import { useJoinOrigin } from './linkOrigin';
import { gymLinkFrom, gymLinkMessage } from './oneLink';
import { useSelfJoinReady } from './selfJoinReady';
import { Button, Card, PageHeader, SectionTitle, Toast, color, font, radius, space, useIsCompact } from '../ui/kit';
import { Link, navigate } from '../ui/router';
import { useJoinPayOn, usePagesOpen } from '../gympage/pagesOpen';
import { useWebPage } from '../gympage/pageState';
import { t } from '../lang/lang';
import { useCrm } from '../store';
import { noteLinkShared } from '../ui/GetStartedCard';

export function InviteScreen() {
  const { cloud } = useShop();
  return (
    <>
      <PageHeader
        title={t('Invite members')}
        subtitle={t('Send your gym’s link on WhatsApp, or put a QR poster at the front desk.')}
        actions={
          <Button variant="ghost" onClick={() => navigate('/settings')}>
            {t('Back to Settings')}
          </Button>
        }
      />
      {cloud ? (
        <InviteBody ownerKey={cloud.ownerKey} gymName={cloud.name} joinCode={cloud.joinCode} />
      ) : (
        <JoinCodeCard title={t('Turn on the member app first')} />
      )}
    </>
  );
}

/** The QR's dark squares as one SVG path (crisp at any print size). PURE apart from the encoder. */
export function qrModules(text: string): { size: number; path: string } {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let path = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c} ${r}h1v1h-1z`;
  }
  return { size: n, path };
}

export function QrSvg({ text, px, label }: { text: string; px: number | string; label: string }) {
  const { size, path } = useMemo(() => qrModules(text), [text]);
  const q = 4; // the quiet margin scanners need, in squares
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-q} ${-q} ${size + 2 * q} ${size + 2 * q}`}
      width={px}
      height={px}
      shapeRendering="crispEdges"
      style={{ display: 'block', background: '#FFFFFF' }}
    >
      <rect x={-q} y={-q} width={size + 2 * q} height={size + 2 * q} fill="#FFFFFF" />
      <path d={path} fill="#000000" />
    </svg>
  );
}

function InviteBody({ ownerKey, gymName, joinCode }: { ownerKey: string; gymName: string; joinCode: string }) {
  const compact = useIsCompact();
  const link = inviteLink(joinCode);
  const message = inviteMessage(gymName, joinCode);
  // R-513 Join online: the "Become a member" page for people who are not members yet.
  // R-539: on join.mettleup.fit once that address is connected (outside the admin app on the owner's phone).
  const joinOrigin = useJoinOrigin();
  // R-563: ONE link for people who may join: the gym's web page once pages are open and it is published, else the join link.
  const gymLink = gymLinkFrom({ pagesOpen: usePagesOpen(), web: useWebPage(), joinCode, joinOrigin });
  const joinLink = gymLink.url;
  const joinPay = useJoinPayOn();
  const isPage = gymLink.kind === 'page';
  const joinPoster = isPage ? GYM_PAGE_POSTER : JOIN_ONLINE_POSTER;
  const joinOnline = useSelfJoinReady(joinCode);
  // R-571: sharing the one link here counts for Set up your gym's "Let people ... join your gym online" too.
  const gymId = useCrm().snapshot.gym.gymId;
  const [toast, setToast] = useState<string | null>(null);
  const [brand, setBrand] = useState<GymBrand | null>(null);

  // The logo for the poster (quiet: no logo is fine).
  useEffect(() => {
    let live = true;
    api
      .ownerGym(ownerKey)
      .then((g) => live && setBrand(g.brand ?? null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [ownerKey]);

  // R-1053: "See how busy the gym is" is printed only when the gym has Busy machines switched on.
  const [busyOn, setBusyOn] = useState(false);
  useEffect(() => {
    let live = true;
    machinesApi
      .getMachineSetup(ownerKey)
      .then((s) => live && setBusyOn(s !== 'missing' && s.enabled))
      .catch((e) => console.warn('busy machines setting not read; poster leaves the busy line out', e));
    return () => {
      live = false;
    };
  }, [ownerKey]);

  const say = (words: string) => {
    setToast(words);
    window.setTimeout(() => setToast(null), 2500);
  };

  return (
    <div style={{ display: 'grid', gap: space.lg, gridTemplateColumns: compact ? '1fr' : 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: 'start' }}>
      <Card>
        <SectionTitle>{t('Your gym’s link')}</SectionTitle>
        <div
          style={{
            fontFamily: font.mono,
            fontSize: 15,
            color: color.ink,
            background: color.surfaceSunken,
            border: `1px dashed ${color.borderStrong}`,
            borderRadius: radius.md,
            padding: '10px 12px',
            wordBreak: 'break-all',
            userSelect: 'all',
          }}
        >
          {link}
        </div>
        <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
          {t('A member taps it on their phone. The MettleUp app opens on “Join {gym}”. One more tap and they are in. No app yet: on Android the link gets it from Google Play, and your gym opens by itself after install. On an iPhone the link opens TestFlight, Apple’s free app for apps that are not in the App Store yet. They install MettleUp there, then tap your link again. Gym not showing in their app? Give them code {code}.', { gym: gymName, code: joinCode })}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg }}>
          <Button onClick={() => window.open(whatsAppHref(message), '_blank', 'noopener')}>{t('Send on WhatsApp')}</Button>
          <Button
            variant="ghost"
            onClick={async () =>
              say((await copyText(link)) ? t('Link copied.') : t('This browser blocked copying. Select the text and copy it.'))
            }
          >
            {t('Copy link')}
          </Button>
          <Button
            variant="ghost"
            onClick={async () =>
              say((await copyText(message)) ? t('Message copied.') : t('This browser blocked copying. Select the text and copy it.'))
            }
          >
            {t('Copy message')}
          </Button>
        </div>
        <div style={{ height: space.xl }} />
        <SectionTitle>{t('The message members get')}</SectionTitle>
        <pre
          style={{
            margin: 0,
            whiteSpace: 'pre-wrap',
            fontFamily: font.body,
            fontSize: 13,
            lineHeight: 1.5,
            color: color.inkSecondary,
            background: color.surfaceSunken,
            borderRadius: radius.md,
            padding: space.md,
          }}
        >
          {message}
        </pre>
        <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
          {t('To invite one member, open them in Members and tap “Share app link”.')}
        </p>
      </Card>

      <Card>
        <SectionTitle>{t('Front-desk QR poster')}</SectionTitle>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div style={{ width: '100%', maxWidth: 360 }}>
            <MemberPosterPreview gymName={gymName} joinCode={joinCode} link={link} brand={brand} busyOn={busyOn} />
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg }}>
          <Button onClick={() => window.print()}>{t('Print poster')}</Button>
          <Button
            data-testid="member-poster-download"
            variant="ghost"
            onClick={async () => {
              const ok = await downloadMemberPoster({ gymName, joinCode, link, brand, busyOn });
              say(
                ok
                  ? t('Poster saved as a picture.')
                  : t('Could not make the picture. Try Print poster.'),
              );
            }}
          >
            {t('Download picture')}
          </Button>
        </div>
        <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
          {t('Print it on A4 and stick it at the desk. On a phone, Print → “Save as PDF” also works. Use the picture for a print shop.')}
        </p>
      </Card>

      {/* R-513 Join online: new people fill the gym's "Become a member" page on a phone or a computer (no app).
          The request lands on Today ("Joined online"); they pay at the desk. Its poster is a picture to print, so the
          page's one print sheet stays the invite poster. Shown once the gym server has the page (0077) and the gym is
          open with a plan. R-563 (owner, 15 Nov 2026: "make it simpler"): ONE link. Once gym web pages are open and the
          gym's page is published, this card, its WhatsApp message and its poster all use the page; its "Become a
          member" opens the same join form. Old /m/<CODE> links and posters keep working. */}
      {joinOnline && (
      <Card>
        <SectionTitle>{isPage ? t('Your gym’s web page') : t('Your gym’s join link')}</SectionTitle>
        <div
          style={{
            fontFamily: font.mono,
            fontSize: 15,
            color: color.ink,
            background: color.surfaceSunken,
            border: `1px dashed ${color.borderStrong}`,
            borderRadius: radius.md,
            padding: '10px 12px',
            wordBreak: 'break-all',
            userSelect: 'all',
          }}
        >
          {joinLink}
        </div>
        <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
          {isPage
            ? joinPay
              ? t('This is your gym’s one link. People can open it on a phone or a computer, see your fees, timings and photos, and tap “Become a member” to ask to join. They pay online or at the desk, and you make them a member on Today.')
              : t('This is your gym’s one link. People can open it on a phone or a computer, see your fees, timings and photos, and tap “Become a member” to ask to join. They pay at the desk, and you make them a member on Today.')
            : joinPay
              ? t('People can open this link on a phone or a computer to ask to join your gym. They pick a plan, verify their phone number with WhatsApp and send the request to you. They pay online or at the desk, and you make them a member on Today.')
              : t('People can open this link on a phone or a computer to ask to join your gym. They pick a plan, verify their phone number with WhatsApp and send the request to you. They pay at the desk, and you make them a member on Today.')}
        </p>
        {isPage && (
          <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
            {t('Put this link on your gym’s Google Maps listing. In Google Business Profile, open Edit profile and paste it as your website.')}
          </p>
        )}
        {gymLink.pageNotMade && (
          <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
            {t('Make your free gym web page, and this card will share it instead. It shows your fees, timings and photos, and its “Become a member” button opens this same join form.')}{' '}
            <Link to="/settings/web-page" style={{ color: color.accentBright, fontWeight: 700, textDecoration: 'underline' }}>{t('Make your web page')}</Link>
          </p>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg }}>
          <Button
            onClick={() => {
              window.open(whatsAppHref(gymLinkMessage(gymName, gymLink, joinCode, joinOrigin, joinPay)), '_blank', 'noopener');
              noteLinkShared(gymId);
            }}
          >{isPage ? t('Send your page on WhatsApp') : t('Send join link on WhatsApp')}</Button>
          <Button
            variant="ghost"
            onClick={async () => {
              const ok = await copyText(joinLink);
              if (ok) noteLinkShared(gymId);
              say(ok ? t('Link copied.') : t('This browser blocked copying. Select the text and copy it.'));
            }}
          >
            {isPage ? t('Copy page link') : t('Copy join link')}
          </Button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: space.lg }}>
          <div style={{ width: '100%', maxWidth: 360 }}>
            <Poster words={joinPoster} gymName={gymName} joinCode={joinCode} link={joinLink} brand={brand} />
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg }}>
          <Button
            variant="ghost"
            onClick={async () => {
              const ok = await downloadPoster(joinPoster, gymName, joinCode, joinLink, brand);
              if (ok) noteLinkShared(gymId);
              say(ok ? t('Poster saved as a picture.') : t('Could not make the picture. Try again.'));
            }}
          >
            {t('Download join poster')}
          </Button>
        </div>
      </Card>
      )}

      {/* Always on the page (hidden on screen): phone Chrome draws its print preview after the
          button's tap has returned, so a sheet added only for the print could already be gone. */}
      {createPortal(<MemberPrintSheet sheetId="invite-print" gymName={gymName} joinCode={joinCode} link={link} brand={brand} busyOn={busyOn} />, document.body)}
      {toast && <Toast message={toast} />}
    </div>
  );
}

/**
 * Words on a poster. Shared by the screen, the print and the picture. The invite poster (POSTER) and the check-in poster
 * (checkin.ts CHECKIN_POSTER) are the same drawing with different words.
 */
export interface PosterWords {
  lead: string;
  steps: readonly string[];
  /** R-782: short reasons to scan, drawn under the lead with a tick. Only the gym's main poster has them. */
  perks?: readonly string[];
  codeLine: (code: string) => string;
  /** The downloaded picture's name, before the code ("invite-poster" → invite-poster-RAMS01.png). */
  file: string;
}

export const POSTER: PosterWords = {
  lead: "Our gym's free workout app, powered by MettleUp",
  perks: ['Free: track every workout', 'See your membership', 'Send feedback to the gym'],
  steps: ['Scan with your phone camera', 'Get the MettleUp app', 'Tap Join'],
  codeLine: (code: string) => `Or type gym code ${code} in the MettleUp app`,
  file: 'invite-poster',
};

/** R-513: the "Become a member" poster (its QR opens join-online.html). "Pay at the desk" stays when online payment is on:
 * a poster is printed and the desk always takes the money. R-563: no "on your phone"; the link under the
 * QR also opens on a computer. */
export const JOIN_ONLINE_POSTER: PosterWords = {
  lead: 'Become a member',
  steps: ['Scan with your phone camera', 'Pick a plan and send it', 'Pay at the desk'],
  codeLine: () => 'No app needed. On a computer, type the link below. Ask at the desk if you need help.',
  file: 'join-online-poster',
};

/** R-563: the same poster once the gym's web page is its one link (its QR opens the page). */
export const GYM_PAGE_POSTER: PosterWords = {
  lead: 'See our fees and become a member',
  steps: ['Scan with your phone camera', 'See our fees, timings and photos', 'Tap “Become a member”'],
  codeLine: () => 'No app needed. On a computer, type the link below. Ask at the desk if you need help.',
  file: 'gym-page-poster',
};

/** The poster as it looks on screen and on paper: white, black text, the gym's logo on top. */
export function Poster({
  words,
  gymName,
  joinCode,
  link,
  brand,
  print = false,
}: {
  words: PosterWords;
  gymName: string;
  joinCode: string;
  link: string;
  brand: GymBrand | null;
  print?: boolean;
}) {
  const u = (n: number) => (print ? `${n * 0.5}mm` : `${n}px`);
  return (
    <div
      style={{
        background: '#FFFFFF',
        color: '#111111',
        borderRadius: print ? 0 : radius.md,
        padding: u(print ? 24 : 20),
        textAlign: 'center',
        fontFamily: "'Manrope', system-ui, sans-serif",
        boxSizing: 'border-box',
        width: '100%',
      }}
    >
      {brand?.logoUrl && (
        <div style={{ background: brand.bg ?? '#111111', borderRadius: u(10), display: 'inline-block', padding: u(8), marginBottom: u(8) }}>
          <img src={brand.logoUrl} alt="" style={{ height: print ? '22mm' : 48, maxWidth: print ? '80mm' : 200, objectFit: 'contain', display: 'block' }} />
        </div>
      )}
      <div style={{ fontFamily: "'Sora', system-ui, sans-serif", fontWeight: 800, fontSize: print ? '13mm' : 22, lineHeight: 1.15 }}>{gymName}</div>
      <div style={{ fontWeight: 700, fontSize: print ? '7mm' : 14, marginTop: u(8) }}>{words.lead}</div>
      {(words.perks ?? []).length > 0 && (
        <ul data-testid="poster-perks" style={{ listStyle: 'none', padding: 0, margin: `${u(8)} 0 0`, fontWeight: 600, fontSize: print ? '5.5mm' : 12 }}>
          {(words.perks ?? []).map((p) => (
            <li key={p}>✓ {p}</li>
          ))}
        </ul>
      )}
      <div style={{ display: 'flex', justifyContent: 'center', margin: `${u(14)} 0` }}>
        <QrSvg text={link} px={print ? '95mm' : '72%'} label={`QR code for ${link}`} />
      </div>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0, fontWeight: 700, fontSize: print ? '6mm' : 13 }}>
        {words.steps.map((s, i) => (
          <li key={s}>
            {i + 1}. {s}
          </li>
        ))}
      </ol>
      <div style={{ fontSize: print ? '5mm' : 12, marginTop: u(12) }}>
        {words.codeLine(joinCode)}
      </div>
      <div style={{ fontFamily: "'Space Grotesk', monospace", fontSize: print ? '4mm' : 11, color: '#555555', marginTop: u(8) }}>{link.replace(/^https:\/\//, '')}</div>
    </div>
  );
}

/** Only the poster on the paper: everything else on the page is hidden while printing. */
export function PrintSheet({
  sheetId,
  ...props
}: {
  sheetId: string;
  words: PosterWords;
  gymName: string;
  joinCode: string;
  link: string;
  brand: GymBrand | null;
}) {
  const id = `#${sheetId}`;
  return (
    <div id={sheetId}>
      <style>{`
        ${id} { display: none; }
        @media print {
          @page { size: A4; margin: 10mm; }
          ${id} { break-inside: avoid; page-break-inside: avoid; }
          body > *:not(${id}) { display: none !important; }
          html, body { background: #FFFFFF !important; }
          ${id} { display: block; }
          /* index.css hides every element for the receipt's print ("body * { visibility: hidden }"):
             without this the poster came out as a blank page (found 15 Oct 2026). */
          ${id}, ${id} * { visibility: visible !important; }
        }
      `}</style>
      <Poster {...props} print />
    </div>
  );
}

/** The A4 picture's fixed sizes (1240 × 1754 px, 150 dpi). The QR shrinks between qrMin and qrMax to fit. */
export const POSTER_PX = { width: 1240, height: 1754, bottom: 60, qrMax: 760, qrMin: 320 } as const;

/**
 * R-782: the QR box that lets every line fit. `rest` = the height of everything on the picture except the QR.
 * qrMin (320 px = 54 mm) still scans from about half a metre. PURE.
 */
export function qrBoxFor(rest: number): number {
  const room = POSTER_PX.height - POSTER_PX.bottom - rest;
  return Math.max(POSTER_PX.qrMin, Math.min(POSTER_PX.qrMax, Math.floor(room)));
}

/** The poster drawn as an A4 picture (1240 × 1754, 150 dpi) and saved. False when the browser refused. */
export async function downloadPoster(words: PosterWords, gymName: string, joinCode: string, link: string, brand: GymBrand | null): Promise<boolean> {
  try {
    const W = POSTER_PX.width;
    const H = POSTER_PX.height;
    const logo = brand?.logoUrl ? await loadImage(brand.logoUrl) : null;
    // Measure once with the biggest QR, then draw for real with the QR that lets the last line fit.
    const probe = paintPoster(words, gymName, joinCode, link, brand, logo, POSTER_PX.qrMax);
    if (!probe) return false;
    const drawn = paintPoster(words, gymName, joinCode, link, brand, logo, qrBoxFor(probe.y - probe.side));
    if (!drawn) return false;
    const { cv, y } = drawn;

    // Centre the poster on the page: the space left under it is shared above and below.
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const o = out.getContext('2d');
    if (!o) return false;
    o.fillStyle = '#FFFFFF';
    o.fillRect(0, 0, W, H);
    o.drawImage(cv, 0, Math.max(0, Math.round((H - y - POSTER_PX.bottom) / 2)));
    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${words.file}-${joinCode}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch (e) {
    console.warn('poster picture failed', e);
    return false;
  }
}

/** Draws the poster on a fresh canvas with a QR box of `box` px. Returns the canvas, the y below the last line and
 * the QR's real side; null when the browser gives no canvas. */
function paintPoster(
  words: PosterWords,
  gymName: string,
  joinCode: string,
  link: string,
  brand: GymBrand | null,
  img: HTMLImageElement | null,
  box: number,
): { cv: HTMLCanvasElement; y: number; side: number } | null {
  const W = POSTER_PX.width;
  const H = POSTER_PX.height;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  let y = 120;

  if (brand?.logoUrl && img) {
    const h = 150;
    const w = Math.min(560, (img.naturalWidth / img.naturalHeight) * h);
    g.fillStyle = brand.bg ?? '#111111';
    roundRect(g, (W - w) / 2 - 24, y - 24, w + 48, h + 48, 24);
    g.drawImage(img, (W - w) / 2, y, w, h);
    y += h + 110;
  }

  g.fillStyle = '#111111';
  y = wrapText(g, gymName, W / 2, y, W - 160, 84, '800 76px Sora, system-ui, sans-serif');
  y = wrapText(g, words.lead, W / 2, y + 30, W - 160, 52, '700 44px Manrope, system-ui, sans-serif');
  (words.perks ?? []).forEach((p, i) => {
    y = wrapText(g, `✓ ${p}`, W / 2, y + (i === 0 ? 30 : 0), W - 160, 46, '600 36px Manrope, system-ui, sans-serif');
  });

  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  const n = qr.getModuleCount();
  const cell = Math.floor(box / (n + 8));
  const side = cell * (n + 8);
  const qx = Math.round((W - side) / 2);
  const qy = y + 20;
  g.fillStyle = '#000000';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(qx + (c + 4) * cell, qy + (r + 4) * cell, cell, cell);
  }
  y = qy + side + 70;

  g.fillStyle = '#111111';
  words.steps.forEach((s, i) => {
    y = wrapText(g, `${i + 1}. ${s}`, W / 2, y, W - 160, 50, '700 40px Manrope, system-ui, sans-serif');
  });
  g.fillStyle = '#111111';
  y = wrapText(g, words.codeLine(joinCode), W / 2, y + 40, W - 160, 44, '400 34px Manrope, system-ui, sans-serif');
  g.fillStyle = '#555555';
  y = wrapText(g, link.replace(/^https:\/\//, ''), W / 2, y + 20, W - 160, 40, '500 30px "Space Grotesk", monospace');
  return { cv, y, side };
}

/** The logo for the picture; null when it cannot be drawn (it must allow other sites to read it). */
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
  g.fill();
}

/** Centred text that wraps at word gaps; returns the y below its last line. */
function wrapText(g: CanvasRenderingContext2D, text: string, cx: number, y: number, maxW: number, lineH: number, fontCss: string): number {
  g.font = fontCss;
  const words = text.split(/\s+/);
  let line = '';
  let yy = y + lineH;
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (g.measureText(next).width > maxW && line) {
      g.fillText(line, cx, yy);
      line = w;
      yy += lineH;
    } else line = next;
  }
  if (line) g.fillText(line, cx, yy);
  return yy;
}
