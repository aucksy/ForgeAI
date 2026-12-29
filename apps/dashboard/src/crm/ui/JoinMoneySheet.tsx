/**
 * R-1360: the one question before "Make member" and "Add as member" for a person who joined online, when their money is not
 * clear: nobody could check (`unsure`), they paid online and the desk is in Enquiries (`paid`), or they say that they paid
 * by UPI (`says`). It never blocks: "Make member" always goes on, because the person stands at the desk.
 */
import { t } from '../lang/lang';
import { JOIN_MONEY_WORDS } from '../logic/joinPay';
import { Button, Sheet, color, font, space } from './kit';

export type JoinMoneySheetKind = 'unsure' | 'paid' | 'says';

export function JoinMoneySheet({
  name,
  kind,
  checking,
  again,
  onAgain,
  onToday,
  onGo,
  onClose,
}: {
  name: string;
  kind: JoinMoneySheetKind;
  /** "Check again" runs. */
  checking: boolean;
  /** "Check again" had no answer too. */
  again: boolean;
  onAgain: () => void;
  onToday: () => void;
  onGo: () => void;
  onClose: () => void;
}) {
  const go = (
    <Button wrap variant={kind === 'says' ? 'primary' : 'ghost'} disabled={checking} needsInternet onClick={onGo} data-testid="join-money-go">
      {t('Make member')}
    </Button>
  );
  const text = kind === 'paid' ? JOIN_MONEY_WORDS.paid : kind === 'says' ? JOIN_MONEY_WORDS.says : again ? JOIN_MONEY_WORDS.askAgain : JOIN_MONEY_WORDS.ask;
  return (
    <Sheet
      title={t(kind === 'paid' ? JOIN_MONEY_WORDS.paidTitle : JOIN_MONEY_WORDS.askTitle, { name })}
      onClose={onClose}
      footer={
        <>
          {kind === 'says' ? (
            <Button variant="ghost" onClick={onClose} data-testid="join-money-not-now">
              {t('Not now')}
            </Button>
          ) : (
            go
          )}
          {kind === 'unsure' ? (
            <Button wrap disabled={checking} needsInternet onClick={onAgain} data-testid="join-money-again">
              {checking ? t('Checking…') : t('Check again')}
            </Button>
          ) : null}
          {kind === 'paid' ? (
            <Button wrap onClick={onToday} data-testid="join-money-today">
              {t(JOIN_MONEY_WORDS.openToday)}
            </Button>
          ) : null}
          {kind === 'says' ? go : null}
        </>
      }
    >
      <p role="status" data-testid="join-money-sheet" style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 14, lineHeight: '21px', color: color.ink, overflowWrap: 'anywhere' }}>
        {t(text, { name })}
      </p>
    </Sheet>
  );
}
