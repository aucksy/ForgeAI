/**
 * F201: /assistant, the AI Assistant on its own page: full screen on a phone (the floating button opens it), and a
 * plain page on a computer (the menu's "AI Assistant" under Today). Owner only (permissions.ts). When the gym's
 * server has no credits part (supabase 0071), or when the panel worker says the assistant is off, the page is not
 * there: the address goes back to Today.
 * R-1420: its menu row stands there before the server's answer, so the page says "Loading…" until it comes, and has "Try
 * again" when the credits could not be read.
 */
import { useCallback } from 'react';

import { AssistantHome } from '../../assistant/ui/AssistantHome';
import { refreshAssistantWallet, useAssistant } from '../../assistant/useAssistant';
import { t } from '../../lang/lang';
import { OnTheWay } from '../OnTheWay';
import { Redirect } from '../router';

export function AssistantScreen() {
  const { on, key, wallet, waiting, failed } = useAssistant();
  const ask = useCallback(() => refreshAssistantWallet(key), [key]);
  if (waiting || failed) return <OnTheWay title={t('AI Assistant')} notHere={t('The AI Assistant did not load')} ask={ask} testId="assistant-try-again" />;
  if (!on || !key || !wallet) return <Redirect to="/" />;
  return <AssistantHome assistKey={key} wallet={wallet} />;
}
