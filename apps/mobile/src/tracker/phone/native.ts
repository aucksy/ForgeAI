/**
 * The native piece for "around the phone" (v0.27.0): `modules/forge-phone` (Kotlin) — Health
 * Connect and the home-screen widgets. Null on the web, in tests and on a build without it;
 * every caller then simply does nothing.
 */
import { Platform } from 'react-native';

export type GymShortcutResult = 'asked' | 'updated' | 'none' | 'unsupported' | 'no-logo' | 'failed';

export interface ForgePhone {
  healthStatus(): 'available' | 'update' | 'unavailable';
  healthGranted(): Promise<boolean>;
  /**
   * 24 Oct 2026: each of ForgeAI's two Health Connect permissions on its own (null = no Health
   * Connect). Rejects when Health Connect could not be asked. Absent on builds before it.
   */
  healthAccess?(): Promise<{ exercise: boolean; calories: boolean; weight?: boolean; steps?: boolean; sleep?: boolean } | null>;
  healthRequest(): boolean;
  /** F55 / F62 / R-344: ask only for reading weight, steps and/or sleep. Absent on builds before it. */
  healthRequestRead?(kinds: ('weight' | 'steps' | 'sleep')[]): boolean;
  /** F55: weigh-ins from `sinceMs` on, oldest first; null = not allowed. Rejects on a failure. */
  healthReadWeights?(sinceMs: number): Promise<HealthWeightRecord[] | null>;
  /**
   * R-344: sleep sessions that ENDED between the two times (epoch ms), oldest first; null = not allowed.
   * Rejects on a failure. Absent on builds before it. Kept in memory only: never stored or sent.
   */
  healthReadSleep?(fromMs: number, toMs: number): Promise<HealthSleepSession[] | null>;
  /** F62: today's steps in the phone's time zone; null = not allowed. Rejects on a failure. */
  healthStepsToday?(): Promise<number | null>;
  /** Take back every Health Connect permission MettleUp holds. False = nothing could be removed. */
  healthRevokeAll?(): Promise<boolean>;
  healthOpenSettings(): boolean;
  healthWrite(json: string): Promise<number>;
  healthDelete(id: string): Promise<boolean>;
  widgetSave(json: string): boolean;
  widgetCount(): number;
  /** R-320: widgets of one kind on the home screen; absent on older builds (count them all instead). */
  widgetCountOf?(kind: 'today' | 'week' | 'gym'): number;
  widgetPin(kind: 'today' | 'week' | 'gym'): boolean;
  /** Audit Phase 9: the app icon's long-press shortcuts (JSON list of `AppShortcut`); absent on older builds. */
  shortcutsSave?(json: string): boolean;
  /**
   * 15 Oct 2026: the NEXT launch's start-up screen — plain (no ForgeAI logo) while in a branded gym.
   * Android 13+; absent on older builds.
   */
  splashPlain?(plain: boolean): 'set' | 'reset' | 'unsupported';
  /** Light mode (9 Nov 2026): the navigation bar's buttons dark (light look) or light. Absent on older builds. */
  systemBars?(light: boolean): boolean;
  /**
   * R-440: the newest pop-up window's (React Native Modal's) status-bar and navigation-bar icons follow
   * the app's look (dark on light). React Native's StatusBar only reaches the main window. Absent on older builds.
   */
  modalBars?(light: boolean): boolean;
  /** OWNER-INBOX #11: Android can pin a shortcut on the home screen (8.0+, a launcher that allows it). */
  gymShortcutSupported?(): boolean;
  /**
   * Draws the gym's logo as a home-screen shortcut and asks Android to pin it, or redraws the pinned
   * one. ask=false only redraws a pinned one ('none' when there is none). `bg` (T74): the gym's
   * colours "#rrggbb,#rrggbb" (may be ''), used only behind a see-through logo.
   */
  gymShortcutPin?(name: string, logoUrl: string, bg: string, ask: boolean): Promise<GymShortcutResult>;
  /** Left the gym: grey out the pinned shortcut with this line. */
  gymShortcutOff?(message: string): boolean;
  /**
   * 0.56.0: the app store that installed the app ("com.android.vending" = Google Play), or null when
   * Android does not say. Absent on builds before it.
   */
  installerPackage?(): string | null;
  /** R-878: the cameras the phone declares and really has (src/lib/cameraCheck.ts). Absent on older builds. */
  cameraFacts?(): { saysBack: boolean; saysFront: boolean; back: number; front: number; total: number; error: string | null } | null;
  /** v0.28.0: an export shared to ForgeAI (copied into the app's cache), taken once. */
  takeSharedFile(): Promise<{ uri: string; name: string; type: string } | { error: 'too_big' | 'unreadable' } | null>;
  addListener(event: 'onSharedFile', cb: () => void): { remove: () => void };
  /** R-260: what Google Play says about a newer version (null: not a Play copy, or Play cannot say). */
  playUpdateCheck?(): Promise<PlayUpdateInfo | null>;
  /** R-782: Google Play's install referrer text ("gym=RAMS01"), or null. Absent on builds before it. */
  installReferrer?(): Promise<string | null>;
  /**
   * R-917 / R-912 (F324): the referrer text plus when Play began this install (epoch ms, null when Play does
   * not say), or null when Play cannot answer. Absent on builds before it (then use installReferrer).
   */
  installReferrerDetails?(): Promise<{
    referrer: string | null;
    installBeginMs: number | null;
    /** R-966: when the gym link was tapped, and both times on Google's clock (absent on builds before R-966). */
    clickMs?: number | null;
    installBeginServerMs?: number | null;
    clickServerMs?: number | null;
  } | null>;
  /**
   * join-one-journey A1 (F483): the same with the kind of Play's answer and the phone's own first-install time (both
   * for every kind), or null when the app has no context yet. Absent on builds before it (then installReferrerDetails).
   */
  installReferrerAnswer?(): Promise<{
    answer: 'ok' | 'unavailable' | 'unsupported' | 'timeout' | 'error';
    referrer: string | null;
    installBeginMs: number | null;
    clickMs: number | null;
    installBeginServerMs: number | null;
    clickServerMs: number | null;
    firstInstallMs: number | null;
  } | null>;
  /** R-260: Google's update box; the download then runs while the app is used. */
  playUpdateStart?(): Promise<'accepted' | 'declined' | 'unavailable' | 'failed'>;
  /** R-260: install the downloaded update (the app restarts into it). */
  playUpdateFinish?(): boolean;
  /**
   * R-775 (D-66): true books Android's own alarm to install a finished Play download 15 minutes after
   * the app left the screen (it fires even with MettleUp paused); false calls it off. Absent before it.
   */
  playUpdateQuietInstall?(allowed: boolean): boolean;
  addListener(event: 'onPlayUpdate', cb: (e: { status: PlayUpdateStatus }) => void): { remove: () => void };
}

