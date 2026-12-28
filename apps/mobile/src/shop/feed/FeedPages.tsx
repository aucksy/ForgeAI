/** F153 Gym feed: the pages over the Gym tab: a person, an opened post, "How gym mates see you", blocked people. */
import { useLocalSearchParams } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { ToggleRow } from '@/components/settings/SettingRow';
import { Icon, Screen } from '@/components/ui';
import { todayISO } from '@/lib/date';
import { color, radius, space, type } from '@/theme/tokens';

import { GymOnly } from '../GymOnly';
import { leave } from '../ShopParts';
import { useFeedPage } from './feedActs';
import { postsOf, profileWeeks } from './feedAnswer';
import { FeedNote } from './FeedClosed';
import { findPost } from './feedNow';
import { FeedPost, More } from './FeedPost';
import { FeedProfile } from './FeedProfile';
import { FEED_WORDS } from './feedWords';

const idOf = (v: string | string[] | undefined): number => Number(typeof v === 'string' ? v : NaN);

function Page({ title, right, children }: { title?: string; right?: ReactNode; children: ReactNode }) {
  const { router } = useFeedPage();
  return (
    <GymOnly>
      <Screen title={title} right={right} onBack={() => leave(router, '/shop')} scroll={false} noPad>
        {children}
      </Screen>
    </GymOnly>
  );
}

/** One line in the middle of a page, for something that is gone. */
function Gone({ text, back }: { text: string; back?: () => void }) {
  return (
    <View style={{ paddingHorizontal: space.screenX, paddingTop: space.xxxl }}>
      <FeedNote title={text} buttons={back ? [{ label: FEED_WORDS.profile.back, onPress: back, quiet: true }] : []} />
    </View>
  );
}

export function FeedPersonPage() {
  const { now, around, act, sheets, router } = useFeedPage();
  const id = idOf(useLocalSearchParams<{ id?: string }>().id);
  const a = now.persons[String(id)];
  if (a?.state !== 'on') {
    return (
      <Page>
        <Gone text={FEED_WORDS.profile.closed} back={() => leave(router, '/shop')} />
      </Page>
    );
  }
  const p = a.person;
  return (
    <Page right={<More label={FEED_WORDS.menu.reportPerson} onPress={() => sheets.menuPerson(p.person, p.name)} testID="feed-more" />}>
      <FeedProfile name={p.name} branch={p.branch} line={p.line} uri={around.faceOf(p.person)} weeks={profileWeeks(a.weeks ?? [], p.since, todayISO())} posts={postsOf([], a)} around={around} act={act} />
      {sheets.node}
    </Page>
  );
}

export function FeedPostPage() {
  const { now, around, act, sheets } = useFeedPage();
  const post = findPost(now, idOf(useLocalSearchParams<{ id?: string }>().id));
  return (
    <Page>
      {post ? (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.screenX, paddingTop: space.sm, paddingBottom: space.xxl }}>
          <FeedPost post={post} around={around} act={act} open />
          <BubbleRoom />
        </ScrollView>
      ) : (
        <Gone text={FEED_WORDS.state.postGone} />
      )}
      {sheets.node}
    </Page>
  );
}

/** One row of the own page: the words, and an arrow when it opens something. */
function Row({ label, danger, divider = true, onPress, testID }: { label: string; danger?: boolean; divider?: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.md, borderTopWidth: divider ? 1 : 0, borderTopColor: color.border }}>
      <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: danger ? color.criticalText : color.ink }}>{label}</Text>
      {danger ? null : <Icon name="chevron-right" size={18} color={color.inkMuted} />}
    </Pressable>
  );
}

const box = (): object => ({ borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface, paddingHorizontal: space.lg });

export function FeedMePage() {
  const { now, around, act, sheets, go, router } = useFeedPage();
  const w = FEED_WORDS.me;
  const a = now.me ? now.persons[String(now.me.person)] : undefined;
  if (!now.me || a?.state !== 'on') {
    return (
      <Page title={w.title}>
        <Gone text={FEED_WORDS.profile.closed} />
      </Page>
    );
  }
  // The rows get their work in tasks 2.10 to 2.12.
  const none = (): void => undefined;
  const rows: ReactElement = (
    <View style={{ gap: space.lg }}>
      <View style={box()}>
        <ToggleRow title={w.showPhoto} value={now.me.photoV != null} onChange={none} />
        <Row label={w.changePhoto} onPress={none} testID="feed-me-photo" />
        <Row label={w.changeLine} onPress={none} testID="feed-me-line" />
      </View>
      <View style={box()}>
        <ToggleRow title={w.likes} value={now.me.likesPush} onChange={none} />
        <Row label={w.blocked} onPress={() => router.push('/shop/feed/blocked')} testID="feed-me-blocked" />
        <Row label={w.write} onPress={go.write} testID="feed-me-write" />
        <Row label={w.off} danger onPress={none} testID="feed-me-off" />
      </View>
    </View>
  );
  return (
    <Page title={w.title}>
      <FeedProfile name={now.me.name} branch={now.me.branch} line={now.me.line} uri={around.faceOf(now.me.person)} weeks={profileWeeks(a.weeks ?? [], a.person.since, todayISO())} posts={postsOf([], a)} around={around} act={act}>
        {rows}
      </FeedProfile>
      {sheets.node}
    </Page>
  );
}

/** Names and "Unblock" come with task 2.12; until then nobody can be blocked. */
export function FeedBlockedPage() {
  return (
    <Page title={FEED_WORDS.block.title}>
      <Gone text={FEED_WORDS.block.none} />
    </Page>
  );
}
