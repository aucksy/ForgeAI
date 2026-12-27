/**
 * F201: everything the assistant's answers and drafts read (answer.ts AnswerData, plan.ts PlanData), from the
 * panel's own store, plus the two lists only the server has: the gym's app members (who gets a message in the
 * app) and the messages sent so far (the daily and weekly limits). Those two load when the assistant opens.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useCan, useRole } from '../../auth/AuthProvider';
import { appPhones } from '../../logic/audience';
import * as shopApi from '../../shop/api';
import { useAutoWish } from '../../shop/birthdayAuto';
import type { AppMember } from '../../shop/logic';
import { MESSAGES_CHANGED, type SentMessage } from '../../shop/messages';
import { useShop } from '../../shop/ShopProvider';
import { useCrm } from '../../store';
import { useMessageLang } from '../../ui/MessageLanguage';
import type { PlanData } from '../plan';

export interface AssistantData {
  data: PlanData;
  /** Load the app members and sent messages again (after a message is sent). */
  reload: () => Promise<void>;
}

export function useAssistantData(key: string | null): AssistantData {
  const { snapshot, memberViews, allMemberViews, today } = useCrm();
  const { now, orders, ordersLoaded, cloud } = useShop();
  const role = useRole();
  const seeTotals = useCan()('seeTotals');
  const [gymLang] = useMessageLang();
  const autoWish = useAutoWish();
  const [appMembers, setAppMembers] = useState<AppMember[] | null>(null);
  const [sent, setSent] = useState<SentMessage[] | null>(null);

  const reload = useCallback(async () => {
    if (!key) return;
    try {
      const [people, list] = await Promise.all([shopApi.listAppMembers(key), shopApi.listMessages(key)]);
      setAppMembers(people);
      setSent(list);
    } catch (e) {
      // Offline: answers still work; a message card says the app list could not load.
      console.warn('[assistant] the app members or sent messages could not load', e);
    }
  }, [key]);

  useEffect(() => {
    void reload();
    // R-1253: a message cancelled on the Messages page beside the side panel: its card must know.
    const again = () => void reload();
    window.addEventListener(MESSAGES_CHANGED, again);
    return () => window.removeEventListener(MESSAGES_CHANGED, again);
  }, [reload]);

  const data = useMemo<PlanData>(
    () => ({
      snapshot,
      views: memberViews,
      allViews: allMemberViews,
      today,
      now,
      appPhones: appMembers ? appPhones(appMembers) : null,
      seeTotals,
      autoWish,
      role,
      sent,
      appMembers,
      gymLang,
      // R-1207, line 37: the profit counts the shop. A gym with no shop server has no orders to wait for.
      shopOrders: orders,
      shopOrdersKnown: cloud === null || ordersLoaded,
    }),
    [snapshot, memberViews, allMemberViews, today, now, appMembers, seeTotals, autoWish, role, sent, gymLang, orders, ordersLoaded, cloud],
  );
  return { data, reload };
}
