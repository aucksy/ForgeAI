/** R-1392: the member's own app sends the same message by itself (logic/appSends.ts), so the desk reads it before the tap. */
import { t } from '../lang/lang';
import { APP_SENDS_WORDS } from '../logic/appSends';
import { color, font, space } from './kit';

export function AppSendsLine({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p data-testid="app-sends-too" style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 14, fontWeight: 400, color: color.inkSecondary }}>
      {t(APP_SENDS_WORDS.line)}
    </p>
  );
}