/** F55: one weigh-in read from Health Connect. */
export interface HealthWeightRecord {
  /** Health Connect's own id for the record. */
  id: string;
  /** Epoch ms. */
  timeMs: number;
  /** The record's offset from UTC in seconds; null when Health Connect has none. */
  offsetSec: number | null;
  kg: number;
}

/** R-344: one sleep session read from Health Connect (times in epoch ms). */
export interface HealthSleepSession {
  startMs: number;
  endMs: number;
  /** Health Connect's stages, when the tracker records them (stage = SleepSessionRecord.STAGE_TYPE_*). */
  stages: { startMs: number; endMs: number; stage: number }[];
}

export type PlayUpdateStatus = 'none' | 'pending' | 'downloading' | 'downloaded' | 'installing' | 'installed' | 'failed' | 'canceled';

export interface PlayUpdateInfo {
  available: boolean;
  /** Days since Play first offered this update to this phone (null: Play does not know yet). */
  staleDays: number | null;
  status: PlayUpdateStatus;
  versionCode: number;
}

let mod: ForgePhone | null | undefined;
export function phoneNative(): ForgePhone | null {
  if (mod !== undefined) return mod;
  mod = null;
  if (Platform.OS !== 'android') return mod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const core = require('expo-modules-core') as { requireOptionalNativeModule: (n: string) => unknown };
    mod = (core.requireOptionalNativeModule('ForgePhone') as ForgePhone | null) ?? null;
  } catch {
    mod = null;
  }
  return mod;
}
