/**
 * R-1420: a page that is open before its answer is here (its menu row stands in its place from the first moment). It asks
 * once more, says "Loading…", and when nothing comes it says so and has "Try again". When the answer comes, the page above
 * takes this part away.
 */
import { useEffect, useState } from 'react';

import { t } from '../lang/lang';
import { Button, EmptyState, PageHeader, color, font } from './kit';

export function OnTheWay({ title, notHere, ask, testId }: { title: string; notHere: string; ask: () => Promise<void>; testId: string }) {
  const [round, setRound] = useState(0);
  const [endedRound, setEndedRound] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void ask().finally(() => {
      if (live) setEndedRound(round);
    });
    return () => {
      live = false;
    };
  }, [ask, round]);
  return (
    <>
      <PageHeader title={title} />
      {endedRound === round ? (
        <EmptyState
          title={notHere}
          body={t('Check the internet, then try again.')}
          action={<Button data-testid={testId} onClick={() => setRound(round + 1)}>{t('Try again')}</Button>}
        />
      ) : (
        <p role="status" style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
          {t('Loading…')}
        </p>
      )}
    </>
  );
}
