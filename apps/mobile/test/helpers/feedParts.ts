/** F153 Gym feed: the stand-ins of the pages of the feed, for the tests that draw a whole page with the real store (`vi.mock`). */
import { createElement as el, useEffect } from 'react';

import { kitPart, nativePart } from './draw';

type Parts = Record<string, unknown>;
type List = { data: unknown[]; keyExtractor: (x: unknown) => string; renderItem: (x: { item: unknown }) => unknown; ListFooterComponent?: unknown; refreshControl?: unknown };

/** Where the taps went, newest at the end; `redirect:/shop` for a page that leaves by itself. */
export const went: string[] = [];
const path = (to: unknown): string => {
  const o = to as { pathname?: string; params?: Record<string, string> };
  return typeof to === 'string' ? to : Object.entries(o.params ?? {}).reduce((s, [k, v]) => s.replace(`[${k}]`, v), o.pathname ?? '');
};
const go = (to: unknown): void => void went.push(path(to));
const router = { push: go, navigate: go, replace: go, back: () => void went.push('back'), canGoBack: () => true };

/** For 'react-native', 'expo-image', 'expo-router', 'expo-file-system/legacy' and AsyncStorage: one part, as the settings of the tests give one file. */
export function feedPhonePart(more: Parts = {}): Parts {
  return nativePart({
    FlatList: (p: List) => el('View', null, p.refreshControl as never, ...p.data.map((d) => el('View', { key: p.keyExtractor(d) } as object, p.renderItem({ item: d }) as never)), p.ListFooterComponent as never),
    ScrollView: (p: { refreshControl?: unknown; children?: unknown }) => el('View', null, p.refreshControl as never, p.children as never),
    RefreshControl: (p: { onRefresh: () => void; refreshing: boolean }) => el('Pressable', { testID: p.refreshing ? 'pull-busy' : 'pull', onPress: p.onRefresh } as object),
    useRouter: () => router,
    Redirect: (p: { href: string }) => el('View', { testID: `redirect:${p.href}` } as object),
    useFocusEffect: (f: () => undefined | (() => void)) => useEffect(f, [f]),
    Image: (p: { source: { uri: string } }) => el('Image', { testID: `photo:${p.source.uri}` } as object),
    cacheDirectory: 'cache/',
    EncodingType: { Base64: 'base64' },
    readDirectoryAsync: async () => [],
    getInfoAsync: async () => ({ exists: false }),
    ...more,
  });
}

export function feedKit(): Parts {
  return { ...kitPart(), GlassCard: (p: { children?: unknown }) => el('View', null, p.children as never), Skeleton: () => el('View', { testID: 'skeleton' } as object), Icon: () => null };
}

/** For '@/components/settings/SettingRow': a switch is `switch:<title>` with its place in `accessibilityState`. */
export const settingRows = {
  SettingRow: (p: { title: string; caption?: string }) => el('View', null, el('Text', null, p.title), p.caption ? el('Text', null, p.caption) : null),
  ToggleRow: (p: { title: string; caption?: string; value: boolean; locked?: boolean; onChange: (v: boolean) => void }) =>
    el('Pressable', { testID: `switch:${p.title}`, caption: p.caption, accessibilityState: { checked: p.value, disabled: p.locked === true }, onPress: () => (p.locked ? undefined : p.onChange(!p.value)) } as object, el('Text', null, p.title)),
};
export const inlineError = { InlineError: (p: { message: string | null }) => (p.message ? el('Text', null, p.message) : null) };
