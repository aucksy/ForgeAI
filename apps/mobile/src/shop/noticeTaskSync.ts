/**
 * Gym notices that pop up on the phone: keeps the background job (noticeTask.ts) registered while
 * the phone is in a gym and "Messages from my gym" or (R-763) "Reminders from my gym" is on, and
 * unregistered when the member leaves, the gym lets the phone go, the data is erased or both
 * switches go off. What was alerted is forgotten whenever messages are off. Started once from the root layout; every join, leave and erase moves the gym link,
 * so watching the link covers them all. Quiet on every failure.
 */
import { Platform } from 'react-native';

import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

import { useGymShop } from './gymStore';
import { iphoneGymAlertsOn } from './iphoneGymAlerts';
import { NOTICE_TASK_MINUTES, noticeTaskWanted } from './noticeAlerts';

let chain: Promise<unknown> = Promise.resolve();

/** Register or unregister the job to match the phone now. Never rejects. */
export function syncNoticeTask(): Promise<void> {
  const run = chain.then(async () => {
    if (Platform.OS !== 'android') return;
    const BackgroundTask = await import('expo-background-task');
    // The entry file (index.js) loads noticeTask; asking for it here makes sure it is defined.
    const { NOTICE_TASK } = await import('./noticeTask');
    const prefs = usePhonePrefs.getState();
    const wanted = noticeTaskWanted(useGymShop.getState().link != null, prefs.gymMessagesOn, prefs.gymRemindersOn);
    if (wanted) await BackgroundTask.registerTaskAsync(NOTICE_TASK, { minimumInterval: NOTICE_TASK_MINUTES });
    else await BackgroundTask.unregisterTaskAsync(NOTICE_TASK);
    // R-763: the job can run for the reminders alone; messages stay off then.
    if (wanted && prefs.gymMessagesOn) return;
    // The next time it is on (or a gym is joined) starts with a first look: no flood of old notices.
    const { forgetNoticeAlerts } = await import('./noticeAlertsRun');
    await forgetNoticeAlerts();
  });
  chain = run.catch(() => undefined);
  return run.catch((e: unknown) => console.warn('[ForgeErr] gym notices: the background job', e));
}

// No time limit here (0.59.0 review): acting on the empty defaults of a slow load would read as "no
// gym", switch the job off and forget what was already shown. The root layout can wait for the real load.
function whenRead(p: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void }): Promise<void> {
  if (p.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const unsub = p.onFinishHydration(() => {
      unsub();
      resolve();
    });
  });
}

/** Root layout, once. */
export function startNoticeTaskSync(): void {
  const android = Platform.OS === 'android';
  // F444 R2: the iPhone keeps its push address in step with the link and the switch too (saved, and removed when the
  // switch goes off or the member leaves); the 15-minute background check stays Android-only.
  // Only while the switch for gym pop-ups on iPhone is on (iphoneGymAlerts.ts).
  if (!android && !(Platform.OS === 'ios' && iphoneGymAlertsOn())) return;
  void Promise.all([whenRead(useGymShop.persist), whenRead(usePhonePrefs.persist)]).then(() => {
    // R-153 step 2: the push address follows the same link and switch (pushToken.ts); step 1 stays the fallback.
    void import('./pushToken').then((m) => m.startPushTokenSync()).catch((e: unknown) => console.warn('[ForgeErr] gym push: start', e));
    if (!android) return;
    void syncNoticeTask();
    useGymShop.subscribe((s, prev) => {
      if (s.link?.memberKey === prev.link?.memberKey) return;
      void syncNoticeTask();
      // Just joined: take a first look now (remembers what is there, shows nothing), not 15 minutes on.
      if (s.link) void import('./gymActions').then((m) => m.refreshInbox()).catch(() => undefined);
    });
    usePhonePrefs.subscribe((s, prev) => {
      if (s.gymMessagesOn !== prev.gymMessagesOn || s.gymRemindersOn !== prev.gymRemindersOn) void syncNoticeTask();
    });
  });
}
