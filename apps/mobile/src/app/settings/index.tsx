/**
 * Settings (Release A, A7, docs/ux/MEMBER-APP-MAP.md §3.3), behind the Profile's gear: ONE page in 6
 * headed groups, like Hevy's — R-284: You · Workouts · Your gym · Phone and watch · Your data · Help (the
 * groups and their rows: components/settings/settingsLines.ts). Each row opens its own page; the gym's
 * two rows act on the spot. Where it helps, a row says how that page is set now in one grey line
 * ("kg, km", "Rest 2:00", "Reminders on, 6:00 pm").
 */
import Constants from 'expo-constants';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { JoinedGymRows } from '@/components/settings/GymSettings';
import {
  gymMessagesLine,
  healthLine,
  nextWeightLine,
  notificationsLine,
  onOffLine,
  settingsGroups,
  unitsLine,
  versionLine,
  weeklyGoalLine,
  widgetsLine,
  workoutsLine,
  type SettingsRowKey,
} from '@/components/settings/settingsLines';
import { LinkRow } from '@/components/stats/parts';
import { Icon, Screen, type IconName } from '@/components/ui';
import { getProfile } from '@/db/repos/userRepo';
import { FEATURES, profileParts } from '@/lib/features';
import { goBack } from '@/lib/goBack';
import { navigateOnce } from '@/lib/guardedAction';
import { HELP_VIDEOS_SETTINGS_LINE } from '@/lib/helpVideos';
import { useHelpVideoLinks } from '@/lib/helpVideosStore';
import { isPreviewBuild } from '@/lib/installSource';
import { useLitSpots } from '@/lib/newDotsStore';
import { onIphone } from '@/lib/onIphone';
import { useUnits } from '@/lib/useUnits';
import { canAddGymShortcut } from '@/shop/gymShortcut';
import { useGymShop } from '@/shop/gymStore';
import { useSettings } from '@/store/settingsStore';
import { plusRowShown } from '@/plan/memberPlan';
import { planTodayNow, useMemberAccess } from '@/plan/memberPlanStore';
import { planSubLine } from '@/plan/planWords';
import { useAppearance } from '@/theme/appearance';
import { LOOK_WORDS } from '@/theme/lookChoice';
import { color, space, type } from '@/theme/tokens';
import { PREVIOUS_FROM_CHOICES } from '@/tracker/db/historyScope';
import { healthState, type HealthState } from '@/tracker/phone/healthConnect';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { fmtReminderTime, remindersBlocked } from '@/tracker/phone/reminders';
import { widgetsPlaced } from '@/tracker/phone/widgets';
import { readPlanGoal } from '@/tracker/services/planState';
import { plateSetupLine } from '@/tracker/services/plateMath';
import { fmtRest } from '@/tracker/services/restRules';
import { choiceLabel, REP_RANGE_CHOICES, WEIGHT_JUMP_CHOICES } from '@/tracker/services/targetChoices';
import { readWatchState, watchRowLine, type WatchState } from '@/tracker/services/watchInstall';
import { useMuscleTips } from '@/tracker/store/muscleTipsStore';
import { usePlateSetupFor } from '@/tracker/store/plateSetupStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import { BubbleRoom } from '@/components/BubbleRoom';

// D4 = A: the AI coach and voice stay hidden until their phase (their page shows with them).
const PARTS = new Set(profileParts(FEATURES));

const ICON: Record<SettingsRowKey, IconName> = {
  profile: 'person',
  plus: 'trophy',
  units: 'scale',
  // Drawn as a half-filled circle by Dot (no sun or moon in the icon set); this is its fallback.
  look: 'globe',
  coach: 'sparkle',
  weeklyGoal: 'target',
  rest: 'clock',
  nextWeight: 'trend',
  plates: 'dumbbell',
  lastTime: 'list',
  effort: 'gauge',
  muscleTips: 'sparkle',
  moreWorkout: 'list',
  reminders: 'calendar',
  health: 'heart',
  widgets: 'home',
  watch: 'clock',
  gymJoin: 'key',
  gymLogo: 'home',
  gymSees: 'trophy',
  gymLeave: 'key',
  saveBackup: 'send',
  restoreBackup: 'import',
  backup: 'check',
  spreadsheet: 'list',
  askAi: 'sparkle',
  import: 'import',
  erase: 'trash',
  news: 'sparkle',
  feedback: 'chat',
  about: 'globe',
};

