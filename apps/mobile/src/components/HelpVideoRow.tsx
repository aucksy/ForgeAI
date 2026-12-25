/**
 * R-1334: one quiet row that opens a Hindi help video on YouTube, where a new member stops. The big line is in Hindi
 * letters (the phone's own Hindi font draws them), the small line in English, so the front desk can point at it. No
 * link = nothing is drawn and no space is kept. The one exception is `keepPlace` (the first page): there the same row
 * stands invisible while the first answer is open, so the sign-in buttons over it never move. Android and iPhone alike.
 */
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { LinkRow } from '@/components/stats/parts';
import { firstPageRow, HELP_VIDEO_WORDS, HELP_VIDEOS_HEADING, HELP_VIDEOS_LINE, type HelpVideoKind, type JoinWords } from '@/lib/helpVideos';
import { useFirstPage, useHelpVideoLinks, useHelpVideoLinksWelcome } from '@/lib/helpVideosStore';
import { tell } from '@/lib/tell';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import { videoUrlOk } from '@/shop/trainerVideo';
import { color, space, type } from '@/theme/tokens';
import { Glyph } from '@/tracker/components/TrackerGlyph';

interface RowProps {
  kind: HelpVideoKind;
  /** The place, for the test name help-video-<kind>-<spot>. */
  spot: string;
  /** Only for the join video: which words the row has. */
  words?: JoinWords;
  /** The page is at work: a tap does nothing. */
  busy?: boolean;
}

function openVideo(url: string): void {
  if (!videoUrlOk(url)) {
    console.warn('[ForgeErr] help videos: a link that is not YouTube was not opened');
    return;
  }
  Linking.openURL(url).catch(() => {
    console.warn('[ForgeErr] help videos: could not open the link');
    void tell('Couldn’t open the video', 'Check your internet, then try again.');
  });
}

function Row({ kind, spot, words = 'join', busy = false, url, hidden = false }: RowProps & { url: string; hidden?: boolean }) {
  const w = HELP_VIDEO_WORDS[kind === 'join' ? words : 'workout'];
  return (
    <LinkRow
      title={w.title}
      sub={w.sub}
      spoken={`${w.title}. ${w.sub}`}
      leading={<Glyph name="play" size={22} color={color.accent} />}
      onPress={() => {
        if (!busy) openVideo(url);
      }}
      testID={hidden ? undefined : `help-video-${kind}-${spot}`}
    />
  );
}

function InApp(p: RowProps) {
  const url = useHelpVideoLinks()[p.kind];
  return url ? <Row {...p} url={url} /> : null;
}

function OnWelcome(p: RowProps) {
  const url = useHelpVideoLinksWelcome()[p.kind];
  return url ? <Row {...p} url={url} /> : null;
}

/** The first page (SignFirst): the same row, invisible in its place until the first answer brings the link. */
function OnFirstPage(p: RowProps) {
  const [welcome] = useState(() => useOnboarding.getState().status === 'welcome');
  const page = useFirstPage(welcome);
  const look = firstPageRow(page);
  if (look === 'nothing') return null;
  const hidden = look === 'place';
  const saved = page.saved && page.saved !== 'reading' ? page.saved.join : '';
  return (
    <View
      style={{ opacity: hidden ? 0 : 1 }}
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    >
      <Row {...p} url={saved || page.link} hidden={hidden} />
    </View>
  );
}

export function HelpVideoRow({ keepPlace = false, ...p }: RowProps & { /** Only the first page. */ keepPlace?: boolean }) {
  // Fixed at the first draw: the join pages are drawn on the welcome (no pages with a focus) and in the app.
  const [inApp] = useState(() => useOnboarding.getState().status === 'ready');
  if (keepPlace) return <OnFirstPage {...p} />;
  return inApp ? <InApp {...p} /> : <OnWelcome {...p} />;
}

/** Settings, "Help and feedback": both videos under one heading; with no link at all, nothing. */
export function HelpVideosSection() {
  const links = useHelpVideoLinks();
  if (!links.join && !links.workout) return null;
  return (
    <View style={{ gap: space.sm }}>
      <Text accessibilityRole="header" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
        {HELP_VIDEOS_HEADING}
      </Text>
      <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{HELP_VIDEOS_LINE}</Text>
      <HelpVideoRow kind="join" spot="help" />
      <HelpVideoRow kind="workout" spot="help" />
    </View>
  );
}
