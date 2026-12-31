/**
 * "Get started" (launch plan I5): a new gym's first steps (logic/getStarted.ts). The owner only.
 * R-526 (owner, 14 Nov 2026): out of Today into its own page, "Set up your gym" (/setup), with a progress ring on its
 * menu row while steps are left (the menu, the phone's More). The hand-ticked steps and "hidden" are kept in this
 * browser per gym (a convenience: losing them only shows the ring again). "Hidden" (the old "Hide this list") now
 * means: the menu row moves down to "Your gym"; the page itself always shows the list.
 * R-561 (owner, 15 Nov 2026: "If you move the set up your gym section at the bottom ... that progress tracker element
 * ... like 3 of 7 goes away. That should not happen."): the ring and "3/7" stay on the row wherever it sits, until
 * every step is done (`showProgress`).
 * R-1000 (A-63, owner, 12 Dec 2026): the choices are kept with the gym too (supabase 0155), so a second browser or a
 * new laptop shows the same ticks. This browser's copy stays (offline, the demo, a gym server without 0155). The
 * merge (logic/setupState.ts) runs once each time the admin app opens online, and again when the tab comes back to
 * the front (at most once a minute). Only the owner's browser sends; a change made here is sent at once.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { useAuth, useCan } from '../auth/AuthProvider';
import { useDemo } from '../demo/demoMode';
import { pageLive } from '../gympage/logic';
import { useWebPage } from '../gympage/pageState';
import { getStartedSteps, isAlsoPath, nextStepAfter, stepForPath, type OnlineState, type Step, type StepKey } from '../logic/getStarted';
import { EMPTY_SETUP, mergeSetup, sameSetup, setupFromServer, stampChanges, type SetupState } from '../logic/setupState';
import { fetchSetupState, saveSetupState, serverKeepsLocation } from '../setup/api';
import { progressShare, type SetupProgress } from '../logic/navGroups';
import { t } from '../lang/lang';
import { useCrm } from '../store';
import { Card, TOUCH, color, font, radius, space } from './kit';
import { navigate } from './router';
import { askSpotStep, openedSetup, shownSpotStep, subscribeSpotStep } from './spotStepStore';

const keyFor = (gymId: string) => `forgeai.getStarted.${gymId}`;
/** Said on this page when a step is ticked on another screen, so the menu's ring moves at once. */
const CHANGED = 'forgeai:getstarted';

/**
 * Hand ticks, "hidden" (the list moved down), and R-571's pageNotNow ("Not now" to the web page) and linkShared (the
 * gym's one link was shared). R-1000: hiddenAt and pageNotNowAt say when each was last changed by hand.
 */
type Saved = SetupState;

function readSaved(gymId: string): Saved {
  try {
    return setupFromServer(JSON.parse(localStorage.getItem(keyFor(gymId)) ?? 'null')) ?? EMPTY_SETUP;
  } catch (e) {
    console.warn('[get started] saved state unreadable', e);
    return EMPTY_SETUP;
  }
}

/** R-1000: the gym this admin app is signed in to online, and whether this browser may send (the owner's). */
interface SyncCtx {
  gymId: string;
  key: string;
  owner: boolean;
}
let syncCtx: SyncCtx | null = null;
/** Still the same gym and sign-in (the context object is made again when, say, the owner role is first known). */
const stillOn = (c: SyncCtx) => syncCtx !== null && syncCtx.key === c.key && syncCtx.gymId === c.gymId;
/** The sign-in already merged in this app run (once each time the admin app opens). */
let pulledKey: string | null = null;
let lastPull = 0;
let pulling = false;
let pullAgain = false;
/** The gym server has no 0155 yet: stop asking until the next app run. */
let serverMissing = false;
const PULL_GAP_MS = 60_000;

/**
 * Puts the gym's copy into this browser's; answers the merged copy. `afterSave`: the server already merged this
 * browser's copy (and capped a clock running ahead), so its two switches and their times are taken as they are.
 */
