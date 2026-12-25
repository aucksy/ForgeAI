/**
 * R-1202 (openspec desk-small-truths, D8): the pages that say what members see also say how many members have joined the
 * gym in the MettleUp app, so an owner with nobody in the app knows that nobody sees it yet.
 */
import { t } from '../lang/lang';

/** The most people one read of the list gives. */
const MOST = 1000;

/** `count` null: the list is not known (loading, no answer, not online): no line. `get`: members get it as a reminder. `saved` false: not saved yet. `plans` (R-1207): only those a plan is sent to see it, so the count stands alone. PURE. */
export function appReachWords(count: number | null, get = false, saved = true, plans = false): string | null {
  if (count === null) return null;
  if (count === 0) {
    return get
      ? t('Nobody has joined your gym in the MettleUp app yet, so nobody gets these now. To bring members in, open “Invite members” (on a phone, it is under More).')
      : t('Nobody has joined your gym in the MettleUp app yet, so nobody sees this now. To bring members in, open “Invite members” (on a phone, it is under More).');
  }
  const joined =
    count === 1
      ? t('1 member has joined your gym in the MettleUp app.')
      : t('{n} members have joined your gym in the MettleUp app.', { n: count >= MOST ? t('1,000 or more') : count });
  if (plans) return joined;
  return `${joined} ${get ? t('They get these if reminders are on in their app.') : saved ? t('They can see this.') : t('They will see this after you save.')}`;
}
