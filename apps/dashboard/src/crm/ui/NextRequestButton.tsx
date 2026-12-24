/**
 * R-1189 (design D5): "Next request: Asha (3 asked today)", under the receipt button of the Saved screen and in the note of a
 * member who was saved with no plan (JoinedNote.tsx). Not drawn when nobody else asked today. The tap opens Today at that
 * person: RequestLander reads fresh records first, so somebody whom another desk finished shows "already finished".
 */
import { t } from '../lang/lang';
import { nextRequest, nextRequestLine } from '../logic/nextRequest';
import { useCrm } from '../store';
import { Button } from './kit';
import { askRow } from './openRequest';
import { navigate } from './router';

export function NextRequestButton() {
  const { snapshot, today } = useCrm();
  const next = nextRequest(snapshot.enquiries, today);
  if (!next) return null;
  const line = nextRequestLine(next);
  return (
    <Button
      variant="ghost"
      full
      wrap
      data-testid="next-request"
      onClick={() => {
        navigate('/');
        askRow(next.kind, next.id);
      }}
    >
      {t(line.words, line.values)}
    </Button>
  );
}