function absorb(gymId: string, server: Saved, afterSave = false): Saved {
  const local = readSaved(gymId);
  const union = mergeSetup(local, server);
  const merged = afterSave
    ? { ...union, hidden: server.hidden, hiddenAt: server.hiddenAt, pageNotNow: server.pageNotNow, pageNotNowAt: server.pageNotNowAt }
    : union;
  if (!sameSetup(merged, local)) writeLocal(gymId, merged);
  return merged;
}

/** R-1424: the server's mark "I can keep the tick location" may come late: the page then draws "Skip this step". */
let markWas = false;
function noteMark() {
  if (markWas === serverKeepsLocation()) return;
  markWas = serverKeepsLocation();
  tellChanged();
}

/** R-1424: the page of the step asks again when the mark is not known (the first read of this visit failed). */
export function readSetupAgain() {
  if (syncCtx && !serverKeepsLocation()) void pull(syncCtx);
}

function send(gymId: string, v: Saved) {
  const c = syncCtx;
  if (!c || c.gymId !== gymId || !c.owner || serverMissing) return;
  saveSetupState(c.key, v)
    .then((answer) => {
      noteMark();
      if (answer === null) serverMissing = true;
      else if (stillOn(c)) absorb(gymId, answer, true);
    })
    .catch((e) => console.warn('[get started] could not keep the choices with the gym', e));
}

async function pull(c: SyncCtx) {
  if (serverMissing) return;
  if (pulling) {
    // R-1000 review: another sign-in (a branch switch) while a read is on its way: read it once that one ends.
    pullAgain = true;
    return;
  }
  pulling = true;
  lastPull = Date.now();
  try {
    const server = await fetchSetupState(c.key);
    noteMark();
    if (server === null) {
      serverMissing = true;
      return;
    }
    if (!stillOn(c)) return;
    const merged = absorb(c.gymId, server);
    // This browser had choices the gym's copy lacks (made before R-1000, or offline): send them once.
    if (!sameSetup(merged, server)) send(c.gymId, merged);
  } catch (e) {
    console.warn('[get started] could not read the choices kept with the gym', e);
  } finally {
    pulling = false;
    if (pullAgain) {
      pullAgain = false;
      if (syncCtx && !stillOn(c)) void pull(syncCtx);
    }
  }
}

/** For tests: forget the sync state. */
export function resetSetupSyncForTests() {
  syncCtx = null;
  pulledKey = null;
  lastPull = 0;
  pulling = false;
  pullAgain = false;
  serverMissing = false;
  markWas = false;
}

/** A change made on this browser: kept here, and sent to the gym. */
function save(gymId: string, v: Saved) {
  writeLocal(gymId, v);
  send(gymId, v);
}

function writeLocal(gymId: string, v: Saved) {
  try {
    localStorage.setItem(keyFor(gymId), JSON.stringify(v));
  } catch (e) {
    console.warn('[get started] could not save', e);
  }
  tellChanged();
}

function tellChanged() {
  try {
    window.dispatchEvent(new Event(CHANGED));
  } catch (e) {
    console.warn('[get started] could not tell the menu', e);
  }
}

/**
 * Owner, 1 Nov 2026: the step the owner opened from the list, so its screen can offer "Next step".
 * Kept for this tab only (sessionStorage); losing it only hides the bar.
 */
const OPENED_KEY = 'forgeai.getStarted.opened';

function readOpened(): StepKey | null {
  try {
    return (sessionStorage.getItem(OPENED_KEY) as StepKey | null) ?? null;
  } catch (e) {
    console.warn('[get started] opened step unreadable', e);
    return null;
  }
}

/** Remember the step being worked on, so its screens can offer "Next step" or "Back to" it (this tab only). */
export function rememberOpened(key: StepKey) {
  try {
    sessionStorage.setItem(OPENED_KEY, key);
  } catch (e) {
    console.warn('[get started] could not keep the opened step', e);
  }
}

/** Open a step's screen, remembering it came from Set up your gym. */
function openStep(s: Step) {
  rememberOpened(s.key);
  navigate(s.path);
}

