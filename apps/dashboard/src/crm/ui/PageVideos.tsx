/**
 * F685: the play button beside a page title, and the short list of Hindi videos it opens. One provider around the pages
 * (CrmApp) gives the button to the shared title bar (kit PageHeader), so no page knows about it. Rules: logic/pageVideos.ts.
 */
import { useState, type CSSProperties, type ReactNode } from 'react';

import { useRole } from '../auth/AuthProvider';
import { getLang, t } from '../lang/lang';
import { lengthWords, pageKey, usePageVideos, videosFor, type PageVideo } from '../logic/pageVideos';
import { PageHelpContext, Sheet, TOUCH, color, font, radius, space, useMediaQuery } from './kit';
import { useOffline } from './offlineContext';
import { navigate, useRoute } from './router';

const ROUND = 32;

export function PageVideosProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const { path } = useRoute();
  const role = useRole();
  const videos = videosFor(path, role, usePageVideos(enabled, path));
  // The page the list was opened on: on another page it is closed.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path && videos.length > 0;
  if (openOn !== null && openOn !== path) setOpenOn(null);
  return (
    <>
      <PageHelpContext.Provider value={videos.length > 0 ? <PageVideosButton one={videos.length === 1} onOpen={() => setOpenOn(path)} /> : null}>{children}</PageHelpContext.Provider>
      {open && <PageVideosSheet videos={videos} all={pageKey(path) !== '/feedback'} onClose={() => setOpenOn(null)} />}
    </>
  );
}

function PageVideosButton({ one, onOpen }: { one: boolean; onOpen: () => void }) {
  // The words only where the title bar has room for them beside its buttons.
  const round = useMediaQuery('(max-width: 1279px)');
  const words = one ? t('Help video') : t('Help videos');
  return (
    <button
      type="button"
      data-testid="page-videos"
      aria-label={words}
      aria-haspopup="dialog"
      onClick={onOpen}
      style={{
        appearance: 'none',
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: TOUCH,
        height: TOUCH,
        padding: 0,
        // The touch area is larger than the title's line; it must not make the title bar higher or move the page.
        margin: round ? '-8px -6px' : '-8px 0 -8px 4px',
      }}
    >
      <span style={{ ...mark, width: round ? ROUND : undefined, padding: round ? 0 : '0 14px 0 11px' }}>
        <Triangle size={round ? 15 : 13} nudge={round ? 1.5 : 0} />
        {!round && words}
      </span>
    </button>
  );
}

function PageVideosSheet({ videos, all, onClose }: { videos: readonly PageVideo[]; all: boolean; onClose: () => void }) {
  const { offline } = useOffline();
  const one = videos.length === 1;
  const away = offline || (typeof navigator !== 'undefined' && navigator.onLine === false);
  return (
    <Sheet title={one ? t('Help video for this page') : t('Help videos for this page')} onClose={onClose}>
      <div data-testid="page-videos-list">
        <p style={small}>
          {away
            ? t('You are offline. Connect to the internet to watch a video.')
            : one
              ? t('The video is in Hindi and opens on YouTube.')
              : t('The videos are in Hindi and open on YouTube.')}
        </p>
        <div style={{ display: 'grid', gap: space.md, margin: `${space.lg}px 0` }}>
          {videos.map((v) => (
            <PageVideoRow key={v.key} video={v} />
          ))}
        </div>
        <p style={small}>{t('Video not opening? Your Wi-Fi may block YouTube. Try mobile data.')}</p>
        {all && (
          <button type="button" data-testid="page-videos-all" onClick={() => navigate('/feedback/videos')} style={link}>
            {t('See all help videos')}
          </button>
        )}
      </div>
    </Sheet>
  );
}

export function PageVideoRow({ video }: { video: PageVideo }) {
  const line = getLang() === 'hinglish' ? video.hinglish : video.line;
  return (
    <a href={video.url} target="_blank" rel="noopener noreferrer" aria-label={t('Watch on YouTube: {line}', { line })} data-testid={`page-video-${video.key}`} style={row}>
      <span style={{ ...mark, width: 40, height: 40, padding: 0, flexShrink: 0 }}>
        <Triangle size={18} nudge={2} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span lang="hi" style={{ display: 'block', fontSize: 16, lineHeight: 1.45, fontWeight: 700, color: color.ink }}>{video.hindi}</span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 14, lineHeight: 1.45, color: color.inkSecondary }}>{line}</span>
      </span>
      <span style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums', color: color.inkSecondary, flexShrink: 0 }}>{lengthWords(video.secs)}</span>
    </a>
  );
}

/** A filled play sign. `nudge`: in a circle its weight is at the left, so it moves a little to the right. */
function Triangle({ size, nudge = 0 }: { size: number; nudge?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ display: 'block', marginLeft: nudge, flexShrink: 0 }}>
      <path d="M3.5 2.6v10.8a1 1 0 0 0 1.5.87l9-5.4a1 1 0 0 0 0-1.74l-9-5.4a1 1 0 0 0-1.5.87Z" fill="currentColor" />
    </svg>
  );
}

const mark: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  height: ROUND,
  boxSizing: 'border-box',
  borderRadius: radius.pill,
  border: `1px solid ${color.accent}`,
  background: color.accentSoft,
  color: color.accentBright,
  fontFamily: font.body,
  fontSize: 13,
  fontWeight: 700,
  whiteSpace: 'nowrap',
};

const row: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: space.md,
  minHeight: 64,
  boxSizing: 'border-box',
  padding: `${space.md}px`,
  borderRadius: radius.lg,
  border: `1px solid ${color.border}`,
  background: color.surface,
  fontFamily: font.body,
  textDecoration: 'none',
};

const small: CSSProperties = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.5, color: color.inkSecondary };

const link: CSSProperties = {
  appearance: 'none',
  background: 'transparent',
  border: 'none',
  padding: 0,
  minHeight: TOUCH,
  cursor: 'pointer',
  fontFamily: font.body,
  fontSize: 14,
  fontWeight: 700,
  color: color.accentBright,
};
