/**
 * One screen crashing must never close the whole app: the boundary catches it, logs it with
 * console.error (the phone test's JS-error scan), shows the calm fallback, and "Try again"
 * mounts the screen afresh. Driven without a renderer (the node lane has no React Native), by
 * calling the class's React lifecycle directly.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { isValidElement, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui', () => ({
  Card: () => null,
  GhostButton: () => null,
  PrimaryButton: () => null,
  Screen: () => null,
}));
vi.mock('expo-router', () => ({ router: { canGoBack: () => false, back: vi.fn(), replace: vi.fn() } }));

import {
  SCREEN_CRASH_BODY,
  SCREEN_CRASH_HELP,
  SCREEN_CRASH_TITLE,
  SCREEN_CRASH_UNSAVED,
  screenCrashBody,
  ScreenCrashFallback,
  ScreenErrorBoundary,
} from '@/components/ScreenErrorBoundary';
import { clearAllSaveProblems, clearSaveProblem, reportActionProblem, reportSaveProblem, useSaveProblem } from '@/components/saveProblemStore';

afterEach(() => {
  vi.restoreAllMocks();
  clearAllSaveProblems();
});

function boundaryWith(child: ReactElement) {
  const b = new ScreenErrorBoundary({ children: child });
  // A minimal setState so the lifecycle can be driven by hand.
  b.setState = ((u: unknown) => {
    const next = typeof u === 'function' ? (u as (s: typeof b.state) => object)(b.state) : u;
    b.state = { ...b.state, ...(next as object) };
  }) as typeof b.setState;
  return b;
}

describe('ScreenErrorBoundary', () => {
  it('says the calm words', () => {
    expect(SCREEN_CRASH_TITLE).toBe('Something went wrong on this screen.');
    expect(SCREEN_CRASH_BODY).toBe('Your workout is safe.');
    expect(SCREEN_CRASH_HELP).toBe('If this happens again, write to contact@mettleup.fit.');
    expect(readFileSync(resolve(__dirname, '../../src/components/ScreenErrorBoundary.tsx'), 'utf8')).toContain('{SCREEN_CRASH_HELP}');
  });

  it('R-1145: while a save fails it never says "safe"; after the save it does again', () => {
    const now = (): string => screenCrashBody(useSaveProblem.getState());
    expect(now()).toBe(SCREEN_CRASH_BODY);
    reportSaveProblem(new Error('database or disk is full'));
    expect(SCREEN_CRASH_UNSAVED).toBe('Your newest sets may not be saved yet. Tap "Try again" and keep the app open.');
    expect(now()).toBe(SCREEN_CRASH_UNSAVED);
    clearSaveProblem();
    expect(now()).toBe(SCREEN_CRASH_BODY);
    reportActionProblem('finish', new Error('x'));
    expect(now()).toBe(SCREEN_CRASH_UNSAVED);
    // The fallback reads this rule live, so the line changes while it is on the screen.
    expect(readFileSync(resolve(__dirname, '../../src/components/ScreenErrorBoundary.tsx'), 'utf8')).toContain('useSaveProblem(screenCrashBody)');
  });

  it('draws the screen while nothing is wrong', () => {
    const child = { type: 'Child' } as unknown as ReactElement;
    const b = boundaryWith(child);
    const out = b.render() as ReactElement<{ children: unknown }>;
    expect(out.props.children).toBe(child);
  });

  it('a crash shows the fallback (not the app closing) and is logged with console.error', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const b = boundaryWith({ type: 'Child' } as unknown as ReactElement);
    const boom = new Error('cannot read x of undefined');

    b.setState(ScreenErrorBoundary.getDerivedStateFromError(boom) as never);
    b.componentDidCatch(boom, { componentStack: '\n    in Records' });

    const out = b.render() as ReactElement;
    expect(isValidElement(out)).toBe(true);
    expect(out.type).toBe(ScreenCrashFallback);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('ScreenErrorBoundary'), boom, expect.stringContaining('Records'));
  });

  it('"Try again" mounts the screen afresh (a new key), so it does not keep the broken state', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const b = boundaryWith({ type: 'Child' } as unknown as ReactElement);
    const before = (b.render() as ReactElement).key;
    b.setState(ScreenErrorBoundary.getDerivedStateFromError(new Error('x')) as never);

    const fallback = b.render() as ReactElement<{ onRetry: () => void }>;
    fallback.props.onRetry();

    const after = b.render() as ReactElement;
    expect(after.type).not.toBe(ScreenCrashFallback);
    expect(after.key).not.toBe(before);
  });
});
