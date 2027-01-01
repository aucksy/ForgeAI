/**
 * R-1060 (onboarding night build, 15 Dec 2026): the no-gym path, the Gym tab door and Find my gym, exactly as the
 * approved onboarding prototype (screens gymDoor e2, verify in find mode, checking, findNone; scenarios G, K, P) and
 * the main chat's decisions D1, D9, D15, D16, D22, D23 plus the 360 review's G1-G7.
 * Each "Sees / Must NOT see" line and user path is a check here. iPhone and Android answers are both checked (the
 * pure helpers take the phone as an argument; vitest itself runs as Android).
 * Loose imports: the helpers are new in R-1060 (tests first, before they exist).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const src = (p: string): string => {
  const f = join(__dirname, '../../src', p);
  return existsSync(f) ? readFileSync(f, 'utf8') : '';
};
type AnyMod = Record<string, unknown>;
const load = async (p: string): Promise<AnyMod> => (await import(/* @vite-ignore */ p)) as AnyMod;
const call = <T>(m: AnyMod, name: string, ...a: unknown[]): T => (m[name] as (...x: unknown[]) => T)(...a);

const DAY = 86_400_000;

describe('R-1060 remembered gym (D1, G4)', () => {
  it('saves and reads back a clean gym; bad text is nothing', async () => {
    const m = await load('@/onboarding/pendingGym');
    const raw = JSON.stringify({ joinCode: 'cc 12ab', gymName: ' Crispy Curves ', accountId: 'u1', savedAt: 5 });
    expect(call(m, 'parsePendingGym', raw)).toEqual({ joinCode: 'CC12AB', gymName: 'Crispy Curves', accountId: 'u1', savedAt: 5 });
    expect(call(m, 'parsePendingGym', '')).toBeNull();
    expect(call(m, 'parsePendingGym', '{bad')).toBeNull();
    expect(call(m, 'parsePendingGym', JSON.stringify({ joinCode: 'ABC', gymName: 'X', savedAt: 1 }))).toBeNull();
  });

  it('shows only to the same signed-in account, with no gym, for 60 days', async () => {
    const m = await load('@/onboarding/pendingGym');
    const p = { joinCode: 'CC12AB', gymName: 'Crispy Curves', accountId: 'u1', savedAt: 1_000 };
    const shown = (o: { inGym: boolean; accountId: string | null; nowMs: number }) => call<boolean>(m, 'pendingGymShown', p, o);
    expect(shown({ inGym: false, accountId: 'u1', nowMs: 1_000 + DAY })).toBe(true);
    // Must NOT see: another account, signed out, already in a gym, older than 60 days.
    expect(shown({ inGym: false, accountId: 'u2', nowMs: 1_000 + DAY })).toBe(false);
    expect(shown({ inGym: false, accountId: null, nowMs: 1_000 + DAY })).toBe(false);
    expect(shown({ inGym: true, accountId: 'u1', nowMs: 1_000 + DAY })).toBe(false);
    expect(shown({ inGym: false, accountId: 'u1', nowMs: 1_000 + 61 * DAY })).toBe(false);
    expect(call(m, 'pendingGymShown', { ...p, accountId: null }, { inGym: false, accountId: null, nowMs: 2_000 })).toBe(false);
  });

  it('its card says Join <gym> and Verify with WhatsApp, and opens that gym’s join screen', async () => {
    const m = await load('@/onboarding/pendingGym');
    expect(call(m, 'pendingGymWords', 'Crispy Curves')).toEqual({
      title: 'Join Crispy Curves',
      body: 'Verify your number with WhatsApp to join Crispy Curves.',
      button: 'Verify with WhatsApp',
      otherGym: 'Join a different gym',
    });
    expect(call(m, 'pendingGymPath', { joinCode: 'CC12AB' })).toBe('/j/CC12AB?from=door');
    expect(typeof m.savePendingGym).toBe('function');
    expect(typeof m.clearPendingGym).toBe('function');
  });

  it('the door reads it on focus and draws it above the join card', () => {
    const s = src('shop/ShopScreen.tsx');
    expect(s).toContain('readPendingGym(');
    expect(s.indexOf('PendingGymCard')).toBeGreaterThan(-1);
    expect(s.indexOf('<PendingGymCard')).toBeLessThan(s.indexOf('<JoinGymCard scan'));
  });
});

