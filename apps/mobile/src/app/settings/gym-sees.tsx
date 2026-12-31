/**
/**
 * Settings → Your gym → What my gym can see. No gym joined: the Gym tab's join screen.
 *
 * R-1302: a member can always stop the sharing. With no answer from the gym the page has the switch of each sharing that is
 * on, and the machine switch, and one line says what the app does with a change. A switch that was on stays until the page
 * closes. No switch moves under a finger: the page asks the gym 3 questions, and what depends on the answers comes in one
 * step, when all have ended. Until then it has only the switch of Feed, when the phone knows it already: it is the first row.
 *
 * F153 (task 3.3): the first row of the card is the one switch "Share my workouts with gym mates" of Feed and the ranking,
 * with the same action, question and words as in Feed. Feed is closed for this member: a row that says why and opens Feed.
 * No Feed at this gym, under 18, or no answer yet: no row. The two switches of the old leaderboard are gone.
 *
 * F137 (owner approved the words, 3 Nov 2026, #84): while the gym has Busy machines on, the intro drops
 * "never sends which exercises you did", says what is sent, and a third switch "Share which machines I use"
 * (on by default) lets the member stop it.
 *
 * F109 (OWNER-INBOX #46, DECIDED 24 Oct 2026, words still need the owner's yes): once the gym's server has the
 * trainer view (0050), a card "Share my workouts with my trainers" (on by default; off deletes the gym's copy at
 * once), "Your trainer: <first name>" when the owner picked one, and "Ask my trainer for help" while sharing.
 * Without 0050, or with no answer, only a member who shares sees the switch (R-1302), and nothing else of it.
 */
import { hasFeature } from '@forgeai/theme';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { SettingsPage } from '@/components/settings/SettingsPage';
import { ToggleRow } from '@/components/settings/SettingRow';
import { GhostButton, GlassCard } from '@/components/ui';
import { BOARD_WORDS } from '@/shop/boardWords';
import { askFeed } from '@/shop/feed/feedLive';
import { useFeedNow } from '@/shop/feed/feedNow';
import { hasShareRows, ShareRows } from '@/shop/feed/FeedSettings';
import { offNoteRead, turnFeedOff, turnFeedOn } from '@/shop/feed/feedSwitch';
import { useFeedStore } from '@/shop/feed/feedStore';
import { useFeedShown } from '@/shop/feed/useFeedAsk';
import { useGymShop } from '@/shop/gymStore';
import { useGymHydrated } from '@/shop/shopSource';
import { ASK_WORDS } from '@/shop/askTrainer';
import { TRAINER_WORDS, type TrainerStatus } from '@/shop/trainerShare';
import type { HelpOutcome } from '@/shop/trainerSync';
import { color, type } from '@/theme/tokens';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