/** A step's words, in the language chosen on this device. */
const titleOf = (s: Step) => t(s.title);

/** Ticks a hand-ticked step from another screen (Branding ticks "logo and colours" once a look is saved). */
export function tickGetStarted(gymId: string, key: StepKey) {
  const v = readSaved(gymId);
  if (!v.ticked.includes(key)) save(gymId, { ...v, ticked: [...v.ticked, key] });
}

/** R-571: the gym's one link was shared (the journey, or Invite members' join card): part of "Let people ... online". */
export function noteLinkShared(gymId: string) {
  const v = readSaved(gymId);
  if (!v.linkShared) save(gymId, { ...v, linkShared: true });
}

/** R-571: the owner's own choice for the web page in the journey: true = "Not now" (or turned off). */
export function setPageNotNow(gymId: string, notNow: boolean) {
  const v = readSaved(gymId);
  if (v.pageNotNow !== notNow) save(gymId, stampChanges(v, { ...v, pageNotNow: notNow }, Date.now()));
}

export interface GetStartedState {
  steps: Step[];
  saved: Saved;
  /** The owner (the steps are the owner's jobs); staff never see the page or its row. */
  owner: boolean;
  allDone: boolean;
  progress: SetupProgress;
  /** Steps left and not moved down: the menu row sits at the top. */
  pending: boolean;
  /** R-561: steps left (the owner's): the menu row shows its ring and "3/7", at the top or moved down. */
  showProgress: boolean;
  /** R-1424: the gym's server can keep "Skip this step" of check-in by location (0235). */
  canSkipLocation: boolean;
  update: (next: Saved) => void;
}

/** The one place the steps are worked out: the page, the menu row and More read the same list. */
export function useGetStarted(): GetStartedState {
  const { snapshot } = useCrm();
  const owner = useCan()('eraseOrDemo');
  const gymId = snapshot.gym.gymId;
  const [saved, setSaved] = useState(() => readSaved(gymId));
  const [canSkipLocation, setCanSkip] = useState(serverKeepsLocation);
  const spot = useSyncExternalStore(subscribeSpotStep, () => shownSpotStep(gymId));
  // Another screen ticked a step (Branding, Staff, the poster), or another tab did: read it again.
  useEffect(() => {
    const again = () => {
      setCanSkip(serverKeepsLocation());
      const now = readSaved(gymId);
      setSaved((prev) => (JSON.stringify(prev) === JSON.stringify(now) ? prev : now));
    };
    again();
    window.addEventListener(CHANGED, again);
    window.addEventListener('storage', again);
    return () => {
      window.removeEventListener(CHANGED, again);
      window.removeEventListener('storage', again);
    };
  }, [gymId]);
  const update = useCallback(
    (next: Saved) => {
      const stamped = stampChanges(readSaved(gymId), next, Date.now());
      setSaved(stamped);
      save(gymId, stamped);
    },
    [gymId],
  );
  // R-571: "Let people find and join your gym online" for a gym that is online (not the demo). Its web page part only
  // while gym web pages are open and the gym's server has it (HQ's per-gym switch, 0090, removes it); it ticks itself
  // when the page is published, or after "Not now" and sharing the link.
  const web = useWebPage();
  const { session } = useAuth();
  const demo = useDemo() !== null;
  // R-1000: keep the choices with the gym while signed in online (never the demo).
  const syncKey = session?.online && !demo ? session.ownerKey : null;
  useEffect(() => {
    if (!syncKey) {
      syncCtx = null;
      return;
    }
    const c: SyncCtx = { gymId, key: syncKey, owner };
    syncCtx = c;
    if (pulledKey !== syncKey) {
      pulledKey = syncKey;
      void pull(c);
    }
    if (owner) askSpotStep(gymId, syncKey);
    const back = () => {
      if (document.visibilityState === 'visible' && owner) askSpotStep(gymId, syncKey, true);
      if (document.visibilityState === 'visible' && Date.now() - lastPull >= PULL_GAP_MS && syncCtx) void pull(syncCtx);
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [gymId, syncKey, owner]);
  const online: OnlineState | null =
    session?.online && !demo
      ? {
          pagePart: Boolean(web?.canEdit),
          published: pageLive(web?.page ?? null),
          takenDown: Boolean(web?.page?.hiddenByHq),
          pageNotNow: saved.pageNotNow === true,
          linkShared: saved.linkShared === true,
        }
      : null;
  // R-1424: check-in by location, only for a gym with one branch whose server has it.
  const location = online && owner && (spot === 'open' || spot === 'saved') ? { saved: spot === 'saved', skipped: saved.ticked.includes('location') } : null;
  const steps = getStartedSteps(snapshot, new Set(saved.ticked), online, location);
  const done = steps.filter((x) => x.done).length;
  const allDone = done === steps.length;
  return {
    steps,
    saved,
    owner,
    allDone,
    progress: { done, total: steps.length },
    pending: owner && !allDone && !saved.hidden,
    showProgress: owner && !allDone,
    canSkipLocation,
    update,
  };
}

/**
 * R-526: the set-up mark: a small ring, filled as far as the steps done, in the "done" green of the list's ticks. It
 * looks nothing like the orange number badges (things waiting) or the orange new-feature dots.
 */
export function ProgressRing({ progress, size = 16 }: { progress: SetupProgress; size?: number }) {
  const stroke = size <= 14 ? 2.5 : 3;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const share = progressShare(progress);
  return (
    <svg data-setup-ring="" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden style={{ flexShrink: 0, display: 'block' }}>
      {/* UAT (14 Nov 2026): a grey track all but vanished on the dark menu at 0 done; a faint green one reads as "to do". */}
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color.good} strokeOpacity={0.32} strokeWidth={stroke} />
      {share > 0 ? (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color.good}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * share} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      ) : null}
    </svg>
  );
}

