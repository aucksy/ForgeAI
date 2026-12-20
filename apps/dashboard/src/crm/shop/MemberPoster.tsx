/**
 * R-1053 (owner pick 14 Dec 2026, "Choice 2: Ember"): the gym's front-desk QR poster for members.
 * An orange top with the gym's name and "Beat your previous workout.", the real workout screen and the watch's
 * "Rest over" screen (one picture: /brand/poster-devices.png, drawn from the approved board), the QR and
 * the reasons to scan. Only TRUE claims (mettleup-marketing claims check):
 *  - "See how busy the gym is" shows only when the gym has Busy machines switched on (the member app's own rule).
 *  - "Coming soon: gym workout feed" is the owner's own line (14 Dec 2026).
 * One drawing, three outputs: the screen preview, the A4 print (794 x 1123 CSS px = 210 x 297 mm) and the
 * A4 picture (1240 x 1754 px) for a print shop.
 */

import qrcode from 'qrcode-generator';
import { useEffect, useRef, useState } from 'react';

import type { GymBrand } from '@forgeai/theme';

import { QrSvg, loadImage, roundRect } from './InviteScreen';

/** The approved board's size (CSS px). A4 at 96 dpi. */
export const MEMBER_POSTER_SIZE = { width: 794, height: 1123 } as const;
export const MEMBER_POSTER_PICTURE = { width: 1240, height: 1754 } as const;
export const DEVICES_SRC = '/brand/poster-devices.png';
export const WORDMARK_SRC = '/brand/wordmark-light.svg';

const ORANGE = '#F0662A';
const SLAG = '#C9481A';
const STEEL = '#1B1F26';
const GREY = '#3A414D';
const LINE = '#EEEBE6';