export default function GymSeesPage() {
  const router = useRouter();
  const hydrated = useGymHydrated();
  const link = useGymShop((s) => s.link);
  // Opened before the Gym tab: the kept feed is read here too, so the switch is the same everywhere.
  const feedRead = useFeedShown();
  // Feed was never opened on this phone: the server is asked one time. Until its answer the page has no row of it.
  const [feedAsked, setFeedAsked] = useState(false);
  useEffect(() => {
    if (!feedRead) return undefined;
    let alive = true;
    void (useFeedStore.getState().state == null ? askFeed(false) : Promise.resolve()).finally(() => {
      if (alive) setFeedAsked(true);
    });
    return () => {
      alive = false;
    };
  }, [feedRead]);
  const feed = useFeedNow((s) => s.view);
  // The posts on the phone can be too old to show while the member still shares: the switch is there all the same.
  const feedOn = useFeedStore((s) => s.on === true);
  const shares = hasShareRows(feed, feedOn);
  const machinesShared = usePhonePrefs((s) => s.shareMachineUse);
  // F137: does the gym have Busy machines on? Asked once per open (kept 30 minutes by machineBusySync). null: no answer;
  // undefined: the question still runs.
  const [machinesOn, setMachinesOn] = useState<boolean | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    if (link)
      void import('@/shop/machineBusySync')
        .then((m) => m.syncMachines(link, 'focus'))
        .then((a) => {
          if (alive) setMachinesOn(a ? a.on === true : null);
        })
        .catch((e: unknown) => {
          console.warn('[machines] could not read the gym switch', e);
          if (alive) setMachinesOn(null);
        });
    return () => {
      alive = false;
    };
  }, [link]);
  // F109: does the gym's server have the trainer view (0050)? null: no, or not known (offline): only the switch, for a
  // member who shares (R-1302); undefined: the question still runs.
  const trainersShared = usePhonePrefs((s) => s.shareWithTrainers);
  const trainersPending = usePhonePrefs((s) => s.trainerSharePending);
  // R-1302: a switch that was on in this visit, or whose stop still waited for the gym, stays until the page closes.
  const trainersHere = trainersShared || trainersPending;
  const [trainersStay, setTrainersStay] = useState(false);
  useEffect(() => {
    if (trainersHere) setTrainersStay(true);
  }, [trainersHere]);
  const [trainer, setTrainer] = useState<TrainerStatus | null | undefined>(undefined);
  const [help, setHelp] = useState<HelpOutcome | 'busy' | null>(null);
  // R-319 (0053): with "Ask a trainer" and recent workouts live, the caption says what trainers now see, and
  // the help button opens "Ask a trainer" instead of the old one-tap request.
  const [askLive, setAskLive] = useState(false);
  // R-1277: the gym's server said that it takes no recent workouts. Not when a question failed: then the line says all that can be sent.
  const [summaryOnly, setSummaryOnly] = useState(false);
  // R-505: "Ask a trainer" only for a member on a running paid plan. R-549: the button opens "Message your gym" on
  // "A trainer", which shows only to a member who may ask today, so the button does too (a plan that ended: no button;
  // the old replies stay in the Gym tab's "Message your gym").
  const [askShown, setAskShown] = useState(false);
  useEffect(() => {
    let alive = true;
    if (link)
      void Promise.all([import('@/shop/trainerSync'), import('@/shop/askAccessRead')])
        .then(async ([m, a]) => {
          const [s, choices, access] = await Promise.all([m.readTrainerStatus(link), m.readAskChoices(link), a.readAskAccess(link)]);
          if (!alive) return;
          setTrainer(s);
          setAskLive(choices !== null);
          setSummaryOnly(m.askServerKnownMissing());
          setAskShown(access?.kind === 'open');
        })
        .catch((e: unknown) => {
          console.warn('[trainer] could not read the status', e);
          if (alive) setTrainer(null);
        });
    return () => {
      alive = false;
    };
  }, [link]);
  if (hydrated && !link) return <Redirect href="/shop" />;
  const flipTrainers = (v: boolean): void => {
    const prefs = usePhonePrefs.getState();
    prefs.setShareWithTrainers(v);
    prefs.setTrainerSharePending(true);
    setHelp(null);
    void import('@/shop/trainerSync')
      .then((m) => m.shareWithTrainers('setting'))
      .catch((e: unknown) => console.warn('[trainer] share switch', e));
  };
  const askHelp = (): void => {
    if (!link || help === 'busy') return;
    setHelp('busy');
    void import('@/shop/trainerSync')
      .then(async (m) => {
        const first = await m.askTrainerForHelp(link);
        if (first !== 'off') return first;
        // The switch is on but the gym has no summary yet (a new member): send it, then ask once more.
        await m.shareWithTrainers('setting');
        return m.askTrainerForHelp(link);
      })
      .then((r) => setHelp(r))
      .catch((e: unknown) => {
        console.warn('[trainer] help button', e);
        setHelp('failed');
      });
  };
  const helpWords =
    help === 'sent' ? TRAINER_WORDS.helpSent : help === 'already' ? TRAINER_WORDS.helpAlready : help === 'failed' || help === 'off' ? TRAINER_WORDS.helpFailed : null;
  const body = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  // R-1302: all 3 questions ended. Each has its own time limit, so this comes also with no internet.
  const ready = feedAsked && machinesOn !== undefined && trainer !== undefined;
  // Nothing of the gym answered now. Feed closed for this member: the server knows why, and no change waits for it.
  const noAnswer = ready && machinesOn === null && trainer === null && feed?.kind !== 'closed';
  // With no answer the switch is there, in case the gym has Busy machines on. Its line says "if".
  const machinesShown = ready && (machinesOn ?? true);
  return (
    <SettingsPage title={BOARD_WORDS.seesTitle}>
      {/* R-910 (owner approved, 5 Dec 2026): one true paragraph whatever the gym has switched on. */}
      <Text style={body}>{BOARD_WORDS.seesIntro}</Text>
      {shares || machinesShown ? (
        <GlassCard style={{ backgroundColor: color.surface }}>
          {shares ? (
            <ShareRows view={feed} on={feedOn} ranking={link != null && hasFeature(link, 'challenge')} onYes={() => void turnFeedOn()} onOff={() => void turnFeedOff()} onOffRead={offNoteRead} onFeed={() => router.push('/shop/feed')} onSettings={() => router.push('/shop/feed/settings')} />
          ) : null}
          {machinesShown ? (
            <ToggleRow
              icon="dumbbell"
              title={BOARD_WORDS.machinesSwitch}
              caption={BOARD_WORDS.machinesCaption}
              value={machinesShared}
              onChange={(v) => usePhonePrefs.getState().setShareMachineUse(v)}
              divider={shares}
            />
          ) : null}
        </GlassCard>
      ) : null}
      {machinesShown ? <Text style={body}>{BOARD_WORDS.machinesLine}</Text> : null}
      {noAnswer ? <Text style={body}>{BOARD_WORDS.notLive}</Text> : null}
      {ready && (trainer || trainersHere || trainersStay) ? (
        <>
          <GlassCard style={{ backgroundColor: color.surface }}>
            <ToggleRow
              icon="trend"
              title={TRAINER_WORDS.shareSwitch}
              caption={summaryOnly ? TRAINER_WORDS.shareCaption : TRAINER_WORDS.shareCaptionRecent}
              value={trainersShared}
              onChange={flipTrainers}
            />
          </GlassCard>
          {trainersShared && trainer?.trainer ? <Text style={body}>{TRAINER_WORDS.yourTrainer(trainer.trainer)}</Text> : null}
          {!trainer ? null : askLive ? (
            askShown ? <GhostButton label={ASK_WORDS.rowTitle} icon="chat" onPress={() => router.push('/shop/ask')} /> : null
          ) : trainersShared ? (
            <GhostButton label={TRAINER_WORDS.helpButton} icon="chat" onPress={askHelp} />
          ) : null}
          {!askLive && trainersShared && helpWords ? <Text style={body}>{helpWords}</Text> : null}
        </>
      ) : null}
    </SettingsPage>
  );
}