/** "3 of 8 steps done", for screen readers beside the ring. */
export function progressWords(p: SetupProgress): string {
  return t('{done} of {total} steps done', { done: p.done, total: p.total });
}

/** R-526: the steps on the Set up your gym page (owner only; the page is owner-only too, permissions.ts). */
export function GetStartedList() {
  const { steps, saved, owner, allDone, progress, update } = useGetStarted();
  const gymId = useCrm().snapshot.gym.gymId;
  useEffect(() => openedSetup(gymId), [gymId]);
  if (!owner) return null;
  const link = { background: 'none', border: 'none', padding: 0, minHeight: TOUCH, cursor: 'pointer', fontFamily: font.body, fontSize: 14, fontWeight: 600, textAlign: 'left' } as const;

  return (
    <>
      <Card style={{ marginBottom: space.lg }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: space.sm, marginBottom: space.sm }}>
          <ProgressRing progress={progress} size={20} />
          <span style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700, color: allDone ? color.good : color.ink }}>
            {allDone ? t('All done. Your gym is ready for members.') : t('{done} of {total} done', { done: progress.done, total: progress.total })}
          </span>
        </div>
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid' }}>
          {steps.map((s, i) => (
            <li key={s.key} style={{ display: 'flex', alignItems: 'center', gap: space.md, padding: `${space.sm}px 0`, borderTop: `1px solid ${color.border}` }}>
              {/* R-85 (owner, 23 Oct 2026): the whole step opens the screen where it is done, not only its title. */}
              <button
                type="button"
                className="tap-row"
                onClick={() => openStep(s)}
                aria-label={s.done ? `${titleOf(s)} (${t('done')}). ${t('Open')}` : `${titleOf(s)}. ${t('Open')}`}
                style={{ flex: 1, minWidth: 0, minHeight: TOUCH, display: 'flex', alignItems: 'center', gap: space.md, background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', color: 'inherit', font: 'inherit' }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    flexShrink: 0,
                    display: 'grid',
                    placeItems: 'center',
                    fontFamily: font.body,
                    fontSize: 13,
                    fontWeight: 800,
                    background: s.done ? color.good : 'transparent',
                    border: s.done ? 'none' : `2px solid ${color.borderStrong}`,
                    color: s.done ? '#07080C' : color.inkSecondary,
                  }}
                >
                  {s.done ? '✓' : i + 1}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontFamily: font.body, fontSize: 15, fontWeight: 700, color: s.done ? color.inkSecondary : color.ink, textDecoration: s.done ? 'line-through' : 'none' }}>
                    {titleOf(s)}
                  </span>
                  <span style={{ display: 'block', fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>{t(s.hint)}</span>
                </span>
                <span aria-hidden style={{ fontFamily: font.body, fontSize: 20, color: color.inkMuted, flexShrink: 0 }}>›</span>
              </button>
              {s.manual && !s.done && (
                <button type="button" onClick={() => update({ ...saved, ticked: [...saved.ticked, s.key] })} style={{ ...link, color: color.inkSecondary, fontWeight: 400 }} aria-label={t('Mark “{step}” as done', { step: titleOf(s) })}>
                  {/* UAT A-14 (30 Oct 2026): a bare orange "Done" read as a status, not a button. */}
                  {t('Mark done')}
                </button>
              )}
            </li>
          ))}
        </ol>
      </Card>
      {/* The old "Hide this list": the row moves down to "Your gym" with its ring (and back), the steps stay here. */}
      {allDone ? null : saved.hidden ? (
        <button type="button" onClick={() => update({ ...saved, hidden: false })} style={{ ...link, color: color.accentBright }}>
          {t('Show this page at the top of the menu again')}
        </button>
      ) : (
        <div>
          <button type="button" onClick={() => update({ ...saved, hidden: true })} style={{ ...link, color: color.inkSecondary }}>
            {t('Move this page to the bottom of the menu')}
          </button>
          <p style={{ margin: 0, fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>
            {t('You can still open it from Your gym in the menu.')}
          </p>
        </div>
      )}
    </>
  );
}

