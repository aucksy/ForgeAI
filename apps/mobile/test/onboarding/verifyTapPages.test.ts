/**
 * verify-tap-answers (F580): the button that starts the WhatsApp step answers in its place, on every page that has it.
 *  (a) every page that starts the step draws the one shared button and keeps its page until the app has left;
 *  (b) one record for each running check, outside React, so two pages never disagree;
 *  (c) `here`: does the page still stay in place of the waiting card;
 *  (e) the welcome goes to the top when the verify page comes, never because a join is held (that is the tap).
 * The reader `joinAsksWhatsApp` (d) is proven in keptProof.test.ts, where the joins run for real.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ state: 'active', listeners: [] as ((s: string) => void)[] }));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return phone.state;
    },
    addEventListener: (_what: string, f: (s: string) => void) => {
      phone.listeners.push(f);
      return { remove: () => undefined };
    },
  },
}));

const SRC = resolve(__dirname, '../../src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8').replace(/\r\n/g, '\n');

/** Every .ts and .tsx file under src/, as "shop/InviteScreen.tsx". */
function files(dir = ''): string[] {
  return readdirSync(join(SRC, dir), { withFileTypes: true }).flatMap((e) => {
    const p = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

/** The names that a file imports, by their own name (an alias `startVerify as go` counts as startVerify). */
function imported(src: string): string[] {
  return [...src.matchAll(/^import\s+(?!type\b)[^;'"]*?\{([^}]*)\}\s*from\s*['"][^'"]+['"]/gm)].flatMap((m) =>
    m[1]
      .split(',')
      .map((n) => n.trim().split(/\s+as\s+/)[0].trim())
      .filter(Boolean),
  );
}

const STARTERS = ['startCheck', 'startVerify', 'startJoinVerify', 'startBackFind'];
/** The two engine files: no page. */
const ENGINE = ['shop/findGymApi.ts', 'onboarding/gymFirstApi.ts'];
const JOIN_QUIET = 'onboarding/components/JoinQuiet.tsx';

/** What is missing on a page that starts the WhatsApp step; [] = nothing. */
function missing(path: string, src: string): string[] {
  const names = imported(src);
  const out: string[] = [];
  const hosts = src.includes('<JoinQuiet');
  if (!hosts && !names.includes('VerifyTapButton')) out.push('the shared button VerifyTapButton');
  // JoinQuiet gets `here` from the page that draws it, so each of those pages must have the tracker.
  if (path !== JOIN_QUIET && !names.includes('useWaCheck') && !names.includes('useVerifyHere')) out.push('the tracker (useWaCheck or useVerifyHere)');
  if (path === JOIN_QUIET && !/\n {2}here: boolean;/.test(src)) out.push('the prop `here`');
  for (const el of src.split('<JoinQuiet').slice(1)) if (!/^[^<]*?\bhere=\{here\}/.test(el)) out.push('here={here} on <JoinQuiet>');
  return out;
}

describe('(a) every page that starts the WhatsApp step', () => {
  const all = files().filter((p) => !ENGINE.includes(p)).map((p) => ({ p, src: read(p) }));
  const pages = all.filter(({ src }) => src.includes('<JoinQuiet') || imported(src).some((n) => STARTERS.includes(n)));

  it('finds the seven page files, so the finder is not blind', () => {
    expect(pages.map((x) => x.p).sort()).toEqual([
      'app/find-gym.tsx',
      'components/settings/PhoneBackup.tsx',
      'onboarding/components/JoinQuiet.tsx',
      'onboarding/components/WelcomePhone.tsx',
      'onboarding/components/WelcomeScreen.tsx',
      'shop/InviteScreen.tsx',
      'shop/VerifyMembership.tsx',
    ]);
  });

  it('draws the shared button and keeps its page until the app has left', () => {
    expect(pages.map(({ p, src }) => ({ p, missing: missing(p, src) })).filter((x) => x.missing.length > 0)).toEqual([]);
  });

  it('negative: a page with an alias, with its own button, or without the tracker is found', () => {
    expect(imported("import { a, startVerify as go } from '@/x';")).toContain('startVerify');
    expect(missing('app/new.tsx', "import { startVerify } from '@/x';")).toHaveLength(2);
    expect(missing('app/new.tsx', "import { VerifyTapButton } from '@/y';")).toEqual(['the tracker (useWaCheck or useVerifyHere)']);
    expect(missing('app/new.tsx', "import { useVerifyHere } from '@/y';\n<JoinQuiet code={c} />")).toEqual(['here={here} on <JoinQuiet>']);
  });

  it('the shared button: the words above it, the spinner with "Opening WhatsApp…", and one voice for the reader', () => {
    const b = read('onboarding/components/VerifyTapButton.tsx');
    expect(b).toMatch(/<InlineError message=\{error\} \/>\s*<View[^]*?<PrimaryButton/);
    // The page does not move under her finger: while it waits, the button keeps the height from before the tap.
    expect(b).toMatch(/if \(!busy\) restHeight\.current = e\.nativeEvent\.layout\.height;/);
    expect(b).toMatch(/minHeight=\{busy && restHeight\.current > 0 \? restHeight\.current : undefined\}/);
    expect(b).toContain('const opening = busy && opensWhatsApp;');
    expect(b).toContain('label={opening ? WA_CHECK_WORDS.opening : label}');
    expect(b).toContain('loading={busy}');
    expect(b).toContain('useAnnounce(opening ? WA_CHECK_WORDS.opening : null);');
  });
});

describe('(b) one record for each running check', () => {
  const say = (s: string): void => {
    phone.state = s;
    phone.listeners.forEach((f) => f(s));
  };
  let n = 0;
  let id = '';
  beforeEach(() => {
    phone.state = 'active';
    id = `chk-${++n}`;
  });

  it('two readers of one check always get the same record, and hear of each change', async () => {
    const t = await import('@/onboarding/waCheckTrack');
    let heard = 0;
    const stop = t.subscribe(() => (heard += 1));
    expect(t.trackFor(id)).toBe(t.trackFor(id));
    say('background');
    expect(heard).toBe(1);
    expect(t.trackFor(id)).toBe(t.trackFor(id));
    stop();
    say('active');
    expect(heard).toBe(1);
  });

  it('WhatsApp in front: gone, and it stays gone after the return', async () => {
    const t = await import('@/onboarding/waCheckTrack');
    expect(t.trackFor(id)).toMatchObject({ away: { away: false, backAt: null }, gone: false });
    say('background');
    expect(t.trackFor(id)).toMatchObject({ away: { away: true, backAt: null }, gone: true });
    say('active');
    expect(t.trackFor(id).gone).toBe(true);
    expect(t.trackFor(id).away.backAt).not.toBe(null);
  });

  it('the iPhone question: inactive and then active is a return, and not gone', async () => {
    const t = await import('@/onboarding/waCheckTrack');
    t.trackFor(id);
    say('inactive');
    expect(t.trackFor(id)).toMatchObject({ away: { away: true, backAt: null }, gone: false });
    say('active');
    expect(t.trackFor(id).gone).toBe(false);
    expect(t.trackFor(id).away.backAt).not.toBe(null);
  });

  it('WhatsApp covered the app before the first look: the state now counts', async () => {
    const t = await import('@/onboarding/waCheckTrack');
    phone.state = 'background';
    expect(t.trackFor(id)).toMatchObject({ away: { away: true, backAt: null }, gone: true });
  });

  it('a new check starts new, and does not touch the one of a page behind it', async () => {
    const t = await import('@/onboarding/waCheckTrack');
    t.trackFor(id);
    say('background');
    say('active');
    const old = t.trackFor(id);
    expect(t.trackFor(`${id}-new`)).toMatchObject({ away: { away: false, backAt: null }, gone: false });
    expect(t.trackFor(id)).toBe(old);
  });

  it('a check that ended is forgotten: the made-up check of a test build has the same id each time', async () => {
    const t = await import('@/onboarding/waCheckTrack');
    t.trackFor(id);
    say('background');
    say('active');
    t.dropTrack(id);
    expect(t.trackFor(id)).toMatchObject({ away: { away: false, backAt: null }, gone: false });
  });
});

describe('(c) here: the page stays in place of the card', () => {
  const T = 1_000_000;
  const at = (away: { away: boolean; backAt: number | null }, gone: boolean) => ({ id: 'x', away, gone, lineAt: null });
  const FRONT = { away: false, backAt: null };

  it('front, and the iPhone question over the app: the page stays', async () => {
    const { checkView } = await import('@/onboarding/waCheckTrack');
    expect(checkView(at(FRONT, false), T + 100, false, T)).toEqual({ phase: 'opening', here: true });
    expect(checkView(at({ away: true, backAt: null }, false), T + 9_000, false, T)).toEqual({ phase: 'opening', here: true });
  });

  it('WhatsApp in front: the card is ready behind it; the return says "Verifying your number…"', async () => {
    const { checkView } = await import('@/onboarding/waCheckTrack');
    expect(checkView(at({ away: true, backAt: null }, true), T + 100, false, T)).toEqual({ phase: 'opening', here: false });
    expect(checkView(at({ away: false, backAt: T + 5_000 }, true), T + 5_010, false, T)).toEqual({ phase: 'checking', here: false });
    expect(checkView(at({ away: false, backAt: T + 5_000 }, false), T + 5_010, false, T)).toEqual({ phase: 'checking', here: false });
  });

  it('still in front after 4 seconds, a problem, or a phone that could not save: the card with "Open WhatsApp"', async () => {
    const { checkView } = await import('@/onboarding/waCheckTrack');
    expect(checkView(at(FRONT, false), T + 4_000, false, T)).toEqual({ phase: 'send', here: false });
    expect(checkView(at(FRONT, false), T + 100, true, T)).toEqual({ phase: 'send', here: false });
    expect(checkView(at(FRONT, false), T + 100, false, null)).toEqual({ phase: 'send', here: false });
    expect(checkView(null, T, false, T)).toEqual({ phase: 'opening', here: false });
  });

  it('that card stays: "Open WhatsApp" on it never brings the join page back', async () => {
    const t = await import('@/onboarding/waCheckTrack');
    t.trackFor('card-1');
    t.cardShown('card-1');
    expect(t.checkView(t.trackFor('card-1'), T + 5_010, false, T + 5_000)).toEqual({ phase: 'opening', here: false });
  });
});

describe('(f) the number stays the one that she verifies: the box takes no change while the tap works or the wait stands', () => {
  /** What lets the number of a page change while it waits; [] = nothing. */
  function loose(src: string): string[] {
    const boxes = src.split('<TextInput').slice(1).map((b) => b.split('/>')[0]).filter((b) => b.includes('phoneBoxProps()'));
    if (boxes.length === 0) return ['no number box found'];
    const out: string[] = [];
    if (!src.includes('const wait = busy || here;')) out.push('const wait = busy || here;');
    for (const b of boxes) {
      if (!b.includes('editable={!wait}')) out.push('editable={!wait}');
      if (!/onChangeText=\{\(t\) => \{\s*if \(wait\) return;/.test(b)) out.push('if (wait) return;');
    }
    return out;
  }
  const PAGES = [JOIN_QUIET, 'shop/VerifyMembership.tsx', 'app/find-gym.tsx', 'onboarding/components/WelcomePhone.tsx', 'components/settings/PhoneBackup.tsx'];

  it.each(PAGES)('%s', (p) => {
    expect(loose(read(p))).toEqual([]);
  });

  it('negative: a box that can be typed in while it waits is found', () => {
    expect(loose('const wait = busy || here; <TextInput value={n} onChangeText={(t) => setN(t)} {...phoneBoxProps()} />')).toEqual(['editable={!wait}', 'if (wait) return;']);
    expect(loose('<View />')).toEqual(['no number box found']);
  });
});

describe('JoinQuiet: the order of a tap, and where its words stand', () => {
  const q = read(JOIN_QUIET);
  const tap = q.slice(q.indexOf('const join = async'), q.indexOf("if (face === 'loading')"));
  const order = (...parts: string[]): number[] => parts.map((p) => tap.indexOf(p));

  it('name, number, then the spinner, then the 18+ tick and the age, and only then "Opening WhatsApp…"', () => {
    const at = order('nameCheck(first, last)', '!typed.ok', 'setBusy(true)', 'await tapQuestions(', 'terms.check()', 'beforeJoin?.()', 'setOpens(!verified', 'await startBackFind(', 'await startJoinVerify(', 'setBusy(false)');
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(tap.indexOf('try {')).toBeLessThan(tap.indexOf('terms.check()'));
  });

  it('a second tap in the same frame does nothing: a ref is read first, and cleared at the end', () => {
    expect(tap).toMatch(/^const join = async \(\): Promise<void> => \{\s*if \(working\.current \|\| wait \|\| /);
    expect(tap).toMatch(/finally \{\s*working\.current = false;\s*setBusy\(false\);/);
  });

  it('the tap has taken the name and the sharing choices, so none of them can change while the button waits', () => {
    for (const id of ['join-quiet-first', 'join-quiet-last']) {
      const at = q.indexOf(`testID="${id}"`);
      expect(q.slice(q.lastIndexOf('<TextInput', at), at)).toContain('editable={!wait}');
    }
    const all = q.indexOf('testID="join-quiet-benefits-all"');
    expect(q.slice(q.lastIndexOf('<Switch', all), all)).toContain('disabled={wait}');
    const one = q.indexOf('<FeatureSwitch');
    expect(q.slice(one, q.indexOf('/>', one))).toContain('disabled={wait}');
    const row = read('shop/TermsSheetParts.tsx');
    expect(row).toContain('disabled={disabled}');
  });

  it('only a tap that asks WhatsApp says so: not on the verified look, not with a kept proof, not after the join', () => {
    expect(tap).toContain('setOpens(!verified && !keep?.joined && joinAsksWhatsApp(code, number));');
    expect(tap.indexOf('setOpens(false);')).toBeLessThan(tap.indexOf('nameCheck(first, last)'));
  });

  it('one line of words: at the number box when the page opens, at the button after a tap; never both', () => {
    expect(q).toContain('<InlineError message={tapped ? null : shownError} />');
    expect(q).toContain('error={tapped ? shownError : null}');
    expect(tap).toContain('useGymFirst.setState({ error: null });');
  });

  it('a missing name: its words stand under the name boxes, and the first empty box gets the focus', () => {
    expect(q.indexOf('<InlineError message={nameError} />')).toBeGreaterThan(q.indexOf('testID="join-quiet-last"'));
    expect(q.indexOf('<InlineError message={nameError} />')).toBeLessThan(q.indexOf('testID="join-quiet-phone-verified"'));
    expect(q).toContain('(first.trim() ? lastBox : firstBox).current?.focus();');
  });

  it('repair c: the line and "Join <gym>" follow the rule of the join on both hosts, until the proof ends', () => {
    expect(q).toContain('const noWhatsApp = !verified && !!code && !joinAsksWhatsApp(code, number);');
    expect(q).toMatch(/if \(proofEnds == null\) return;\s*const t = setTimeout\([\s\S]{0,120}clearTimeout\(t\);\s*\}, \[proofEnds\]\);/);
  });
});

describe('VerifyMembership: the form stays until the app has left', () => {
  const v = read('shop/VerifyMembership.tsx');
  it('the shown step is drawn; everything else keeps the step of the store', () => {
    expect(v).toContain("const shownStep = here ? 'form' : step;");
    expect(v).toContain('const shows = verifyShows(shownStep, start != null);');
    expect(v).toContain("phase={step === 'waiting' ? phase : 'checking'}");
  });
  it('a second tap in the same frame does nothing, and only a tap that asks WhatsApp says so', () => {
    const go = v.slice(v.indexOf('const go = async'), v.indexOf('testID="verify-membership"'));
    expect(go).toMatch(/if \(working\.current \|\| wait\) return;\s*working\.current = true;/);
    expect(go).toMatch(/finally \{\s*working\.current = false;\s*setBusy\(false\);/);
    expect(go).toContain('setOpens(verifyNumber(number).ok && joinAsksWhatsApp(null, number));');
  });
});

describe('InviteScreen: the join page stays until the app has left', () => {
  const i = read('shop/InviteScreen.tsx');
  it('only what is drawn follows the shown step; Back and the effects keep the step of the store', () => {
    expect(i).toContain("const shownProgress = inviteProgress({ heldHere, step: here ? 'form' : step, switching, joined: held?.joined === true });");
    expect(i).toMatch(/\) : shownProgress && look\.state === 'found' \? \(\s*<VerifyMembership/);
    // Drawn: the page, and its title.
    expect(i.split('shownProgress')).toHaveLength(4);
    expect(i).toContain("if (!progress) return leave(router, '/shop');");
    expect(i).toContain("const backWaits = progress && (step === 'saving'");
  });
  it('a first join stays on its page while WhatsApp opens; a switch, and a member who is in the gym, stay on the verify page', async () => {
    const { inviteProgress } = await import('@/onboarding/joinVerified');
    const shown = (here: boolean, step: string, more = {}) => inviteProgress({ heldHere: true, step: here ? 'form' : step, switching: false, joined: false, ...more });
    expect(shown(true, 'waiting')).toBe(false);
    expect(shown(false, 'waiting')).toBe(true);
    expect(shown(true, 'waiting', { switching: true })).toBe(true);
    expect(shown(true, 'waiting', { joined: true })).toBe(true);
  });
});

/** The pages with a check of their own: the form and the waiting card never show together, and never neither. */
const formOrCard = (src: string): void => {
  expect(src).toMatch(/const \{ phase, here \} = useWaCheck\(\w+, error, openedAt\);/);
  expect(src).toContain("const formShown = step.kind === 'form' || here;");
  expect(src).toMatch(/\{formShown \? \(/);
  expect(src).toMatch(/\{step\.kind === 'waiting' && !here \? \(\s*<WaCheckWaiting/);
};

describe('WelcomePhone: the form stays until the app has left', () => {
  const p = read('onboarding/components/WelcomePhone.tsx');
  it('the form or the card', () => formOrCard(p));
  it('"Opening WhatsApp…" only after the number, the name and the 18+ tick', () => {
    const go = p.slice(p.indexOf('const goOnce = async'), p.indexOf('const go = ()'));
    expect(go.indexOf('setOpens(false);')).toBeGreaterThan(go.indexOf('SIGN_IN_NAME_ERROR'));
    expect(go.indexOf('setOpens(true);')).toBeGreaterThan(go.indexOf('await agreement.check()'));
    expect(go).toMatch(/setOpens\(true\);\s*const r = await startCheck\(mobile, '(signin|find)'\);/);
  });
});

describe('Find my gym: the form stays until the app has left', () => {
  const p = read('app/find-gym.tsx');
  it('the form or the card', () => formOrCard(p));
  it("the iPhone's own ask: scan, code and Skip stay with the form", () => {
    expect(p).toMatch(/\{formShown && iphoneCode \? \([\s\S]{0,260}testID="find-gym-scan-again"/);
  });
  it('"Opening WhatsApp…" only after the number and the name, and never for the made-up answer of a test build', () => {
    const go = p.slice(p.indexOf('const goOnce = async'), p.indexOf('const go = ()'));
    expect(go.indexOf('setOpens(false);')).toBeGreaterThan(go.indexOf('FIND_NAME_ERROR'));
    expect(go.indexOf('setOpens(true);')).toBeGreaterThan(go.indexOf('noteQaProof(mobile);'));
    expect(go).toMatch(/setOpens\(true\);\s*const r = await startCheck\(mobile, '(signin|find)'\);/);
  });
});

describe('Phone backup in Settings: the form stays until the app has left', () => {
  const p = read('components/settings/PhoneBackup.tsx');
  const go = p.slice(p.indexOf('const goOnce = async'), p.indexOf('const go = ()'));
  it('the form or the card', () => {
    expect(p).toContain('const { phase, here } = useWaCheck(start, error, openedAt);');
    expect(p).toMatch(/if \(start && !here\) \{\s*return \(\s*<WaCheckWaiting/);
  });
  it('the spinner before the 18+ tick is read, inside the try that clears it; "Opening WhatsApp…" only after the tick', () => {
    const at = ['SIGN_IN_PHONE_ERROR', 'setOpens(false);', 'setStarting(true);', 'try {', 'await before()', 'if (!stillHere()) return;', 'setOpens(true);', 'await startCheck(mobile, ', 'finally {', 'setStarting(false);'].map((x) => go.indexOf(x));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it("must not: the account's own work (another sign-in) never says that WhatsApp opens", () => {
    expect(p).toContain('const busy = starting || accountBusy;');
    expect(p).toContain('opensWhatsApp={(starting && opens) || here}');
    expect(p).toContain('busyLine={accountBusy ? PHONE_ACCOUNT_WORDS.saving : null}');
  });
});

describe('(e) the jump of the welcome', () => {
  const w = read('onboarding/components/WelcomeScreen.tsx');

  it('goes to the top when the verify page comes, on its two branches, and not when a join is held', () => {
    expect(w).not.toContain('[joinedCode]');
    const at = w.indexOf('const verifyPage = ');
    expect(at).toBeGreaterThan(0);
    const effect = w.slice(at, w.indexOf('joinBack.current', at));
    expect(effect).toMatch(/if \(!verifyPage\) return;\s*scrollRef\.current\?\.scrollTo\(\{ y: 0, animated: false \}\);/);
    expect(effect).toContain('}, [verifyPage]);');
  });

  it('the page is drawn by the same two conditions, from the step that is shown', () => {
    expect(w).toContain('const joinVerifyShown = !started && !otherView && joined != null && shownJoinView !== \'quiet\';');
    expect(w).toContain(') : joinVerifyShown && joined ? (');
    expect(w).toContain(') : backVerifyShown ? (');
    expect(w).toContain("const shownStep = here ? 'form' : joinStep;");
  });

  it('Back keeps the step of the store', () => {
    const back = w.slice(w.indexOf('joinBack.current =\n'), w.indexOf('joinBack.current =\n') + 700);
    expect(back).toContain("joined && joinView !== 'quiet'");
    expect(back).not.toContain('shown');
  });
});
