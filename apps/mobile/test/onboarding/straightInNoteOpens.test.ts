/**
 * R-1303: "Open Profile" of the note about the two setup answers, to the end: the page that it opens is drawn for real,
 * has the goal and the experience, and its Back goes to the page before (the Workout tab). Before, only the address was
 * tested (straightInNoteCard.test.ts). Real test database, made-up member.
 */
import { createElement, type ComponentType } from 'react';
// Loads the made-up phone once, before the app's modules are fresh again.
import 'react-native';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { draw, phone, type Drawn } from '../helpers/draw';
import { bootRealApp } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => ({ went: [] as string[] }));
vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  const router = { push: (to: string) => void h.went.push(to), replace: (to: string) => void h.went.push(`replace ${to}`), back: () => void h.went.push('back'), canGoBack: () => true };
  return { useRouter: () => router, useNavigation: () => ({ addListener: () => () => undefined }), useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]) };
});
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  const kit = (await import('../helpers/draw')).kitPart();
  type Chip = { label: string; selected?: boolean };
  return { ...kit, Chip: (p: Chip) => el('Text', null, p.selected ? `chosen: ${p.label}` : p.label), LoadError: () => null, askConfirm: async () => false };
});
vi.mock('@/components/ui/useAnnounce', () => ({ useAnnounce: () => undefined }));
vi.mock('@/components/ui/Chip', () => ({ CHIP_TOUCH_SLOP: 4 }));
vi.mock('@/components/UndoBarSpot', () => ({ UndoBarSpot: () => null }));
vi.mock('@/components/NumberPadDone', () => ({ WithPadDone: (p: { children: (id: string | undefined) => unknown }) => p.children(undefined) }));
vi.mock('@/onboarding/store/onboardingStore', () => ({ useOnboarding: { getState: () => ({}) } }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/tracker/components/profile/Avatar', () => ({ Avatar: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/TrackerSheet', () => ({ SheetRow: () => null, TrackerSheet: () => null }));
vi.mock('@/tracker/services/profilePhoto', () => ({ keepPendingProfilePhoto: async () => null }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));

let open: Drawn[] = [];
beforeEach(() => {
  phone.reset();
  h.went = [];
});
afterEach(() => {
  for (const p of open) p.unmount();
  open = [];
});

it('the tap opens "Your profile" with the goal and the experience, and Back goes to the page before', async () => {
  await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding({
    name: 'Test Member', phoneE164: null, goal: 'muscle', experience: 'beginner', age: 30, heightCm: 175, gymName: '', bodyWeightKg: null,
    targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
  });
  await (await import('@/onboarding/straightInNote')).markStraightInNote('due');
  const { StraightInNoteCard } = await import('@/onboarding/components/StraightInNoteCard');
  const note = draw(createElement(StraightInNoteCard));
  open.push(note);
  await note.until(() => note.has('straight-in-note-card-open'));
  await note.tap('straight-in-note-card-open');
  expect(h.went).toEqual(['/edit-profile']);

  // The page of that address: the app's own file with this name.
  const pages: Record<string, () => Promise<{ default: ComponentType }>> = { '/edit-profile': () => import('@/app/edit-profile') };
  const page = draw(createElement((await pages[h.went[0]]()).default));
  open.push(page);
  await page.until(() => page.words().includes('chosen: Build muscle'));
  expect(page.words()).toContain('Your profile');
  expect(page.words()).toContain('chosen: New to lifting');
  await page.tap('screen-back');
  expect(h.went).toEqual(['/edit-profile', 'back']);
});
