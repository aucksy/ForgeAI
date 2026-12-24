/**
 * F438 plan B (owner, 19 Dec 2026 21:03 IST: "of course B - not sure why there was a need to ask.. its the plan we
 * finalized"; 20:45 IST, on the board: "In 1 saved routine scenario, the saved single routine is not visible" and
 * "we are mixing two different journeys here"). Fails on the old code: routinesLayout did not exist, 1 routine drew the
 * open short card above the routine (its Start below the screen at his settings), and with 2 routines the closed
 * "Train by body part" row sat between the routine rows and New routine / Find a plan, with the folders after it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { routinesLayout } from '@/tracker/lib/bodyPartCard';

const tab = readFileSync(join(__dirname, '../../src/tracker/components/WorkoutRoutines.tsx'), 'utf8');

describe('F438 plan B: one whole Routines section, "Train by body part" closed', () => {
  it('his case: 1 routine -> the closed row on top (his order), then the section with the routine and its Start', () => {
    expect(routinesLayout('short', 1, false)).toBe('bodyFirst');
    expect(tab).toContain('{layout === \'bodyFirst\' ? <BodyPartCard size="closed"');
  });

  it('his case: 2 routines or more -> the whole section first, then the closed row', () => {
    expect(routinesLayout('short', 2, false)).toBe('routinesFirst');
    expect(routinesLayout('short', 9, false)).toBe('routinesFirst');
    expect(tab).toContain('{layout === \'routinesFirst\' ? <BodyPartCard size="closed"');
  });

  it('no journey is split: the closed row never sits between the routine rows and New routine / Find a plan', () => {
    const rows = tab.indexOf('{tidy && !showAll ? (');
    const buttons = tab.indexOf('{buttons}');
    const after = tab.indexOf('{layout === \'routinesFirst\' ? <BodyPartCard');
    expect(rows).toBeGreaterThan(0);
    expect(buttons).toBeGreaterThan(rows);
    expect(tab.slice(rows, buttons)).not.toContain('<BodyPartCard');
    expect(after).toBeGreaterThan(tab.indexOf('{tidy && !showAll ? null : folders == null && loadFailed ? ('));
  });

  it('no routine shows twice: the folders show only after the heading link, and the rows hide then', () => {
    expect(tab).toContain('{tidy && !showAll ? null : folders == null && loadFailed ? (');
    expect(tab).toContain("{showAll ? 'Show less' : allRoutines.length > ROUTINES_FIRST_CAP ? `See all ${allRoutines.length}` : 'See folders'}");
  });

  it('still works: a new member, a routine starter, loading and an open workout keep the tab as before', () => {
    expect(routinesLayout('full', 0, false)).toBe('none');
    expect(routinesLayout('slim', 4, false)).toBe('none');
    expect(routinesLayout(null, 4, false)).toBe('none');
    expect(routinesLayout('short', 4, true)).toBe('none');
    expect(tab).toContain('{!active && bodySize && !tidy ? <BodyPartCard size={bodySize}');
  });

  it('negative: no test-only layout switch is left in the app', () => {
    expect(tab).not.toContain('useLabLayout');
    expect(readFileSync(join(__dirname, '../../src/app/qa-plan.tsx'), 'utf8')).not.toContain('p.layout');
  });
});
