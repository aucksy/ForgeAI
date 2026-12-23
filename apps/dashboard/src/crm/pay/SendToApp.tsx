/**
 * R-1186: "Send to their app" in the "Pay online" box: the button, the line under it, and the "Sent" line.
 *
 * It promises only what is true. The app list says if the request can reach this member (logic/appReach.ts):
 *  - 'no': the button is grey, a line says so and what to do, and nothing goes to the server.
 *  - 'yes': the member sees it under My membership.
 *  - 'maybe' (the list is still loading or could not be read): the button works, and the words after it say "If".
 * The box keeps what was true at the tap (`sent`), so the words do not change when the list is read again.
 * Only on the screen when a request can be sent, because it reads the app list (at once, then every minute).
 */
import { t } from '../lang/lang';
import { appReach, type AppReach } from '../logic/appReach';
import { greetingName } from '../logic/whatsapp';
import { useAppMembers } from '../shop/AppMembers';
import { useCrm } from '../store';
import { Button, color, font } from '../ui/kit';

export type SentReach = Exclude<AppReach, 'no'>;

export function SendToApp({
  memberId,
  memberName,
  busy,
  sent,
  onSend,
}: {
  memberId?: string;
  /** Only used when the member is not in the records. */
  memberName?: string;
  busy: boolean;
  /** What was true at the tap; null = nothing was sent yet. */
  sent: SentReach | null;
  onSend: (reach: SentReach) => void;
}) {
  const { snapshot, memberViews } = useCrm();
  const { members: appMembers } = useAppMembers();
  const reach = appReach(memberId, memberViews, appMembers);
  const fullName = snapshot.members.find((m) => m.id === memberId)?.fullName ?? memberName;
  // The name stands in the middle of these lines, so the Hinglish words for no name start small: "yeh member".
  const name = greetingName(fullName) || t('This member').replace(/^(Yeh|This) /, (w) => w.toLowerCase());

  if (sent) {
    return (
      <p data-testid="send-to-app-sent" style={{ ...lineStyle, color: color.goodText }}>
        {sent === 'yes'
          ? t('Sent. They see it under My membership in the MettleUp app. Tap Save payment when the money shows.')
          : t('Sent. If {name} has the MettleUp app, they see it under My membership. Tap Save payment when the money shows.', { name })}
      </p>
    );
  }
  return (
    <>
      <Button
        variant="quiet"
        disabled={busy || reach === 'no'}
        needsInternet
        data-testid="send-to-app"
        onClick={() => {
          if (reach !== 'no') onSend(reach);
        }}
      >
        {t('Send to their app')}
      </Button>
      {reach === 'no' && (
        <p data-testid="send-to-app-why" style={{ ...lineStyle, color: color.inkMuted }}>
          {t('This cannot reach {name} in the MettleUp app. Show the UPI QR, or take the payment here.', { name })}
        </p>
      )}
    </>
  );
}

/** A full line of its own inside the row of buttons. */
const lineStyle = { margin: 0, flexBasis: '100%', fontFamily: font.body, fontSize: 13 } as const;
