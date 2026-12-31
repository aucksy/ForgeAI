/**
 * The gym's settings (Release A, docs/ux/MEMBER-APP-MAP.md §3.3, A4 and A10). Each lives in ONE place:
 *  - `JoinedGymRows`: Settings → Your gym, with a gym: "Gym logo on my home screen" (when the gym has a
 *    logo; OWNER-INBOX #11, the gym's logo as a shortcut that opens ForgeAI) and "Leave <gym>" (Leave
 *    says what is still open and cancels open orders first, UAT U-G1). The Gym tab no longer has a
 *    Leave at its foot, and My membership lives on the Gym tab only.
 *  - `GymRemindersSwitch`: "Reminders from my gym" (R-86), on the one Reminders page beside the
 *    workout reminders, no longer away on the gym's page.
 */
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking } from 'react-native';

import { AlertKindRow } from '@/components/settings/AlertKindRow';
import { ToggleRow } from '@/components/settings/SettingRow';
import { LinkRow } from '@/components/stats/parts';
import { GlassCard } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { onIphone } from '@/lib/onIphone';
import { gymRemindersCaption } from '@/shop/autoReminders';
import { BOARD_WORDS } from '@/shop/boardWords';
import { cancelGymReminders, refreshGymReminders } from '@/shop/gymReminders';
import { GYM_ICON_WORDS } from '@/shop/gymIconWords';
import { addGymShortcut, canAddGymShortcut, confirmPinAsked, gymShortcutWords, markShortcutOffered } from '@/shop/gymShortcut';
import { gymSeesSub } from '@/shop/gymSeesParts';
import { askAndLeaveGym } from '@/shop/leaveFlow';
import type { GymLink } from '@/shop/types';
import { NOTICE_ASK_SUB, NOTICE_ASK_TITLE, NOTICE_BLOCKED_SUB, NOTICE_BLOCKED_TITLE, NOTICE_SWITCH_TITLE, noticeSwitchCaption } from '@/shop/noticeAlertWords';
import { useBoardLive } from '@/shop/useBoardLive';
import { useGymTheme } from '@/theme/gymTheme';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { canAskForGymNotices, ensureAlertPermission, ensureGymNoticePermission, gymNoticesBlocked, notificationsGranted } from '@/tracker/services/workoutAlerts';
import { askGymMessages } from '@/shop/gymMessagesAsk';
import { isBranded } from '@forgeai/theme';
import { color } from '@/theme/tokens';

/** "Gym logo on my home screen" (when it can) and "Leave <gym>": the Your gym group's rows. */
export function JoinedGymRows({ link, leading }: { link: GymLink; leading?: (key: 'gymLogo' | 'gymSees' | 'gymLeave') => ReactNode }) {
  const router = useRouter();
  const showName = usePhonePrefs((s) => s.showNameOnBoard);
  // R-133: asks the gym now, so the page behind the row "What my gym can see" is ready. The row does not wait for the answer;
  // its line says how the name shows on the leaderboard only once the leaderboard answered (R-1277).
  const boardLive = useBoardLive(link);
  const [words, setWords] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const look = useGymTheme((s) => s.look);
  const branded = look?.gymId === link.gymId && isBranded(look.brand);
  const leaving = useRef(false);
  const leave = async (): Promise<void> => {
    if (leaving.current) return;
    leaving.current = true;
    try {
      await askAndLeaveGym(branded);
    } finally {
      leaving.current = false;
    }
  };
  const busy = useRef(false);
  const addShortcut = async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setWords(null);
    try {
      setBlocked(false);
      const r = await addGymShortcut(link);
      setWords(gymShortcutWords(r, link.gymName));
      // Added here: the Gym tab need not offer it again.
      if (r === 'asked' || r === 'updated') void markShortcutOffered(link.joinCode);
      // R-780: a Realme-type phone can block Android's question silently. Say so, and how to allow it.
      if (r === 'asked' && (await confirmPinAsked(link, AppState)) === 'blocked') {
        setWords(GYM_ICON_WORDS.blockedBody(GYM_ICON_WORDS.settingsRow));
        setBlocked(true);
      }
    } finally {
      busy.current = false;
    }
  };
  return (
    <>
      {canAddGymShortcut(link) ? (
        <LinkRow
          title={GYM_ICON_WORDS.settingsRow}
          sub="Opens MettleUp from your home screen" // member-words (R-284: was a 4-line sentence)
          leading={leading?.('gymLogo')}
          onPress={() => void addShortcut()}
        />
      ) : null}
      <InlineError message={words} />
      {blocked ? (
        <LinkRow
          title={GYM_ICON_WORDS.openSettings}
          onPress={() => void Linking.openSettings().catch((e) => console.warn('[ForgeErr] gym icon: open settings', e))}
        />
      ) : null}
      {/* R-133: what the gym sees of this member. R-1302: always there; behind it are the switches that stop the sharing. */}
      <LinkRow
        title={BOARD_WORDS.seesRow}
        sub={gymSeesSub(boardLive, showName)}
        leading={leading?.('gymSees')}
        onPress={() => router.push('/settings/gym-sees')}
        testID="gym-sees-row"
      />
      <LinkRow title={`Leave ${link.gymName}`} sub={BOARD_WORDS.leaveSub} leading={leading?.('gymLeave')} onPress={() => void leave()} danger />
    </>
  );
}