function Dot({ icon, look }: { icon: IconName; look?: boolean }) {
  return (
    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      {look ? <HalfCircle /> : <Icon name={icon} size={16} color={color.accent} />}
    </View>
  );
}

/** "Light or dark": a circle, half filled — the usual light/dark sign. */
function HalfCircle() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={8.5} fill="none" stroke={color.accent} strokeWidth={2} />
      <Path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill={color.accent} />
    </Svg>
  );
}

/** A group's heading: Hevy's small grey caps over its rows. Read when drawn: gym branding repaints the tokens. */
function GroupHeading({ title }: { title: string }) {
  return (
    <Text
      accessibilityRole="header"
      style={{
        fontFamily: type.bodySemi,
        fontSize: type.size.caption,
        color: color.inkMuted,
        letterSpacing: 1.1,
        textTransform: 'uppercase',
        marginTop: space.lg,
        marginBottom: space.xs,
      }}
    >
      {title}
    </Text>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const units = useSettings((s) => s.unitSystem);
  const lookChoice = useAppearance((s) => s.choice);
  const shownUnits = useUnits();
  const remindersOn = usePhonePrefs((s) => s.remindersOn);
  const reminderMinutes = usePhonePrefs((s) => s.reminderMinutes);
  const gymMessagesOn = usePhonePrefs((s) => s.gymMessagesOn);
  const restSec = useRestTimer((s) => s.defaultSec);
  const loadRest = useRestTimer((s) => s.loadDefault);
  const weeklyGoal = useTrackerPrefs((s) => s.weeklyGoal);
  const weightJump = useTrackerPrefs((s) => s.weightJump);
  const repRange = useTrackerPrefs((s) => s.repRange);
  const previousFrom = useTrackerPrefs((s) => s.previousFrom);
  const effortOn = useTrackerPrefs((s) => s.advancedSets);
  const tipsOn = useMuscleTips((s) => s.on);
  const plateSetup = usePlateSetupFor(shownUnits);
  const [health, setHealth] = useState<HealthState | null>(null);
  const [placed, setPlaced] = useState(0);
  const [name, setName] = useState<string | null>(null);
  // F67: what Wear OS says about the watch ("Your watch" row: Installed / Install on watch).
  const [watch, setWatch] = useState<WatchState>('unknown');
  // R-1136: the phone blocks the workout reminders (only a sure yes counts: an iPhone answers null).
  const [remindersStopped, setRemindersStopped] = useState(false);
  // R-1143: the days a week that the followed plan states; the Workout tab counts to it while no own goal is set.
  const [planGoal, setPlanGoal] = useState<number | null>(null);
  // UAT U-G2: the gym joined in the app (the old typed "Your gym" answer is no longer asked, A2).
  const link = useGymShop((s) => s.link);
  // F198: the rows on the way to a new feature carry a small dot.
  const dots = useLitSpots();
  // One page per tap, however fast the taps.
  const busy = useRef(false);

  useEffect(() => {
    loadRest().catch((e: unknown) => console.warn('[settings] default rest could not be read', e));
  }, [loadRest]);

  // Each visit (and each return to the app): a page may have changed what the rows say.
  const readState = useCallback(() => {
    void healthState()
      .then(setHealth)
      .catch((e: unknown) => {
        // R-267: logged (the Health Connect row is left out when its state cannot be read).
        console.warn('[ForgeErr] settings: Health Connect state could not be read', e);
        setHealth('none');
      });
    setPlaced(widgetsPlaced());
    void readWatchState().then(setWatch);
    void remindersBlocked()
      .then((b) => setRemindersStopped(b === true))
      .catch((e: unknown) => console.warn('[ForgeErr] settings: what the phone allows for reminders could not be read', e));
    void readPlanGoal()
      .then(setPlanGoal)
      .catch((e: unknown) => console.warn('[ForgeErr] settings: the weekly goal of the plan could not be read', e));
    void getProfile()
      .then((p) => setName(p?.name?.trim() || null))
      .catch((e: unknown) => console.warn('[settings] profile could not be read', e));
  }, []);
  useFocusEffect(
    useCallback(() => {
      readState();
      const sub = AppState.addEventListener('change', (a) => {
        if (a === 'active') readState();
      });
      return () => sub.remove();
    }, [readState]),
  );

  // R-1334: the grey line under "Help and feedback" shows Hindi letters while a video is there.
  const videos = useHelpVideoLinks();
  const plusAccess = useMemberAccess();
  const previous = PREVIOUS_FROM_CHOICES.find((c) => c.value === previousFrom) ?? PREVIOUS_FROM_CHOICES[0];
  const lines: Partial<Record<SettingsRowKey, string | null>> = {
    profile: name,
    // R-721: one short line under "Plan": "Basic", "MettleUp Plus from <gym>", "MettleUp Plus, free month: 12 days left".
    plus: planSubLine(plusAccess, planTodayNow()),
    units: unitsLine(units),
    look: LOOK_WORDS[lookChoice],
    weeklyGoal: weeklyGoalLine(weeklyGoal, planGoal),
    rest: workoutsLine(fmtRest(restSec)),
    nextWeight: nextWeightLine(choiceLabel(WEIGHT_JUMP_CHOICES, weightJump), choiceLabel(REP_RANGE_CHOICES, repRange)),
    plates: plateSetupLine(plateSetup, shownUnits),
    lastTime: previous.label,
    effort: onOffLine(effortOn),
    muscleTips: onOffLine(tipsOn),
    // F444: on iPhone the Reminders page holds only "Messages from my gym".
    reminders:
      Platform.OS === 'ios'
        ? gymMessagesLine(gymMessagesOn)
        : notificationsLine(remindersOn, fmtReminderTime(reminderMinutes), remindersStopped),
    health: healthLine(health),
    widgets: widgetsLine(placed),
    watch: watchRowLine(watch),
    gymJoin: 'Type your gym’s code or scan its poster',
    feedback: videos.join || videos.workout ? HELP_VIDEOS_SETTINGS_LINE : null,
    about: versionLine(Constants.expoConfig?.version),
  };

  const groups = settingsGroups({
    gymName: link?.gymName ?? null,
    canAddGymLogo: link ? canAddGymShortcut(link) : false,
    // Health Connect only on a build that carries it (as the old card left it out).
    hasHealth: health !== null && health !== 'none',
    coach: PARTS.has('aiCoach') || PARTS.has('voice'),
    watch: watchRowLine(watch) != null,
    // R-339: on iPhone the not-built-yet rows are left out and one plain line says so.
    iphone: onIphone(),
    // R-721: never on iPhone (every feature is open there and no Plus words show).
    plus: plusRowShown(plusAccess.why, onIphone()),
  });

  const open = (href: string): void => {
    // The Gym tab is a tab: switch to it rather than stack a page on Settings.
    if (href === '/shop') navigateOnce(busy, () => router.navigate('/shop'));
    else navigateOnce(busy, () => router.push(href as Href));
  };

  return (
    <Screen title="Settings" onBack={() => goBack(router, '/profile')}>
      <View style={{ gap: space.sm, paddingBottom: space.xl }}>
        {groups.map((g) => (
          <View key={g.title} style={{ gap: space.sm }}>
            <GroupHeading title={g.title} />
            {g.note ? (
              <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19 }}>{g.note}</Text>
            ) : null}
            {g.title === 'Your gym' && link ? (
              <JoinedGymRows link={link} leading={(k) => <Dot icon={ICON[k]} />} />
            ) : (
              g.rows.map((r) =>
                r.href ? (
                  <LinkRow
                    key={r.key}
                    title={r.title}
                    sub={lines[r.key] ?? undefined}
                    leading={<Dot icon={ICON[r.key]} look={r.key === 'look'} />}
                    dot={dots.has(`row:${r.href}`) ? `row:${r.href}` : undefined}
                    onPress={() => open(r.href as string)}
                  />
                ) : null,
              )
            )}
          </View>
        ))}
        {isPreviewBuild(Constants.expoConfig?.extra) ? (
          <View style={{ gap: space.sm }}>
            <GroupHeading title="Only in this test app" />
            <LinkRow title="Gift page, dark card" sub="The gift box, then the dark card" onPress={() => open('/plus-for-life?see=dark')} testID="settings-gift-dark" />
            <LinkRow title="Gift page, orange card" sub="The gift box, then the orange card" onPress={() => open('/plus-for-life?see=orange')} testID="settings-gift-orange" />
          </View>
        ) : null}
      </View>
      <BubbleRoom />
    </Screen>
  );
}
