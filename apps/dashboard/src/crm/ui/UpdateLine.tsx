/**
 * R-1202 (openspec desk-small-truths, D1): the line at the top of an open tab after we updated the panel, and its button.
 * It never reloads by itself. The button asks first when words on this page would be lost, and loads the page only when
 * our site answers, so a tap without internet never leaves the desk with an empty page.
 */
import { useEffect, useState } from 'react';

import { t } from '../lang/lang';
import { UPDATE_WORDS, checkForUpdate, startUpdateCheck, useUpdateWaits } from '../logic/panelUpdate';
import { bar } from '../move/MoveBanner';
import { formHasWork } from './alertTaps';
import { Button, color, font } from './kit';
import { noteTyped, useWorkRuns, workWaits } from './unsavedWork';

/** The button, also used where a part of the page did not load. Grey while an import is being saved. */
export function ReloadButton() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const runs = useWorkRuns();

  const reload = async () => {
    if ((formHasWork() || workWaits()) && !window.confirm(t(UPDATE_WORDS.ask))) return;
    setBusy(true);
    setFailed(false);
    if ((await checkForUpdate(true)) === 'unknown') {
      setBusy(false);
      setFailed(true);
      return;
    }
    window.location.reload();
  };

  return (
    <div>
      <Button variant="ghost" disabled={busy || runs} onClick={reload} data-testid="update-reload">
        {busy ? t('Loading…') : t(UPDATE_WORDS.reload)}
      </Button>
      {failed && (
        <p role="alert" style={{ margin: '6px 0 0', fontFamily: font.body, fontSize: 13, color: color.criticalText }}>
          {t(UPDATE_WORDS.failed)}
        </p>
      )}
    </div>
  );
}

export function UpdateLine() {
  const waits = useUpdateWaits();
  useEffect(() => {
    document.addEventListener('input', noteTyped, true);
    const stop = startUpdateCheck();
    return () => {
      document.removeEventListener('input', noteTyped, true);
      stop();
    };
  }, []);
  if (!waits) return null;
  return (
    // zIndex auto: an open form (50) covers this line; the bar about the new address (60) stays above everything.
    <div role="status" className="no-print" data-testid="update-line" style={{ ...bar, zIndex: 'auto' }}>
      <span style={{ flex: '1 1 260px', minWidth: 0 }}>{t(UPDATE_WORDS.line)}</span>
      <ReloadButton />
    </div>
  );
}