/** Every word on the member poster. PURE: the tests read it. */
export function memberPosterWords(o: { gymName: string; joinCode: string; link: string; busyOn: boolean }) {
  const perks = ['Free workout tracking app', 'Manage your membership', 'Message your gym', 'Log sets on your watch'];
  if (o.busyOn) perks.push('See how busy the gym is');
  return {
    gymName: o.gymName.trim() || 'Our gym',
    tagline: 'Free app for our members',
    headline: 'Beat your previous workout.',
    sub: 'Your previous numbers show on every set, so you know what to beat.',
    scan: 'Scan to join',
    steps: 'Scan · Get the app · Tap Join',
    perks,
    soonLabel: 'Coming soon:',
    soon: 'gym workout feed',
    codeLine: `Or type gym code ${o.joinCode} in the MettleUp app.`,
    code: o.joinCode,
    linkShown: o.link.replace(/^https?:\/\//, ''),
    site: 'mettleup.fit',
    file: `invite-poster-${o.joinCode}.png`,
  };
}

/** The gym name's size: long names get smaller so they never run under the phone. PURE. */
export function nameSize(name: string): number {
  const n = name.trim().length;
  return n <= 20 ? 36 : n <= 28 ? 30 : 24;
}

function Tick() {
  return (
    <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={SLAG} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="M4 12.5l5 5L20 6.5" />
    </svg>
  );
}

/** The poster at its true size (794 x 1123). */
export function MemberPosterSheet({ gymName, joinCode, link, brand, busyOn }: { gymName: string; joinCode: string; link: string; brand: GymBrand | null; busyOn: boolean }) {
  const w = memberPosterWords({ gymName, joinCode, link, busyOn });
  return (
    <div
      data-testid="member-poster"
      style={{
        width: MEMBER_POSTER_SIZE.width,
        height: MEMBER_POSTER_SIZE.height,
        background: '#FFFFFF',
        color: STEEL,
        fontFamily: "'Manrope', system-ui, sans-serif",
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        textAlign: 'left',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ background: ORANGE, height: 560, boxSizing: 'border-box', padding: '46px 52px', display: 'flex', flexDirection: 'column', gap: 30, flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, maxWidth: 400 }}>
          {brand?.logoUrl && (
            <div style={{ width: 72, height: 72, borderRadius: 16, background: brand.bg ?? STEEL, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>
              <img src={brand.logoUrl} alt="" style={{ maxWidth: 60, maxHeight: 60, objectFit: 'contain', display: 'block' }} />
            </div>
          )}
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: "'Sora', sans-serif", fontWeight: 800, fontSize: nameSize(w.gymName), lineHeight: 1.1, overflowWrap: 'anywhere' }}>{w.gymName}</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{w.tagline}</div>
          </div>
        </div>
        <div style={{ width: 440 }}>
          <div style={{ fontFamily: "'Sora', sans-serif", fontWeight: 800, fontSize: 78, lineHeight: 0.98, letterSpacing: -2 }}>{w.headline}</div>
          <p style={{ margin: '18px 0 0', maxWidth: 330, fontSize: 23, fontWeight: 700, lineHeight: 1.35 }}>{w.sub}</p>
        </div>
      </div>

      <img
        src={DEVICES_SRC}
        alt="The MettleUp workout screen and the watch's Rest over screen"
        style={{ position: 'absolute', left: 348, top: 91, width: 446, height: 662, display: 'block', pointerEvents: 'none' }}
      />

      <div style={{ flexGrow: 1, boxSizing: 'border-box', padding: '40px 52px 34px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: 26, alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, flexShrink: 0 }}>
            <div style={{ fontFamily: "'Sora', sans-serif", fontWeight: 800, fontSize: 28 }}>{w.scan}</div>
            <div style={{ border: `5px solid ${ORANGE}`, borderRadius: 24, padding: 8, background: '#FFFFFF' }}>
              <QrSvg text={link} px={286} label={`QR code for ${link}`} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, color: GREY }}>{w.steps}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
            <ul data-testid="poster-perks" style={{ listStyle: 'none', margin: `${w.perks.length > 4 ? 78 : 96}px 0 0`, padding: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
              {w.perks.map((p) => (
                <li key={p} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>
                  <Tick />
                  {p}
                </li>
              ))}
            </ul>
            <div style={{ marginTop: 26, paddingTop: 16, borderTop: `2px solid ${LINE}`, fontSize: 17, fontWeight: 700, color: GREY, lineHeight: 1.35 }}>
              <span style={{ color: SLAG, fontWeight: 800 }}>{w.soonLabel}</span> {w.soon}
            </div>
          </div>
        </div>
        <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20, borderTop: `2px solid ${LINE}`, paddingTop: 16 }}>
          <div style={{ fontSize: 17, color: GREY, lineHeight: 1.45, minWidth: 0, overflowWrap: 'anywhere' }}>
            Or type gym code <b style={{ color: STEEL }}>{w.code}</b> in the MettleUp app.
            <br />
            {w.linkShown}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
            <img src={WORDMARK_SRC} alt="MettleUp" style={{ height: 28, width: 'auto', display: 'block' }} />
            <div style={{ fontSize: 16, fontWeight: 800, color: STEEL }}>{w.site}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The poster scaled down to fit its box on screen. */
export function MemberPosterPreview(props: { gymName: string; joinCode: string; link: string; brand: GymBrand | null; busyOn: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(360 / MEMBER_POSTER_SIZE.width);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / MEMBER_POSTER_SIZE.width || 360 / MEMBER_POSTER_SIZE.width);
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  return (
    <div ref={box} style={{ width: '100%', height: MEMBER_POSTER_SIZE.height * scale, overflow: 'hidden', borderRadius: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.18)' }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: MEMBER_POSTER_SIZE.width }}>
        <MemberPosterSheet {...props} />
      </div>
    </div>
  );
}

/** Only the poster on the paper, full A4 with no margin. */
export function MemberPrintSheet({ sheetId, ...props }: { sheetId: string; gymName: string; joinCode: string; link: string; brand: GymBrand | null; busyOn: boolean }) {
  const id = `#${sheetId}`;
  return (
    <div id={sheetId}>
      <style>{`
        ${id} { display: none; }
        @media print {
          @page { size: A4; margin: 0; }
          body > *:not(${id}) { display: none !important; }
          html, body { background: #FFFFFF !important; margin: 0 !important; padding: 0 !important; }
          ${id} { display: block; break-inside: avoid; page-break-inside: avoid; }
          ${id} > [data-testid="member-poster"] { width: 210mm !important; height: 296mm !important; }
          /* index.css hides every element for the receipt's print ("body * { visibility: hidden }"). */
          ${id}, ${id} * { visibility: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        }
      `}</style>
      <MemberPosterSheet {...props} />
    </div>
  );
}

/** Text that wraps at word gaps, left-aligned from x; returns the y of the last line's baseline. */
function wrapLeft(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lineH: number, maxLines = 9): number {
  const words = text.split(/\s+/);
  let line = '';
  let yy = y;
  let lines = 0;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > maxW && line) {
      g.fillText(line, x, yy);
      lines++;
      if (lines >= maxLines) return yy;
      line = word;
      yy += lineH;
    } else line = next;
  }
  if (line) g.fillText(line, x, yy);
  return yy;
}

/** The poster as an A4 picture (1240 x 1754) and saved. False when the browser refused. */
export async function downloadMemberPoster(o: { gymName: string; joinCode: string; link: string; brand: GymBrand | null; busyOn: boolean }): Promise<boolean> {
  try {
    const w = memberPosterWords(o);
    try {
      await Promise.all(
        ['800 78px Sora', '700 22px Manrope', '800 22px Manrope', '400 17px Manrope'].map((f) => (document.fonts?.load ? document.fonts.load(f) : Promise.resolve())),
      );
    } catch (e) {
      console.warn('poster fonts not loaded; the system font is used', e);
    }
    const [devices, wordmark, logo] = await Promise.all([
      loadImage(DEVICES_SRC),
      loadImage(WORDMARK_SRC),
      o.brand?.logoUrl ? loadImage(o.brand.logoUrl) : Promise.resolve(null),
    ]);
    const cv = document.createElement('canvas');
    cv.width = MEMBER_POSTER_PICTURE.width;
    cv.height = MEMBER_POSTER_PICTURE.height;
    const g = cv.getContext('2d');
    if (!g) return false;
    const k = MEMBER_POSTER_PICTURE.width / MEMBER_POSTER_SIZE.width;
    g.scale(k, k);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';

    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, 794, 1123);
    g.fillStyle = ORANGE;
    g.fillRect(0, 0, 794, 560);

    // Header: logo + gym name + tagline.
    let tx = 52;
    if (o.brand?.logoUrl && logo) {
      g.fillStyle = o.brand.bg ?? STEEL;
      roundRect(g, 52, 46, 72, 72, 16);
      const r = Math.min(60 / logo.naturalWidth, 60 / logo.naturalHeight);
      const lw = logo.naturalWidth * r;
      const lh = logo.naturalHeight * r;
      g.drawImage(logo, 52 + (72 - lw) / 2, 46 + (72 - lh) / 2, lw, lh);
      tx = 52 + 72 + 16;
    }
    const ns = nameSize(w.gymName);
    g.fillStyle = STEEL;
    g.font = `800 ${ns}px Sora, system-ui, sans-serif`;
    const nameW = 400 - (tx - 52);
    const nameOneLine = g.measureText(w.gymName).width <= nameW;
    const nameTop = nameOneLine ? 82 - ns * 0.55 : 82 - ns * 1.1;
    const nameEnd = wrapLeft(g, w.gymName, tx, nameTop + ns * 0.85, nameW, ns * 1.1, 2);
    g.font = '700 18px Manrope, system-ui, sans-serif';
    g.fillText(w.tagline, tx, nameEnd + 24);

    // Headline and sub line.
    g.font = '800 78px Sora, system-ui, sans-serif';
    const hl = wrapLeft(g, w.headline, 52, 148 + 66, 440, 76.4);
    g.font = '700 23px Manrope, system-ui, sans-serif';
    wrapLeft(g, w.sub, 52, hl + 18 + 40, 330, 31);

    // Phone and watch.
    if (devices) g.drawImage(devices, 348, 91, 446, 662);

    // QR column.
    const colX = 52;
    const colW = 286 + 16 + 10;
    g.fillStyle = STEEL;
    g.textAlign = 'center';
    g.font = '800 28px Sora, system-ui, sans-serif';
    g.fillText(w.scan, colX + colW / 2, 600 + 28);
    g.strokeStyle = ORANGE;
    g.lineWidth = 5;
    const bx = colX + 2.5;
    const by = 642 + 2.5;
    const bs = colW - 5;
    g.beginPath();
    if (typeof g.roundRect === 'function') g.roundRect(bx, by, bs, bs, 22);
    else g.rect(bx, by, bs, bs);
    g.stroke();
    const qr = qrcode(0, 'M');
    qr.addData(o.link);
    qr.make();
    const n = qr.getModuleCount();
    const cell = 286 / (n + 8);
    const qx = colX + 5 + 8 + 4 * cell;
    const qy = 642 + 5 + 8 + 4 * cell;
    g.fillStyle = '#000000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(qx + c * cell, qy + r * cell, cell + 0.4, cell + 0.4);
    g.fillStyle = GREY;
    g.font = '700 18px Manrope, system-ui, sans-serif';
    g.fillText(w.steps, colX + colW / 2, 642 + colW + 12 + 18);
    g.textAlign = 'left';

    // Reasons to scan.
    const lx = colX + colW + 26;
    let ly = 600 + (w.perks.length > 4 ? 78 : 96);
    for (const p of w.perks) {
      g.strokeStyle = SLAG;
      g.lineWidth = 3.25;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(lx + 4.3, ly + 13.5);
      g.lineTo(lx + 9.75, ly + 18.9);
      g.lineTo(lx + 21.7, ly + 7);
      g.stroke();
      g.fillStyle = STEEL;
      g.font = '800 22px Manrope, system-ui, sans-serif';
      g.fillText(p, lx + 38, ly + 21);
      ly += 26.4 + 20;
    }
    const sy = ly - 20 + 26;
    g.fillStyle = LINE;
    g.fillRect(lx, sy, 794 - 52 - lx, 2);
    g.font = '800 17px Manrope, system-ui, sans-serif';
    g.fillStyle = SLAG;
    g.fillText(w.soonLabel, lx, sy + 18 + 17);
    const sl = g.measureText(`${w.soonLabel} `).width;
    g.font = '700 17px Manrope, system-ui, sans-serif';
    g.fillStyle = GREY;
    g.fillText(w.soon, lx + sl, sy + 18 + 17);

    // Footer.
    const fy = 1123 - 34 - 16 - 2 - 50;
    g.fillStyle = LINE;
    g.fillRect(52, fy, 794 - 104, 2);
    g.font = '400 17px Manrope, system-ui, sans-serif';
    g.fillStyle = GREY;
    const a = 'Or type gym code ';
    g.fillText(a, 52, fy + 18 + 17);
    let fx = 52 + g.measureText(a).width;
    g.font = '700 17px Manrope, system-ui, sans-serif';
    g.fillStyle = STEEL;
    g.fillText(w.code, fx, fy + 18 + 17);
    fx += g.measureText(w.code).width;
    g.font = '400 17px Manrope, system-ui, sans-serif';
    g.fillStyle = GREY;
    g.fillText(' in the MettleUp app.', fx, fy + 18 + 17);
    g.fillText(w.linkShown, 52, fy + 18 + 17 + 24.6);
    if (wordmark) {
      const wh = 28;
      const ww = (wordmark.naturalWidth / wordmark.naturalHeight) * wh || 117;
      g.drawImage(wordmark, 794 - 52 - ww, fy + 16, ww, wh);
    }
    g.textAlign = 'right';
    g.font = '800 16px Manrope, system-ui, sans-serif';
    g.fillStyle = STEEL;
    g.fillText(w.site, 794 - 52, fy + 16 + 28 + 6 + 16);
    g.textAlign = 'left';

    const url = cv.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = w.file;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch (e) {
    console.warn('member poster picture failed', e);
    return false;
  }
}
