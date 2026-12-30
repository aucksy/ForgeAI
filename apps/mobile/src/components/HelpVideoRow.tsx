/**
 * R-1334: one quiet row that opens a Hindi help video on YouTube, where a new member stops. The big line is in Hindi
 * letters (the phone's own Hindi font draws them), the small line in English, so the front desk can point at it. No
 * link = nothing is drawn and no space is kept. The one exception is `keepPlace` (the first page): there the same row
 * stands invisible while the first answer is open, so the sign-in buttons over it never move. Android and iPhone alike.
 */
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { LinkRow } from '@/components/stats/parts';
import { firstPageRow, HELP_VIDEO_WORDS, HELP_VIDEOS_HEADING, HELP_VIDEOS_LINE, type HelpVideoKind, type JoinWords } from '@/lib/helpVideos';
import { helpLookOf } from '@/lib/helpVideosStandIn';
import { useFirstPage, useHelpVideoLinks, useHelpVideoLinksWelcome } from '@/lib/helpVideosStore';
import { tell } from '@/lib/tell';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import { videoUrlOk } from '@/shop/trainerVideo';
import { color, radius, space, type } from '@/theme/tokens';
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
  // Lab only (R-1428): outside Settings the bar is drawn only for the "before" pictures.
  if (spot !== 'help' && helpLookOf(url) !== 'before') return null;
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

/** The play sign, filled, in the accent. */
function PlaySign({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 4.2v15.6a1.2 1.2 0 0 0 1.84 1.02l12.2-7.8a1.2 1.2 0 0 0 0-2.04l-12.2-7.8A1.2 1.2 0 0 0 7 4.2Z" fill={color.accent} />
    </Svg>
  );
}

/**
 * R-1428 (F668): the small video button at the right side of the title of the thing that it explains: a play sign with
 * "Help" (A), or a round play sign with a small "?" (B, lab only). The touch area is 48 dp; the negative margins give the
 * line only the drawn 32 dp. A long title goes over two lines; the button stays whole. The screen reader says the whole
 * title. `hidden`: only its place, for a link that can still come.
 */
function SmallButton({ kind, spot, words = 'join', busy = false, url, hidden = false }: RowProps & { url: string; hidden?: boolean }) {
  const w = HELP_VIDEO_WORDS[kind === 'join' ? words : 'workout'];
  const look = helpLookOf(url);
  if (look === 'before') return null;
  return (
    <Pressable
      onPress={() => {
        if (!busy) openVideo(url);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${w.title}. ${w.sub}`}
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={({ pressed }) => ({ flexShrink: 0, minWidth: 48, height: 48, marginVertical: -8, alignItems: 'flex-end', justifyContent: 'center', opacity: hidden ? 0 : pressed ? 0.6 : 1 })}
      testID={hidden ? undefined : `help-video-${kind}-${spot}`}
    >
      {look === 'b' ? (
        <View style={{ width: 36, height: 36, marginRight: space.xs, borderRadius: radius.pill, backgroundColor: color.accentSoft, borderWidth: 1, borderColor: color.accent, alignItems: 'center', justifyContent: 'center' }}>
          <PlaySign size={16} />
          <View style={{ position: 'absolute', top: -4, right: -4, width: 17, height: 17, borderRadius: radius.pill, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text allowFontScaling={false} style={{ fontFamily: type.bodySemi, fontSize: 11, lineHeight: 15, color: color.onAccent }}>
              ?
            </Text>
          </View>
        </View>
      ) : (
        <View style={{ minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 10, paddingRight: space.md, borderRadius: radius.pill, backgroundColor: color.accentSoft, borderWidth: 1, borderColor: color.accent }}>
          <PlaySign size={13} />
          <Text numberOfLines={1} style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.ink }}>
            Help
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function ButtonInApp(p: RowProps) {
  const url = useHelpVideoLinks()[p.kind];
  return url ? <SmallButton {...p} url={url} /> : null;
}

function ButtonOnWelcome(p: RowProps) {
  const url = useHelpVideoLinksWelcome()[p.kind];
  return url ? <SmallButton {...p} url={url} /> : null;
}

/** The first page (SignFirst): its place beside the title is kept while the link can still come, so the title never moves. */
function ButtonOnFirstPage(p: RowProps) {
  const [welcome] = useState(() => useOnboarding.getState().status === 'welcome');
  const page = useFirstPage(welcome);
  const look = firstPageRow(page);
  if (look === 'nothing') return null;
  const saved = page.saved && page.saved !== 'reading' ? page.saved.join : '';
  return <SmallButton {...p} url={saved || page.link} hidden={look === 'place'} />;
}

export function HelpVideoButton({ firstPage = false, ...p }: RowProps & { firstPage?: boolean }) {
  const [inApp] = useState(() => useOnboarding.getState().status === 'ready');
  if (firstPage) return <ButtonOnFirstPage {...p} />;
  return inApp ? <ButtonInApp {...p} /> : <ButtonOnWelcome {...p} />;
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
