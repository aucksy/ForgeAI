/**
 * R-1212 (panel part of R-1334): Hindi help videos for new members, on "Help and feedback". The desk watches one on YouTube or
 * sends its link from the gym's own WhatsApp. No link yet, or no answer: no card. Words and links: logic/helpVideos.ts.
 */
import { useEffect, useState, type CSSProperties } from 'react';

import { t } from '../lang/lang';
import { loadHelpVideos, videoShareHref, type HelpVideo } from '../logic/helpVideos';
import { Icon } from './icons';
import { Card, TOUCH, color, font, radius, space } from './kit';

export function HelpVideosCard() {
  const [videos, setVideos] = useState<HelpVideo[]>([]);

  useEffect(() => {
    let here = true;
    let answered = false;
    const ask = async () => {
      if (answered) return;
      const got = await loadHelpVideos();
      if (!here || got === null) return;
      answered = true;
      setVideos(got);
    };
    void ask();
    const again = () => void ask();
    window.addEventListener('online', again);
    return () => {
      here = false;
      window.removeEventListener('online', again);
    };
  }, []);

  if (videos.length === 0) return null;
  const one = videos.length === 1;
  const watch = t('Watch on YouTube');
  const send = t('Send to a member on WhatsApp');
  return (
    <section data-testid="help-videos" aria-labelledby="help-videos-title" style={{ marginTop: space.lg }}>
      <Card>
        <h2 id="help-videos-title" style={{ margin: 0, fontFamily: font.display, fontSize: 18, color: color.ink }}>{one ? t('Hindi video for new members') : t('Hindi videos for new members')}</h2>
        <p style={{ ...words(15, color.inkSecondary), marginTop: space.sm }}>
          {one ? t('Watch the video yourself, or send it to a member who needs help.') : t('Watch a video yourself, or send it to a member who needs help.')}
        </p>
        {videos.map((v) => {
          const line = t(v.line);
          return (
            <div key={v.key} style={{ marginTop: space.md, paddingTop: space.md, borderTop: `1px solid ${color.border}` }}>
              <h3 lang="hi" style={words(16, color.ink, 700)}>{v.hindi}</h3>
              <p style={words(14, color.inkSecondary)}>{line}</p>
              <div style={{ marginTop: space.md, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: space.sm }}>
                <a href={v.url} target="_blank" rel="noopener noreferrer" aria-label={`${watch}: ${line}`} data-testid={`help-video-watch-${v.key}`} style={pill}>
                  <Icon name="play" size={18} />
                  {watch}
                </a>
                <a href={videoShareHref(v)} target="_blank" rel="noopener noreferrer" aria-label={`${send}: ${line}`} data-testid={`help-video-send-${v.key}`} style={pill}>
                  <Icon name="whatsapp" size={18} />
                  {send}
                </a>
              </div>
            </div>
          );
        })}
      </Card>
    </section>
  );
}

const words = (size: number, c: string, weight = 400): CSSProperties => ({ margin: 0, fontFamily: font.body, fontSize: size, lineHeight: 1.5, color: c, fontWeight: weight });

const pill: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: space.sm,
  minHeight: TOUCH,
  boxSizing: 'border-box',
  padding: '0 16px',
  borderRadius: radius.pill,
  border: `1px solid ${color.borderStrong}`,
  color: color.ink,
  fontFamily: font.body,
  fontSize: 14,
  fontWeight: 700,
  textDecoration: 'none',
};
