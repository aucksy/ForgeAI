/**
 * Settings → Reminders (redesign R6 "Notifications"; Release A, A10: the ONE reminders page). Workout
 * reminders (days, time, and "Turn on notifications" when Android blocks them), and with a gym joined,
 * "Reminders from my gym" (plan ending, birthday…), which used to sit away on the gym's page.
 * F444 (R1): on iPhone this page shows only "Messages from my gym" (gym pop-ups now reach iPhones) and the line on
 * what is not on iPhone yet; workout and gym reminders stay Android-only (shop/gymReminders.ts). While the switch for
 * gym pop-ups on iPhone is off (shop/iphoneGymAlerts.ts), Settings has no row for this page on an iPhone.
 */
import { Text } from 'react-native';

import { NOT_ON_IPHONE_YET } from '@/components/settings/settingsLines';
import { GymMessagesSwitch, GymRemindersSwitch } from '@/components/settings/GymSettings';
import { SettingsPage } from '@/components/settings/SettingsPage';
import { useGymShop } from '@/shop/gymStore';
import { iphoneGymAlertsOn } from '@/shop/iphoneGymAlerts';
import { RemindersCard } from '@/tracker/phone/PhoneCard';
import { onIphone } from '@/lib/onIphone';
import { color, type } from '@/theme/tokens';

export default function RemindersPage() {
  const gymName = useGymShop((s) => s.link?.gymName ?? null);
  if (onIphone() && iphoneGymAlertsOn()) {
    return (
      <SettingsPage title="Reminders">
        {gymName ? <GymMessagesSwitch gymName={gymName} /> : null}
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19 }}>{NOT_ON_IPHONE_YET}</Text>
      </SettingsPage>
    );
  }
  return (
    <SettingsPage title="Reminders">
      <RemindersCard />
      {gymName ? <GymRemindersSwitch gymName={gymName} /> : null}
      {gymName ? <GymMessagesSwitch gymName={gymName} /> : null}
    </SettingsPage>
  );
}