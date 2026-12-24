/**
 * R-1202 (openspec desk-small-truths, D8): the pages that say what members see also say how many members have joined the
 * gym in the MettleUp app, so an owner with nobody in the app knows that nobody sees it yet.
 */
import { t } from '../lang/lang';

/** The most people one read of the list gives. */
const MOST = 1000;

/** `count` null: the list is not known (loading, no answer, not online): no line. `get`: members get it as a reminder. PURE. */
export function appReachWords(count: number | null, get = false): string | null {
  if (count === null) return null;
  if (count === 0) return t('Nobody has joined your gym in the MettleUp app yet, so nobody sees this now. Open “Invite members” (on a phone, under More).');
  const joined =
    count === 1
      ? t('1 member has joined your gym in the MettleUp app.')
      : t('{n} members have joined your gym in the MettleUp app.', { n: count >= MOST ? t('1,000 or more') : count });
  return `${joined} ${get ? t('They get these if reminders are on in their app.') : t('They can see this.')}`;
}