describe('R-1060 Gym tab door (SPEC e2), both phones', () => {
  it('Android names MettleUp Plus; iPhone without its payments does not (G2, J14)', async () => {
    const m = await load('@/onboarding/connectGym');
    expect(call(m, 'gymDoorLine', false, false)).toBe(
      'If your gym uses MettleUp gym software, verify your membership. You get every MettleUp Plus feature free while your gym plan is active.',
    );
    expect(call(m, 'gymDoorLine', true, false)).toBe(
      'If your gym uses MettleUp gym software, verify your membership. You get every MettleUp feature free while your gym plan is active.',
    );
    expect(call(m, 'gymDoorLine', true, true)).toBe(call(m, 'gymDoorLine', false, false));
  });

  it('R-1405: a member with MettleUp Plus for life never reads that the free features end with a gym plan', async () => {
    const m = await load('@/onboarding/connectGym');
    for (const [iphone, live] of [[false, false], [true, false], [true, true]] as const) {
      expect(call(m, 'gymDoorLine', iphone, live, true)).toBe('If your gym uses MettleUp gym software, verify your membership.');
    }
    const card = src('components/settings/JoinGymCard.tsx');
    expect(card).toContain("useMemberAccess().why === 'gift'");
    expect(card).toContain('gymDoorLine(onIphone(), iphonePaymentsLiveHere(), gift)');
  });

  it('words in the prototype order', async () => {
    const m = await load('@/onboarding/connectGym');
    const w = m.GYM_DOOR as Record<string, string | string[]>;
    expect(w.title).toBe('Join your gym');
    expect(w.verify).toBe('Verify with my phone number');
    expect(w.verifyHint).toBe('Use the number you gave your gym. It takes one WhatsApp message.');
    expect(w.perksTitle).toBe('With your gym in the app');
    expect(w.perks).toEqual([
      'Your trainer’s workout plans, right on your Workout tab.',
      'Your membership: your plan, its end date and the days left.',
      'Send questions or feedback to your gym.',
    ]);
    expect(w.noGym).toBe('No gym? Everything else works without one.');
    const c = m.CONNECT_GYM as Record<string, string>;
    expect(c.scan).toBe('Scan the QR code at your gym');
    expect(c.typeCode).toBe('Type a gym code');
  });

  it('the join card: Verify with my phone number first (to Find my gym), then scan, then Type a gym code', () => {
    const s = src('components/settings/JoinGymCard.tsx');
    const verify = s.indexOf('GYM_DOOR.verify}');
    expect(verify).toBeGreaterThan(-1);
    expect(s).toContain("findGymPath()");
    expect(verify).toBeLessThan(s.indexOf('label={CONNECT_GYM.scan}'));
    expect(s.indexOf('label={CONNECT_GYM.scan}')).toBeLessThan(s.indexOf('{CONNECT_GYM.typeCode}'));
  });

  it('No gym? then Recommend MettleUp to my gym; the old title and body are gone (D24)', async () => {
    const s = src('shop/ShopScreen.tsx');
    expect(s.indexOf('GYM_DOOR.noGym')).toBeGreaterThan(-1);
    expect(s.indexOf('GYM_DOOR.noGym')).toBeLessThan(s.indexOf('RECOMMEND_BUTTON'));
    expect(s).not.toMatch(/RECOMMEND_TITLE|RECOMMEND_BODY/);
    const r = await load('@/shop/recommendGym');
    expect(call(r, 'recommendMessage')).toBe(
      'Hi! I track my workouts with MettleUp. Our gym can use it too, free for members: https://gyms.mettleup.fit/?from=member',
    );
    expect(r.RECOMMEND_TITLE).toBeUndefined();
  });
});

