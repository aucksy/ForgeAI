/**
 * join-one-journey B2: a join that uses a kept number never opens WhatsApp, so the verify page has no running WhatsApp
 * message (`started` = false) while it joins. Every step of the page must draw something, with and without a message.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { verifySaysWhatsApp, verifyShows, type VerifyStep } from '@/shop/verifyMembership';

const page = readFileSync(resolve(__dirname, '../../src/shop/VerifyMembership.tsx'), 'utf8');

describe('what the verify page draws', () => {
  // Record: a new step does not compile here until it has its view.
  const want: Record<VerifyStep, { started: string; none: string }> = {
    form: { started: 'form', none: 'form' },
    waiting: { started: 'whatsapp', none: 'checking' },
    saving: { started: 'whatsapp', none: 'checking' },
    checking: { started: 'whatsapp', none: 'checking' },
    notOnList: { started: 'notOnList', none: 'notOnList' },
    found: { started: 'opening', none: 'opening' },
    taken: { started: 'taken', none: 'taken' },
  };
  for (const step of Object.keys(want) as VerifyStep[]) {
    it(`${step}: one view with a WhatsApp message, one without, never an empty page`, () => {
      expect(verifyShows(step, true)).toBe(want[step].started);
      expect(verifyShows(step, false)).toBe(want[step].none);
    });
  }
  it('the page has a drawing for each view', () => {
    const views = new Set(Object.values(want).flatMap((w) => [w.started, w.none]));
    for (const v of views) {
      // The WhatsApp card also asks for `start`, which the type check needs; verifyShows says 'whatsapp' only with it.
      expect(page).toMatch(new RegExp(`(shows|step) === '${v}'( && start)?( \\?|\\) \\{)`));
    }
  });
  it('the join with a kept number says "Verifying your number…" with a spinner', () => {
    const card = page.slice(page.indexOf("{shows === 'checking' ?"), page.indexOf("{shows === 'notOnList' ?"));
    expect(card).toContain('testID="verify-membership-checking"');
    expect(card).toContain('<ActivityIndicator');
    expect(card).toContain('{GYM_FIRST_WORDS.checking}');
  });
});

describe('the line "It takes one WhatsApp message"', () => {
  it('shows on the form and while a message runs; never when the join needs no WhatsApp', () => {
    expect(verifySaysWhatsApp('form', false)).toBe(true);
    expect(verifySaysWhatsApp('checking', true)).toBe(true);
    expect(verifySaysWhatsApp('checking', false)).toBe(false);
    expect(verifySaysWhatsApp('saving', false)).toBe(false);
    expect(verifySaysWhatsApp('found', false)).toBe(false);
    expect(verifySaysWhatsApp('notOnList', true)).toBe(false);
    expect(page).toContain('const subLine = verifySaysWhatsApp(shownStep, start != null, noWhatsApp) ? GYM_FIRST_WORDS.verifyBody(gymName) : title ? null : gymName;');
    // "Join <gym>" names the gym already, so the name does not stand under it a second time.
    expect(page).toContain('{subLine ? <Text ');
  });
  it('not on the form while the box holds a number that she verified a moment ago', () => {
    expect(verifySaysWhatsApp('form', false, true)).toBe(false);
    expect(verifySaysWhatsApp('form', false, false)).toBe(true);
    // A message that runs still says it.
    expect(verifySaysWhatsApp('waiting', true, true)).toBe(true);
  });
});

describe('"Switch to <gym>" with a number that she verified a moment ago (join-one-journey B2)', () => {
  const invite = readFileSync(resolve(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
  const door = readFileSync(resolve(__dirname, '../../src/app/verify-gym.tsx'), 'utf8');
  it('only the join page asks for the kept number; /verify-gym never does', () => {
    expect(invite).toContain('<VerifyMembership gymName={look.gym.gymName} joinCode={held?.code} onLater={switching ? stayOld : later} title={heldTitle} />');
    expect(door).toContain('<VerifyMembership ');
    expect(door).not.toContain('joinCode=');
    expect(page).toContain('const noWhatsApp = keptNumberTyped(number, joinCode ? (keptProof(joinCode)?.mobile ?? null) : null);');
  });
  it('the form says that WhatsApp is not needed, and its button says "Join <gym>"', () => {
    const form = page.slice(page.indexOf("{shows === 'form' ?"), page.indexOf("{shows === 'whatsapp'"));
    expect(form).toMatch(/\{noWhatsApp \? \(\s*<Text style=\{small\} testID="verify-membership-proof-kept">\s*\{JOIN_QUIET_WORDS\.proofKept\}/);
    expect(form).toContain('label={noWhatsApp ? JOIN_QUIET_WORDS.title(gymName) : GYM_FIRST_WORDS.verifyButton}');
    expect(form).toContain('{noWhatsApp ? null : <Text style={small}>{FIND_GYM.how}</Text>}');
  });
});

describe('one wait, one title: the invite page says "Join <gym>" as the welcome page does (design check, P2)', () => {
  const invite = readFileSync(resolve(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
  const welcome = readFileSync(resolve(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
  it('a held join has the title "Join <gym>"; a switch keeps its own page', () => {
    expect(welcome).toContain('title={held ? JOIN_QUIET_WORDS.title(joined.gymName) : undefined}');
    expect(invite).toContain("const heldTitle = shownProgress && !switching && look.state === 'found' ? JOIN_QUIET_WORDS.title(look.gym.gymName) : undefined;");
  });
  it('the header "Join your gym" goes when the page below has the title "Join <gym>"', () => {
    expect(invite).toContain("title={(quietVerified || quietFresh || heldTitle) && look.state === 'found' ? undefined : 'Join your gym'}");
  });
  it('R-1428: the join page has its video button on the row of the back arrow, and only once', () => {
    expect(invite).toContain('const quietShows = look.state === \'found\' && hydrated && !opening && !heldTitle && !quietVerified && quietFresh && Boolean(code);');
    expect(invite).toMatch(/right=\{\s*quietShows \? \(/);
    expect(invite).toContain('busy={quietWaits}');
    const quiet = readFileSync(resolve(__dirname, '../../src/onboarding/components/JoinQuiet.tsx'), 'utf8');
    expect(quiet).toContain("{verified || host === 'app' ? null : (");
  });
});
