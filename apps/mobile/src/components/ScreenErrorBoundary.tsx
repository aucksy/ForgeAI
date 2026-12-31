/**
 * One screen crashing must never close the whole app.
 *
 * `ScreenErrorBoundary` wraps every screen of the root navigator (src/app/_layout.tsx, through
 * the Stack's `screenLayout`). When a screen throws while drawing, only THAT screen is swapped
 * for a calm full-screen message; the navigator, the other screens and every store stay alive.
 * The live workout draft lives in its store and in the database, not in the screen, so nothing
 * the member logged is touched — "Try again" simply draws the screen afresh. While a save fails, the
 * words say so (R-1145).
 *
 * `ScreenCrashFallback` is the same message on its own, used by the root `ErrorBoundary`
 * export for a crash in the layout itself.
 *
 * Every crash is logged with console.error so the phone test's JS-error scan sees it.
 */
import { router } from 'expo-router';
import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Card, GhostButton, PrimaryButton, Screen } from '@/components/ui';
import { color, space, type } from '@/theme/tokens';

import { useSaveProblem } from './saveProblemStore';

export const SCREEN_CRASH_TITLE = 'Something went wrong on this screen.';
export const SCREEN_CRASH_BODY = 'Your workout is safe.';
/** R-1145: a save failed and its line is up, so "safe" is not known. */
export const SCREEN_CRASH_UNSAVED = 'Your newest sets may not be saved yet. Tap "Try again" and keep the app open.';

/** R-1301: under the buttons, for a screen that crashes again. An address: the crash can be in the layout, with no page to open. */
export const SCREEN_CRASH_HELP = 'If this happens again, write to contact@mettleup.fit.';

/** The line under the title, from the save state (saveProblemStore.ts). PURE. */
export function screenCrashBody(s: { message: string | null }): string {
  return s.message !== null ? SCREEN_CRASH_UNSAVED : SCREEN_CRASH_BODY;
}

export function logScreenCrash(error: unknown, componentStack?: string | null): void {
  console.error('[ScreenErrorBoundary] a screen crashed:', error, componentStack ?? '');
}

export interface ScreenCrashFallbackProps {
  onRetry: () => void;
  /** Called after "Go back" / "Go to Workout" navigates, so the boundary lets the screen draw again. */
  onLeave?: () => void;
  /** Hide the navigation buttons (the root layout itself crashed: there is no navigator). */
  noNavigation?: boolean;
}

function canGoBack(): boolean {
  try {
    return router.canGoBack();
  } catch {
    return false;
  }
}

export function ScreenCrashFallback({ onRetry, onLeave, noNavigation }: ScreenCrashFallbackProps) {
  const body = useSaveProblem(screenCrashBody);
  const back = !noNavigation && canGoBack();
  const leave = (go: () => void) => () => {
    try {
      go();
    } catch (e) {
      console.error('[ScreenErrorBoundary] could not leave the screen:', e);
    }
    onLeave?.();
  };

  return (
    <Screen>
      <Card>
        <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
          {SCREEN_CRASH_TITLE}
        </Text>
        <Text
          style={{
            fontFamily: type.body,
            fontSize: type.size.sub,
            color: color.inkSecondary,
            lineHeight: 20,
            marginTop: space.sm,
          }}
        >
          {body}
        </Text>
        <View style={{ marginTop: space.lg, gap: space.sm }}>
          <PrimaryButton label="Try again" onPress={onRetry} testID="screen-error-boundary-try-again" />
          {back ? <GhostButton label="Go back" onPress={leave(() => router.back())} /> : null}
          {noNavigation ? null : <GhostButton label="Go to Workout" onPress={leave(() => router.replace('/workout'))} />}
        </View>
        <Text selectable style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, lineHeight: 18, marginTop: space.lg }}>
          {SCREEN_CRASH_HELP}
        </Text>
      </Card>
    </Screen>
  );
}

interface State {
  error: unknown;
  /** Bumped by "Try again" so the screen is mounted afresh rather than re-rendered. */
  attempt: number;
}

export class ScreenErrorBoundary extends Component<{ children?: ReactNode }, State> {
  state: State = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error ?? new Error('Unknown screen error') };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    logScreenCrash(error, info?.componentStack);
  }

  retry = (): void => {
    this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));
  };

  render() {
    if (this.state.error) return <ScreenCrashFallback onRetry={this.retry} onLeave={this.retry} />;
    return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
  }
}