/**
 * Owner, 1 Nov 2026: on a screen opened from the steps, a slim bar: "Next step: <title>" to the next step still to
 * do, and "Back to the list" (Set up your gym, R-526). Only while steps are left and the list is not moved down, for
 * the owner, and only on the opened step's own screen.
 */
export function NextStepBar({ path }: { path: string }) {
  const { steps, pending } = useGetStarted();
  const opened = readOpened();
  if (!pending || !opened) return null;
  const here = stepForPath(steps, path);
  if (!here || here.key !== opened) return null;
  const next = nextStepAfter(steps, here.key);
  // R-571: on a screen the journey sent the owner to (the web page editor, Settings, Payments): back to the journey.
  const sub = isAlsoPath(here, path);

  const linkStyle = {
    background: 'none',
    border: 'none',
    padding: 0,
    minHeight: TOUCH,
    cursor: 'pointer',
    fontFamily: font.body,
    fontSize: 14,
    textAlign: 'left',
  } as const;

  return (
    <nav
      aria-label={t('Set up your gym')}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        columnGap: space.lg,
        padding: `0 ${space.lg}px`,
        marginBottom: space.lg,
        border: `1px solid ${color.border}`,
        borderRadius: radius.md,
        background: color.surfaceSunken,
      }}
    >
      {sub ? (
        <button type="button" onClick={() => navigate(here.path)} style={{ ...linkStyle, fontWeight: 700, color: color.accentBright, minWidth: 0 }}>
          ‹ {t('Back to “{step}”', { step: titleOf(here) })}
        </button>
      ) : next ? (
        <button type="button" onClick={() => openStep(next)} style={{ ...linkStyle, fontWeight: 700, color: color.accentBright, minWidth: 0 }}>
          {t('Next step: {step}', { step: titleOf(next) })} ›
        </button>
      ) : (
        <span style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary, padding: `${space.sm}px 0` }}>{t('This is the last step on the list.')}</span>
      )}
      <button type="button" onClick={() => navigate('/setup')} style={{ ...linkStyle, fontWeight: 600, color: color.inkSecondary }}>
        {t('Back to the list')}
      </button>
    </nav>
  );
}