describe('R-1060 Find my gym (verify, find mode), both phones', () => {
  it('prototype words, the true privacy line (D22), no "runs today"', async () => {
    const m = await load('@/shop/findGym');
    const w = m.FIND_GYM as Record<string, unknown>;
    expect(w.title).toBe('Find my gym');
    expect(w.intro).toBe('We look for your number on the member lists of gyms that use MettleUp. We only show you your own gym.');
    expect(w.privacy).toBe('We use your number only to find you on your gym’s member list. If you join, your gym keeps it with your member record.');
    expect(w.phonePlaceholder).toBe('e.g. 98765 43210');
    expect(w.checking).toBe('Verifying your number…');
    expect(w.checkingSub).toBe('This takes a few seconds.');
    expect(m.FIND_PHONE_ERROR).toBe('Type your 10-digit mobile number.');
    const all = JSON.stringify(w);
    expect(all).not.toMatch(/runs today|second way back in|Tell my gym/);
    expect(all).not.toMatch(/\bcheck(s|ing)? (your|the|this) number/i);
  });

  it('iPhone asks for the gym (P, D15, G1): Find your gym, scan, Type a gym code, Skip', async () => {
    const m = await load('@/shop/findGym');
    const w = m.FIND_GYM as Record<string, string>;
    expect(w.titleIphoneCode).toBe('Find your gym');
    // join-one-journey A3 (F481): the page also opens for a person who never scanned a code, so the words changed.
    expect(w.introIphoneCode).toBe(
      'Does your gym use MettleUp? Type the phone number that you gave your gym, and we find it. If you scanned a QR code before you installed the app, scan it again: the App Store does not pass it on.',
    );
    expect(w.scanAgain).toBe('Scan the QR code at your gym');
    const s = src('app/find-gym.tsx');
    expect(s).toContain("from === 'iphonecode'");
    expect(s).toContain('FIND_GYM.scanAgain');
    expect(s).toContain('CONNECT_GYM.typeCode');
    expect(s).toContain('FIND_GYM.skip');
  });

  it('no gym found (findNone): it asks for the gym, never says that the gym is not on MettleUp (join-one-journey B1, F482)', async () => {
    const m = await load('@/shop/findGym');
    const w = m.FIND_GYM as Record<string, unknown>;
    expect(w.noneTitle).toBe('Which gym do you train at?');
    expect((w.noneBody as (p: string) => string)('98765 43210')).toBe(
      // The number stays on one line (a space that does not break).
      'No gym on MettleUp has 98765\u00A043210 on its member list. If your gym uses MettleUp, scan its QR code or type its code. Then you can ask the desk to add you.',
    );
    expect(w.tryAnother).toBe('Try another number');
    expect(w.notNow).toBe('Not now');
    expect(w.noneSmall).toBe('Everything else works without a gym. Your workouts are saved to your account.');
    // D24 removal: no gym name / city boxes, no lead, no "Tell my gym".
    const s = src('app/find-gym.tsx');
    expect(s).not.toMatch(/gymNameLabel|cityLabel|sendGymLead|tellGymMessage/);
    expect(s).toContain('RECOMMEND_BUTTON');
  });

  it('no gym found: scan first, then type a code, another number, recommend, "Not now" (join-one-journey B1)', () => {
    const s = src('app/find-gym.tsx');
    const card = s.slice(s.indexOf("step.kind === 'none' ? ("), s.indexOf('<BubbleRoom />'));
    const order = [
      '{FIND_GYM.noneTitle}',
      '{FIND_GYM.noneBody(showMobile(phone))}',
      '<PrimaryButton label={CONNECT_GYM.scan} icon="camera" onPress={scan} testID="find-gym-none-scan" />',
      '<GhostButton label={CONNECT_GYM.typeCode} onPress={typeCode} testID="find-gym-none-code" />',
      '<GhostButton label={FIND_GYM.tryAnother} onPress={restart} testID="find-gym-try-another" />',
      '<GhostButton label={RECOMMEND_BUTTON} icon="send" oneLine onPress={recommend} testID="find-gym-recommend" />',
      'testID="find-gym-not-now"',
      '{FIND_GYM.noneSmall}',
    ].map((t) => card.indexOf(t));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // The iPhone's own ask gets the same card; its "Not now" opens the Workout tab, as its Skip and Back do.
    expect(card).toContain("onPress={() => router.replace(iphoneCode ? '/workout' : '/shop')} testID=\"find-gym-not-now\"");
  });

  it('the scanner takes the place of the page: the old question never stays under the join (both scan buttons)', () => {
    const s = src('app/find-gym.tsx');
    expect(s).toMatch(/const scan = \(\): void => router\.replace\('\/scan'\);/);
    expect(s).toContain('<GhostButton label={FIND_GYM.scanAgain} icon="camera" onPress={scan} testID="find-gym-scan-again" />');
    expect(s).not.toContain("router.push('/scan')");
    // With no camera, the scanner's own "Type a gym code" opens the Gym tab, where the code box is: the page under the
    // scanner can be the Workout tab now.
    const scanner = src('shop/ScanPosterScreen.tsx');
    expect(scanner).toMatch(/askForCodeBox\(inGym\);\s*router\.replace\('\/shop'\);/);
  });

  it('the code box opens over a remembered gym (join-one-journey B1)', async () => {
    const p = await load('@/shop/scanPoster');
    expect(call(p, 'peekCodeBoxAsk')).toBe(false);
    call(p, 'askForCodeBox');
    // The door looks and leaves the ask; the join card takes it one time.
    expect(call(p, 'peekCodeBoxAsk')).toBe(true);
    expect(call(p, 'peekCodeBoxAsk')).toBe(true);
    expect(call(p, 'takeCodeBoxAsk')).toBe(true);
    expect(call(p, 'peekCodeBoxAsk')).toBe(false);
    const g = await load('@/onboarding/pendingGym');
    expect(call<{ joinCard: boolean }>(g, 'doorParts', { remembered: true, otherOpen: false, addedYou: false }).joinCard).toBe(false);
    expect(call<{ joinCard: boolean }>(g, 'doorParts', { remembered: true, otherOpen: true, addedYou: false }).joinCard).toBe(true);
    const s = src('shop/ShopScreen.tsx');
    const door = s.slice(s.indexOf('function JoinGymDoor'), s.indexOf('function PendingGymCard'));
    expect(door).toMatch(/useFocusEffect\(\s*useCallback\(\(\) => \{\s*if \(peekCodeBoxAsk\(\)\) openOther\(\);\s*\}, \[openOther\]\),\s*\);/);
    // The remembered gym is read a moment later, so the join card can be on screen first and take the ask: it tells the door.
    expect(door).toContain('{parts.joinCard ? <JoinGymCard scan onCodeBox={openOther} help={!parts.pending} /> : null}');
    const card = src('components/settings/JoinGymCard.tsx');
    expect(card).toMatch(/if \(!takeCodeBoxAsk\(\)\) return;\s*setTyping\(true\);\s*onCodeBox\?\.\(\);\s*\}, \[onCodeBox\]\)/);
  });

  it('a found gym opens the join screen straight away (no "You are a member of" card); several: Pick your gym', async () => {
    const m = await load('@/shop/findGym');
    const w = m.FIND_GYM as Record<string, unknown>;
    expect(w.foundTitle).toBeUndefined();
    expect(w.pickTitle).toBe('Pick your gym');
    const s = src('app/find-gym.tsx');
    expect(s).toContain('router.replace(');
    expect(s).not.toContain('FIND_GYM.foundTitle');
  });

  it('while the number is being verified there is no way out on either phone (D8): Android Back held, iPhone swipe off', () => {
    const s = src('app/find-gym.tsx');
    expect(s).toContain("BackHandler.addEventListener('hardwareBackPress', () => true)");
    expect(s).toContain('navigation.setOptions({ gestureEnabled: !checking })');
    expect(s).toContain("const checking = step.kind === 'checking'");
  });

  it('the first-name box shows only when the name is unknown or the gym has another name (D9, G3)', async () => {
    const m = await load('@/shop/findGym');
    expect(call(m, 'findNameBoxShown', { knownName: 'Priya', nameCheck: false })).toBe(false);
    expect(call(m, 'findNameBoxShown', { knownName: '', nameCheck: false })).toBe(true);
    expect(call(m, 'findNameBoxShown', { knownName: 'Priya', nameCheck: true })).toBe(true);
    expect((m.FIND_GYM as Record<string, string>).nameCheck).toBe(
      'Your gym may have saved a different first name for you. Type the first name your gym uses for you, then tap “Verify with WhatsApp”.',
    );
    // The server says "on a list, but under another first name": never a wrong "not on MettleUp".
    expect(call(m, 'findAnswerFrom', { ok: true, gyms: [], nameCheck: true })).toEqual({ ok: true, gyms: [], nameCheck: true });
    expect(call(m, 'findAnswerFrom', { ok: true, gyms: [] })).toEqual({ ok: true, gyms: [], nameCheck: false });
  });

  it('Find my gym opens on both phones whatever the plan switch (I17)', () => {
    expect(src('app/find-gym.tsx')).not.toContain('PlusPageGate');
  });
});