/** The row under "Messages from my gym": null = none, 'ask' = an iPhone that was never asked, 'off' = notifications are off. */
async function noticesRow(): Promise<'ask' | 'off' | null> {
  if ((await gymNoticesBlocked()) !== true) return null;
  return onIphone() && (await canAskForGymNotices()) ? 'ask' : 'off';
}

/**
 * R-86: "Reminders from my gym" — plan ending, birthday and the other automatic reminders the
 * owner switched on (shop/gymReminders.ts). On by default; off cancels every one at once.
 */
export function GymMessagesSwitch({ gymName }: { gymName: string }) {
  const on = usePhonePrefs((s) => s.gymMessagesOn);
  const [row, setRow] = useState<'ask' | 'off' | null>(null);
  useEffect(() => {
    // F444 R6: on iPhone the row reads Apple's answer; never asked yet shows the row that asks.
    const check = (): void => {
      void noticesRow().then(setRow);
    };
    check();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') check();
    });
    return () => sub.remove();
  }, []);
  const flip = (v: boolean): void => {
    usePhonePrefs.getState().setGymMessagesOn(v);
    if (!v) return;
    // Switched on by the member: the one moment the app may ask for notifications for these (F444: Apple's pop-up on
    // iPhone, then the push address is saved).
    void ensureGymNoticePermission()
      .catch((e: unknown) => console.warn('[ForgeErr] gym notices: asking for notifications', e))
      .then(async () => setRow(await noticesRow()));
  };
  // F450 (R-1103, design P9): a member who never asks the desk and never works out was never asked. While Android
  // can still ask, this row asks (and saves the push address); once it cannot, the phone's settings open, as before.
  const turnOn = async (): Promise<void> => {
    if ((await canAskForGymNotices()) && (await askGymMessages('request'))) {
      setRow(await noticesRow());
      return;
    }
    await Linking.openSettings();
  };
  return (
    <>
      <GlassCard style={{ backgroundColor: color.surface }}>
        <ToggleRow icon="chat" title={NOTICE_SWITCH_TITLE} caption={noticeSwitchCaption(gymName)} value={on} onChange={flip} />
      </GlassCard>
      {on && row ? (
        <LinkRow
          title={row === 'ask' ? NOTICE_ASK_TITLE : NOTICE_BLOCKED_TITLE}
          sub={row === 'ask' ? NOTICE_ASK_SUB : NOTICE_BLOCKED_SUB}
          testID="gym-messages-blocked"
          onPress={() => void turnOn().catch((e: unknown) => console.warn('[ForgeErr] gym notices: turning notifications on', e))}
        />
      ) : null}
      {/* R-1136: only this kind is off in the phone's settings, or the app rings for it itself. */}
      <AlertKindRow kind="gym-messages" on={on} />
    </>
  );
}

export function GymRemindersSwitch({ gymName }: { gymName: string }) {
  const on = usePhonePrefs((s) => s.gymRemindersOn);
  // Review NIT 5: switched on but Android blocks ForgeAI's notifications: say so, with the way out.
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const check = (): void => {
      void notificationsGranted().then((g) => setBlocked(g === false));
    };
    check();
    // Back from Android's settings: read it again.
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') check();
    });
    return () => sub.remove();
  }, []);
  const flip = (v: boolean): void => {
    usePhonePrefs.getState().setGymRemindersOn(v);
    if (!v) {
      void cancelGymReminders();
      return;
    }
    // Switched on by the member: the one moment the app may ask for notifications for these.
    void ensureAlertPermission()
      .catch((e: unknown) => console.warn('[ForgeErr] gym reminders: asking for notifications', e))
      .then(async () => {
        const g = await notificationsGranted();
        setBlocked(g === false);
        return refreshGymReminders();
      });
  };
  return (
    <>
      <GlassCard style={{ backgroundColor: color.surface }}>
        <ToggleRow icon="calendar" title="Reminders from my gym" caption={gymRemindersCaption(gymName)} value={on} onChange={flip} />
      </GlassCard>
      {on && blocked ? (
        <LinkRow
          title="Notifications are off for MettleUp"
          sub="No reminder from your gym can arrive. Turn them on in your phone's settings."
          onPress={() => void Linking.openSettings().catch((e: unknown) => console.warn('[ForgeErr] app settings did not open', e))}
        />
      ) : null}
      {/* R-1136: only this kind is off in the phone's settings, or it makes no sound there. */}
      <AlertKindRow kind="gym-reminders" on={on} />
    </>
  );
}
