/**
 * F685: every help video about the admin app's own pages, on "Help and feedback", each one once under the name of its page.
 * `/feedback/videos` ("See all help videos") opens the page AT this card, with the videos open.
 * No video, or no answer yet: no card. The button beside a page title and the rows: ui/PageVideos.tsx; rules: logic/pageVideos.ts.
 */
import { useEffect, useRef, useState } from 'react';

import { useRole } from '../auth/AuthProvider';
import { useDemo } from '../demo/demoMode';
import { t } from '../lang/lang';
import { allVideosFor, usePageVideos } from '../logic/pageVideos';
import { Button, Card, color, font, space } from './kit';
import { landOn } from './landOn';
import { PageVideoRow } from './PageVideos';

/** So few stand open at once: a button that opens three rows helps nobody. */
const FEW = 3;

export function AllVideosCard({ show = false }: { show?: boolean }) {
  const role = useRole();
  const groups = allVideosFor(role, usePageVideos(!useDemo(), '/feedback'));
  const [open, setOpen] = useState(false);
  const n = groups.reduce((sum, g) => sum + g.videos.length, 0);
  const box = useRef<HTMLElement>(null);
  const has = n > 0;
  useEffect(() => {
    if (!show || !has || !box.current) return undefined;
    setOpen(true);
    return landOn(box.current, null);
  }, [show, has]);
  if (!has) return null;
  const few = n <= FEW;
  return (
    <section ref={box} data-testid="all-videos" aria-labelledby="all-videos-title" style={{ marginTop: space.lg }}>
      <Card>
        <h2 id="all-videos-title" style={{ margin: 0, fontFamily: font.display, fontSize: 18, color: color.ink }}>{t('Help videos for the admin app')}</h2>
        <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 15, lineHeight: 1.5, color: color.inkSecondary }}>{t('Short Hindi videos show you how to use the pages.')}</p>
        {!few && (
          <div style={{ marginTop: space.md }}>
            <Button variant="ghost" data-testid="all-videos-show" onClick={() => setOpen(!open)}>
              {open ? t('Hide the videos') : t('Show all {n} videos', { n })}
            </Button>
          </div>
        )}
        {(few || open) &&
          groups.map((g) => (
            <div key={g.name} style={{ marginTop: space.lg }}>
              <h3 style={{ margin: 0, fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.inkSecondary }}>{t(g.name)}</h3>
              <div style={{ display: 'grid', gap: space.sm, marginTop: space.sm }}>
                {g.videos.map((v) => (
                  <PageVideoRow key={v.key} video={v} />
                ))}
              </div>
            </div>
          ))}
      </Card>
    </section>
  );
}
