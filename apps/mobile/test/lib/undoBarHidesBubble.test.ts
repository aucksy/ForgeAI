/**
 * R-704 escape (30 Nov 2026): after the round help bubble moved lower to its true spot, it sat on top of the
 * "Undo" word of the Undo bar (phone run 46401901623, rel-r482-a2-added-undo-bar.png: "Standing Calf Raise added to
 * your Legs routine. Undo" with the bubble over Undo). A member who tapped Undo opened "Help and feedback" instead,
 * and the routine change stayed. Owner's decision: while ANY Undo bar is on screen the bubble hides; it comes back
 * when the bar goes (about 6 s). It does not move up (it would jump).
 *
 * The family: every screen that draws an Undo bar goes through one wrapper (UndoBarSpot) that counts the bars on
 * screen, so no screen can draw one the bubble does not know about.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

import { showsFloatingButton } from '@/lib/feedbackButton';
import { useUndoBarsShowing } from '@/lib/undoBarsShowing';

const SRC = join(__dirname, '..', '..', 'src');

describe('the bubble hides while an Undo bar shows', () => {
  const base = { pathname: '/workout', enabled: true, keyboardOpen: false };

  it('no Undo bar: the bubble shows (unchanged)', () => {
    expect(showsFloatingButton({ ...base, undoBars: 0 })).toBe(true);
    expect(showsFloatingButton(base)).toBe(true);
  });
  it('one Undo bar on screen: the bubble is hidden, so a tap on Undo is an Undo', () => {
    expect(showsFloatingButton({ ...base, undoBars: 1 })).toBe(false);
  });
  it('two bars: still hidden', () => {
    expect(showsFloatingButton({ ...base, undoBars: 2 })).toBe(false);
  });
  it('an unread reply from the team does not bring it back over an Undo bar (it waits the 6 s)', () => {
    expect(showsFloatingButton({ ...base, enabled: false, unread: 2, undoBars: 1 })).toBe(false);
    expect(showsFloatingButton({ ...base, enabled: false, unread: 2, undoBars: 0 })).toBe(true);
  });
  it('on every screen that has the bubble (Body, Import, Settings, Workout tab)', () => {
    for (const pathname of ['/workout', '/measures', '/import', '/settings', '/']) {
      expect(showsFloatingButton({ ...base, pathname, undoBars: 0 })).toBe(true);
      expect(showsFloatingButton({ ...base, pathname, undoBars: 1 })).toBe(false);
    }
  });
});

describe('the count of Undo bars on screen (a count, so two bars cannot clear each other)', () => {
  it('a bar in, the count is 1; out, back to 0 and the bubble is back', () => {
    const release = useUndoBarsShowing.getState().hold();
    expect(useUndoBarsShowing.getState().count).toBe(1);
    release();
    expect(useUndoBarsShowing.getState().count).toBe(0);
  });
  it('two bars: the first going does not bring the bubble back while the second is up', () => {
    const a = useUndoBarsShowing.getState().hold();
    const b = useUndoBarsShowing.getState().hold();
    a();
    expect(useUndoBarsShowing.getState().count).toBe(1);
    expect(showsFloatingButton({ pathname: '/workout', enabled: true, keyboardOpen: false, undoBars: useUndoBarsShowing.getState().count })).toBe(false);
    b();
    expect(useUndoBarsShowing.getState().count).toBe(0);
  });
  it('a release called twice counts once (never below 0)', () => {
    const a = useUndoBarsShowing.getState().hold();
    a();
    a();
    expect(useUndoBarsShowing.getState().count).toBe(0);
  });
});

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p));
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

describe('family check: every Undo bar goes through UndoBarSpot', () => {
  const files = filesUnder(SRC).map((p) => ({ rel: relative(SRC, p).split(sep).join('/'), text: readFileSync(p, 'utf8') }));
  const outsideUi = files.filter((f) => !f.rel.startsWith('components/ui/') && f.rel !== 'components/UndoBarSpot.tsx');

  it('no file outside components/ui names UndoBar in its code (the wrapper tells the bubble to hide)', () => {
    // Comments may name it; code may not, in any form: { UndoBar }, UndoBar as Bar, UI.UndoBar, createElement(UndoBar).
    const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    const direct = outsideUi.filter((f) => /\bUndoBar\b/.test(code(f.text)));
    expect(direct.map((f) => f.rel)).toEqual([]);
  });
  it('the check itself catches each way of drawing one directly', () => {
    const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const bad of [
      "import { Card, UndoBar } from '@/components/ui';",
      "import { UndoBar as Bar } from '@/components/ui';",
      'return <UI.UndoBar message="x" />;',
      'createElement(UndoBar, props)',
    ]) {
      expect(/\bUndoBar\b/.test(code(bad)), bad).toBe(true);
    }
    expect(/\bUndoBar\b/.test(code("// an UndoBar's clock\nimport { UndoBarSpot } from '@/components/UndoBarSpot';"))).toBe(false);
  });
  it('the wrapper exists, draws the one UndoBar and holds the count while it is on screen', () => {
    const spot = readFileSync(join(SRC, 'components', 'UndoBarSpot.tsx'), 'utf8');
    expect(spot).toMatch(/<UndoBar\s/);
    expect(spot).toMatch(/useUndoBarsShowing\.getState\(\)\.hold\(\)/);
  });
  it('the screens that draw Undo bars use the wrapper', () => {
    for (const rel of ['app/(tabs)/workout.tsx', 'app/import/index.tsx', 'app/measures/index.tsx', 'components/settings/ProfileCard.tsx', 'app/session/active.tsx']) {
      expect(readFileSync(join(SRC, rel), 'utf8'), rel).toContain('<UndoBarSpot');
    }
  });
  it('the bubble host passes the count to the rule', () => {
    const host = readFileSync(join(SRC, 'components', 'feedback', 'FeedbackButton.tsx'), 'utf8');
    expect(host).toMatch(/useUndoBarsShowing\(\(s\) => s\.count\)/);
    expect(host).toMatch(/showsFloatingButton\(\{[^}]*undoBars[^}]*\}\)/);
  });
});
