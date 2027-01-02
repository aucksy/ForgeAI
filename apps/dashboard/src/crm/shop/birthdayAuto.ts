/**
 * R-608 (owner, 16 Nov 2026: "the birthdays are set to be automated but the AI assistant is still suggesting that"):
 * the automatic birthday wish for the AI Assistant's birthday idea and Today's "Messages to send" (answer.ts AutoWish).
 * One read for the whole panel of two server answers: the switch (owner_auto_reminders, Messages & offers > Automatic
 * reminders) and the gym's app members (owner_app_members), from which logic/autoWish.ts works out, by the server's
 * own rule, who gets the wish on their phone. Read again every 5 minutes while a screen uses it; the reminders page
 * passes on every switch it loads or saves.
 *  - not online (offline, demo): null, everything as before;
 *  - online, not answered yet: 'waiting' (no birthday idea or row for a moment, never a count that jumps);
 *  - the switch off, or the switch or the app list could not be read (old server, failed call): null, as before.
 * Review (16 Nov): a late answer for a gym the owner already left is dropped.
 * Review (17 Nov, R-609): a background read that started before the reminders page passed a switch (the owner saved
 * it) keeps that switch, or the old one would come back for up to 5 minutes; its app members are still taken.
 */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import type { AutoWish } from '../assistant/answer';
import { useAuth } from '../auth/AuthProvider';
import { APP_SEEN_MS, appSends, autoToday, feeDays } from '../logic/appSends';
import type { ReminderSettings, RemindersAnswer } from '../logic/autoReminders';
import { autoWishIds } from '../logic/autoWish';
import type { MessageKind } from '../logic/whatsapp';
import { isNoSuchFunction } from '../logic/workoutOffer';
import { useCrm } from '../store';
import type { MemberView } from '../types';
import * as api from './api';
import type { AppMember } from './logic';

const FRESH_MS = 5 * 60 * 1000;

interface State {
  key: string | null;
  /** undefined: not answered yet; null: could not be read. */
  rules: ReminderSettings | null | undefined;
  app: AppMember[] | null | undefined;
}

let state: State = { key: null, rules: undefined, app: undefined };
/** The gym the panel is on now: an answer for any other is dropped. */
let current: string | null = null;
let asking: string | null = null;
/** Counts the switches the reminders page passed: a read that started before the last one keeps that switch. */
let noted = 0;
const listeners = new Set<() => void>();

function set(next: State): void {
  state = next;
  for (const l of listeners) l();
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const read = (): State => state;

/** Start over for a gym the panel just moved to. */
function enterGym(key: string): void {
  current = key;
  if (state.key !== key) set({ key, rules: undefined, app: undefined });
}

/** The reminders page's answer (loaded or just saved): every screen follows the birthday switch at once. */
export function noteAutoReminders(key: string, a: RemindersAnswer): void {
  noted += 1;
  enterGym(key);
  set({ ...state, rules: a.settings });
  if (state.app === undefined) void ask(key);
}

async function ask(key: string): Promise<void> {
  if (asking === key) return;
  asking = key;
  const notedAtStart = noted;
  try {
    const [sw, app] = await Promise.allSettled([api.getAutoReminders(key), api.listAppMembers(key)]);
    if (current !== key) return; // the owner moved to another gym meanwhile
    if (sw.status === 'rejected' && !isNoSuchFunction(sw.reason)) console.warn('[ForgeErr] automatic birthday wish: the switch', sw.reason);
    if (app.status === 'rejected') console.warn('[ForgeErr] automatic birthday wish: the app members', app.reason);
    // A failure is an answer too (null): the screens keep the old behaviour until the next read, 5 minutes on.
    // The owner saved the switch while this read was out: what he saved wins over this older answer.
    const rules = noted !== notedAtStart ? state.rules : sw.status === 'fulfilled' ? sw.value.settings : null;
    set({ key, rules, app: app.status === 'fulfilled' ? app.value : null });
  } finally {
    if (asking === key) asking = null;
  }
}

/** F687: "Try again" on a page that needs them. Done when they were read, or when that failed again. Never throws. */
export async function readAutoAgain(key: string): Promise<void> {
  enterGym(key);
  await ask(key);
}

/** The two answers for the gym on screen, read again while a screen uses them. */
function useAnswers(): { key: string | null; s: State } {
  const { session } = useAuth();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const s = useSyncExternalStore(subscribe, read, read);
  useEffect(() => {
    if (!key) return undefined;
    enterGym(key);
    if (state.rules === undefined || state.app === undefined) void ask(key);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void ask(key);
    }, FRESH_MS);
    return () => window.clearInterval(timer);
  }, [key]);
  return { key, s };
}

/** answer.ts AutoWish for the gym on screen (its members not archived, as the server counts them). */
export function useAutoWish(): AutoWish {
  const { memberViews } = useCrm();
  const { key, s } = useAnswers();
  return useMemo<AutoWish>(() => {
    if (!key) return null;
    if (s.key !== key || s.rules === undefined) return 'waiting';
    if (s.rules?.birthday.on !== true) return null;
    if (s.app === undefined) return 'waiting';
    if (s.app === null) return null;
    return autoWishIds(memberViews, s.app);
  }, [key, s, memberViews]);
}

/** The members whose app was seen in the past 7 days, by the server's own rule; null = not known. */
function useReach(key: string | null, s: State, memberViews: readonly MemberView[]): ReadonlySet<string> | null {
  return useMemo(() => (key && s.key === key && s.app ? autoWishIds(memberViews, s.app.filter((a) => Date.now() - a.lastSeen < APP_SEEN_MS)) : null), [key, s, memberViews]);
}

/** R-1392: does this member's own app send the same message by itself (logic/appSends.ts)? Not known: false. */
export function useAppSends(): (kind: MessageKind, view: MemberView) => boolean {
  const { memberViews, snapshot, today } = useCrm();
  const { key, s } = useAnswers();
  const reach = useReach(key, s, memberViews);
  const days = useMemo(() => feeDays(snapshot.memberships, snapshot.payments, today), [snapshot.memberships, snapshot.payments, today]);
  const rules = key && s.key === key ? s.rules : null;
  return useCallback((kind, view) => appSends(kind, view, rules, reach, today, days.get(view.member.id)), [rules, reach, today, days]);
}

/**
 * The one reminder that this member's own phone shows today. `reachedOnly`: null for a member whose app was not seen; for the
 * page that got no answer about who has the app (D8). With an answer of the server, ask without it.
 */
export type AutoTodayRule = (view: MemberView, reachedOnly?: boolean) => MessageKind | null;

/**
 * F687 (D5): what the phones send by themselves today. 'waiting' = not read yet, the page stays grey. 'failed' = the switches
 * or the app members were not read: then the page sends nothing in the app, or somebody could be told twice.
 */
export function useAutoToday(): 'waiting' | 'failed' | AutoTodayRule {
  const { memberViews, snapshot, today } = useCrm();
  const { key, s } = useAnswers();
  const reach = useReach(key, s, memberViews);
  const days = useMemo(() => feeDays(snapshot.memberships, snapshot.payments, today), [snapshot.memberships, snapshot.payments, today]);
  return useMemo(() => {
    if (!key) return 'failed';
    if (s.key !== key || s.rules === undefined || s.app === undefined) return 'waiting';
    const { rules } = s;
    if (rules === null || reach === null) return 'failed';
    return (view, reachedOnly = false) => (reachedOnly && !reach.has(view.member.id) ? null : autoToday(view, rules, days.get(view.member.id), today));
  }, [key, s, reach, days, today]);
}