describe('R-1060 no Connect your gym page (G46, G49, D16)', () => {
  it('Start training lands on the Workout tab, with or without a gym (R-1103 #1 replaces D16\'s Gym tab door)', async () => {
    const m = await load('@/onboarding/connectGym');
    expect(call(m, 'afterSetupPath', { inGym: false })).toBe('/workout');
    expect(call(m, 'afterSetupPath', { inGym: true })).toBe('/workout');
    // U-M2: a "From Hevy / Strong" pick at the welcome keeps her on the Workout tab, where its import opens.
    expect(call(m, 'afterSetupPath', { inGym: false, importing: true })).toBe('/workout');
    expect(call(m, 'afterSetupPath', { inGym: false, importing: false })).toBe('/workout');
    expect(call(m, 'findGymPath')).toBe('/find-gym');
    expect(call(m, 'findGymPath', 'iphonecode')).toBe('/find-gym?from=iphonecode');
  });

  it('Must NOT see: the Connect your gym page, on either phone, for anyone', async () => {
    const m = await load('@/onboarding/connectGym');
    for (const platform of ['android', 'ios']) {
      for (const why of ['trial', 'free', 'gym']) {
        expect(call(m, 'connectGymAfterWelcome', { justWelcomed: true, platform, inGym: false, keptCode: null, why })).toBe(false);
      }
    }
    // An old link to the page lands on the Gym tab door: no dead end.
    expect(src('app/connect-gym.tsx')).toMatch(/<Redirect href="\/shop"/);
  });
});
