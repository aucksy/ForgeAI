/**
 * Gym feed (R-1402, openspec gym-feed, design D1.8): what members share with each other in the MettleUp app, for the owner
 * and the front desk. Reports stand first: the app promises an answer within 24 hours. Both can remove a workout and put it
 * back; only the owner can stop a member and switch the feed on or off. The server decides who sees what (0239); the rules
 * and the words of this page: logic/feedPanel.ts.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { useAuth } from '../../auth/AuthProvider';
import { t } from '../../lang/lang';
import { formatDayShort, todayISO } from '../../logic/dates';
import {
  FEED_APP_OUT,
  STOP_REASON,
  answerBy,
  beforeOf,
  feedErrorWords,
  inviteMessage,
  isStopped,
  keep,
  offWords,
  postNumbers,
  reasonWords,
  removedWords,
  reportedLines,
  sharingWords,
  stopReason,
  stoppedWords,
  withMore,
  type FeedAnswer,
  type FeedPost,
  type FeedReport,
} from '../../logic/feedPanel';
import { initials } from '../../logic/members';
import { useFeatureCheck } from '../../plan/GymPackProvider';
import * as feedApi from '../../shop/feedApi';
import { copyText } from '../../shop/JoinCode';
import { errorWords } from '../../shop/logic';
import { Avatar, Button, Card, EmptyState, ErrorBanner, PageHeader, Pill, SectionTitle, Sheet, TextField, Toast, color, font, radius, space } from '../kit';
import { useOffline } from '../offlineContext';
import { usePanelRefresh } from '../usePanelRefresh';

type Load = { state: 'loading' } | { state: 'missing' } | { state: 'refused' } | { state: 'error'; message: string } | { state: 'ready'; feed: FeedAnswer };
type Who = { gym: string; roster: string; name: string };
/** The question that stands open. */
type Ask =
  | { what: 'post-menu'; post: FeedPost }
  | { what: 'remove-post'; post: FeedPost }
  | { what: 'remove-report'; report: FeedReport }
  | { what: 'stop'; who: Who }
  | { what: 'off' };

const quiet = { margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary } as const;
const small = { ...quiet, fontSize: 13 } as const;
const name = { margin: 0, fontFamily: font.body, fontSize: 15, fontWeight: 700, color: color.ink, overflowWrap: 'anywhere' } as const;
const words = { ...quiet, color: color.ink, overflowWrap: 'anywhere' } as const;

const failWords = (e: unknown): string => feedErrorWords(e) ?? errorWords(e);

export function GymFeedScreen() {
  const { session } = useAuth();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const { offline } = useOffline();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const flash = useCallback((m: string) => {
    setToast(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), Math.max(3500, m.length * 60));
  }, []);

  // Only the newest read draws: an older one that comes late would take a tap back on the screen.
  const turn = useRef(0);
  /** Reads the page again, with as many workouts as were shown (`atLeast`); false when there was no answer. */
  const read = useCallback(
    async (atLeast = 0): Promise<boolean> => {
      if (!key) return true;
      const mine = (turn.current += 1);
      try {
        let feed = await feedApi.getFeed(key);
        while (typeof feed !== 'string' && feed.more && feed.posts.length > 0 && feed.posts.length < atLeast) {
          const next = await feedApi.getFeed(key, beforeOf(feed));
          if (typeof next === 'string' || next.posts.length === 0) break;
          feed = withMore(feed, next);
        }
        if (mine === turn.current) setLoad(typeof feed === 'string' ? { state: feed } : { state: 'ready', feed });
        return true;
      } catch (e) {
        console.warn('[ForgeErr] gym feed: reading', e);
        // What is on the screen stays there; only an empty page shows the error.
        if (mine === turn.current) setLoad((now) => (now.state === 'ready' ? now : { state: 'error', message: failWords(e) }));
        return false;
      }
    },
    [key],
  );
  // R-561: the Refresh in the top bar reads this page too, and says when that did not work.
  usePanelRefresh(() => read(load.state === 'ready' ? Math.max(1, load.feed.posts.length) : 0));
  useEffect(() => {
    setLoad({ state: 'loading' });
    void read();
  }, [read]);

  return (
    <>
      <PageHeader
        title={t('Gym feed')}
        subtitle={t('Members who switch it on see each other’s workouts.')}
      />
      {offline && (
        <p role="status" data-testid="feed-offline" style={{ ...quiet, marginBottom: space.lg }}>
          {t('You need internet for this.')}
        </p>
      )}
      {!key ? (
        <Card>
          <EmptyState title={t('The Gym feed needs your gym online')} body={t('Put your gym online first (Settings → Sign-in & data).')} />
        </Card>
      ) : load.state === 'missing' ? (
        <Card>
          <EmptyState title={t('The Gym feed is not ready for your gym yet')} body={t('It will appear here once your gym’s server has it.')} />
        </Card>
      ) : load.state === 'refused' ? (
        <Card>
          <EmptyState title={t('Only the owner and the front desk can open this page.')} />
        </Card>
      ) : load.state === 'error' ? (
        <Card>
          <ErrorBanner>
            {t('Couldn’t load the Gym feed.')} {load.message}
          </ErrorBanner>
          <Button variant="ghost" data-testid="feed-again" disabled={offline} onClick={() => read()}>
            {t('Try again')}
          </Button>
        </Card>
      ) : load.state === 'loading' ? (
        <p style={quiet}>{t('Loading…')}</p>
      ) : (
        <FeedPage ownerKey={key} feed={load.feed} off={offline} read={read} flash={flash} />
      )}
      {toast && <Toast message={toast} />}
    </>
  );
}

function Face({ src, of }: { src: string | null | undefined; of: string }) {
  if (!src) return <Avatar text={initials(of)} size={44} />;
  return <img src={src} alt="" width={44} height={44} style={{ width: 44, height: 44, borderRadius: radius.pill, objectFit: 'cover', flexShrink: 0 }} />;
}

/** One line of a list: the face and the words. */
function Line({ first, face, children }: { first: boolean; face: ReactNode; children: ReactNode }) {
  return (
    <li style={{ display: 'flex', alignItems: 'flex-start', gap: space.md, padding: `${space.md}px 0`, borderTop: first ? 'none' : `1px solid ${color.border}` }}>
      {face}
      <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>{children}</div>
    </li>
  );
}

const list = { listStyle: 'none', margin: 0, padding: 0 } as const;
const buttons = { display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm } as const;
const shortDay = (d: string): string => keep(formatDayShort(d));
/** A line that breaks only after a dot or inside a name. */
const dot = (...parts: (string | null)[]): string => parts.filter(Boolean).join('\u00a0· ');

/** The page with the answer on it. */
export function FeedPage({ ownerKey, feed, off, read, flash }: { ownerKey: string; feed: FeedAnswer; off: boolean; read: (atLeast?: number) => Promise<boolean>; flash: (m: string) => void }) {
  const ranking = useFeatureCheck()('challenge');
  const [ask, setAsk] = useState<Ask | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = off || busy;
  const again = () => read(Math.max(1, feed.posts.length));

  const open = (a: Ask) => {
    setError(null);
    setReason('');
    setAsk(a);
  };
  const close = useCallback(() => setAsk(null), []);

  /** One change: the server's answer, then the page as it is now. A refusal stays in the open question, or shows below. */
  const act = async (what: string, run: () => Promise<boolean>, done: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const there = await run();
      setAsk(null);
      await again();
      flash(there ? done : t('This is no longer there. The list is up to date now.'));
    } catch (e) {
      console.warn(`[ForgeErr] gym feed: ${what}`, e);
      const own = feedErrorWords(e);
      if (own) {
        // The list was old: the question is closed and the page is read again.
        setAsk(null);
        await again();
        flash(own);
      } else if (ask) setError(errorWords(e));
      else flash(errorWords(e));
    } finally {
      setBusy(false);
    }
  };

  const turnFeed = (on: boolean) =>
    act('switching', async () => (await feedApi.switchFeed(ownerKey, on), true), on ? t('The Gym feed is on.') : t('The Gym feed is off.'));
  const typed = stopReason(reason);
  const today = todayISO();
  const openReports = feed.reports.filter((r) => r.state === 'open');

  /** How many share, and the switch. */
  const numbers = (
    <Card>
      {feed.on ? (
        <>
          <p data-testid="feed-sharing" style={{ ...name, fontSize: 18 }}>
            {sharingWords(feed)}
          </p>
          {feed.canStop && (
            <label style={{ display: 'flex', alignItems: 'center', gap: space.md, minHeight: 44, marginTop: space.sm, cursor: locked ? 'default' : 'pointer' }}>
              <input
                type="checkbox"
                role="switch"
                data-testid="feed-switch"
                checked
                disabled={locked}
                onChange={() => open({ what: 'off' })}
                style={{ width: 20, height: 20, margin: 0, accentColor: color.accent, flexShrink: 0 }}
              />
              <span style={words}>{t('Gym feed for my members')}</span>
            </label>
          )}
        </>
      ) : (
        <>
          <p data-testid="feed-off" style={name}>
            {offWords(feed)}
          </p>
          {feed.offAt &&
            (feed.canStop ? (
              <>
                <p style={{ ...quiet, marginTop: space.xs }}>{t('Turn it on before that day, and all posts come back.')}</p>
                <div style={buttons}>
                  <Button data-testid="feed-turn-on" disabled={locked} onClick={() => turnFeed(true)}>
                    {t('Turn on')}
                  </Button>
                </div>
              </>
            ) : (
              <p style={{ ...quiet, marginTop: space.xs }}>{t('Only the owner can turn it on again.')}</p>
            ))}
        </>
      )}
    </Card>
  );

  return (
    <div style={{ display: 'grid', gap: space.lg }}>
      {openReports.length === 0 && numbers}

      {feed.reports.length > 0 && (
        <Card>
          <SectionTitle>{t('Reports')}</SectionTitle>
          {openReports.length > 0 && <p style={{ ...quiet, marginBottom: space.sm }}>{t('The app tells members that you will look at a report within 24 hours.')}</p>}
          <ul data-testid="feed-reports" style={list}>
            {feed.reports.map((r, i) => (
              <Line key={r.id} first={i === 0} face={<Face src={r.photo} of={r.name} />}>
                <p style={name}>{r.name}</p>
                <div style={{ margin: `${space.xs}px 0` }}>
                  <Pill tone="warn">{reasonWords(r.reason)}</Pill>
                </div>
                {reportedLines(r).map((l) => (
                  <p key={l} style={words}>
                    {l}
                  </p>
                ))}
                <p style={small}>{dot(r.branch, r.on && t('Reported on {day}', { day: shortDay(r.on) }))}</p>
                {r.kind === 'person' && r.photo && <img data-testid="report-photo" src={r.photo} alt={t('The reported photo')} width={160} height={160} style={{ width: 160, height: 160, borderRadius: radius.md, objectFit: 'cover', margin: `${space.xs}px 0` }} />}
                {answerBy(r, today) && (
                  <p data-testid="report-by" style={{ ...words, fontWeight: 700 }}>
                    {answerBy(r, today)}
                  </p>
                )}
                {r.state === 'hq' ? (
                  <p style={small}>{r.decision === 'removed' ? t('Decided by MettleUp: removed') : t('Decided by MettleUp: kept')}</p>
                ) : (
                  <div style={buttons}>
                    <Button data-testid="report-remove" tone="danger" disabled={locked} ariaLabel={`${r.kind === 'post' ? t('Remove from the feed') : t('Remove photo and line')}: ${r.name}`} onClick={() => open({ what: 'remove-report', report: r })}>
                      {r.kind === 'post' ? t('Remove from the feed') : t('Remove photo and line')}
                    </Button>
                    <Button data-testid="report-keep" variant="ghost" disabled={locked} ariaLabel={`${t('Keep it')}: ${r.name}`} onClick={() => act('keeping', () => feedApi.answerReport(ownerKey, r.id, false), t('Kept. The report is closed.'))}>
                      {t('Keep it')}
                    </Button>
                    {feed.canStop && !isStopped(feed, r) && (
                      <Button data-testid="report-stop" variant="quiet" disabled={locked} ariaLabel={`${t('Stop this member')}: ${r.name}`} onClick={() => open({ what: 'stop', who: r })}>
                        {t('Stop this member')}
                      </Button>
                    )}
                  </div>
                )}
              </Line>
            ))}
          </ul>
        </Card>
      )}
      {openReports.length > 0 && numbers}

      {feed.on && (
        <Card>
          <SectionTitle>{t('Workouts')}</SectionTitle>
          {feed.posts.length > 0 ? (
            <>
              <ul data-testid="feed-posts" style={list}>
                {feed.posts.map((p, i) => (
                  <Line key={p.id} first={i === 0} face={<Face src={feed.photos.get(p.person)} of={p.name} />}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: space.sm }}>
                      <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                        <p style={name}>{p.name}</p>
                        <p style={words}>{dot(p.workout, shortDay(p.day))}</p>
                      </div>
                      <Button data-testid="post-menu" variant="quiet" disabled={locked} ariaLabel={t('More for {name}, {workout}', { name: p.name, workout: p.workout })} onClick={() => open({ what: 'post-menu', post: p })}>
                        <span aria-hidden>•••</span>
                      </Button>
                    </div>
                    <p style={small}>{dot(p.branch, postNumbers(p))}</p>
                  </Line>
                ))}
              </ul>
              {feed.more && (
                <div style={{ marginTop: space.md }}>
                  <Button data-testid="feed-more" variant="ghost" full disabled={locked} onClick={async () => void ((await read(feed.posts.length + 1)) || flash(t('Couldn’t load the Gym feed.')))}>
                    {t('Show more')}
                  </Button>
                </div>
              )}
            </>
          ) : feed.sharing > 0 ? (
            <EmptyState title={t('No workouts yet')} body={t('New workouts show here at 10 am, 3 pm and 10 pm.')} />
          ) : (
            <EmptyState
              title={t('No member shares yet.')}
              body={FEED_APP_OUT ? t('Members turn it on in the MettleUp app: Gym, then Feed.') : t('Members can turn it on with the next app version: Gym, then Feed.')}
              action={
                FEED_APP_OUT && (
                  <Button
                    data-testid="feed-copy"
                    wrap
                    onClick={async () => flash((await copyText(inviteMessage())) ? t('Message copied. You can paste it into WhatsApp.') : t('The message could not be copied. Try again.'))}
                  >
                    {t('Copy a message for your WhatsApp group')}
                  </Button>
                )
              }
            />
          )}
        </Card>
      )}

      {feed.removed.length > 0 && (
        <Card>
          <SectionTitle>{t('Removed in the past 30 days')}</SectionTitle>
          <ul data-testid="feed-removed" style={list}>
            {feed.removed.map((r, i) => (
              <Line key={r.id} first={i === 0} face={<Face src={feed.photos.get(r.person)} of={r.name} />}>
                <p style={name}>{r.name}</p>
                <p style={words}>{dot(r.workout, shortDay(r.day))}</p>
                <p style={small}>{dot(r.branch, removedWords(r))}</p>
                {r.by === 'gym' && (
                  <div style={buttons}>
                    <Button data-testid="post-back" variant="ghost" disabled={locked} ariaLabel={`${t('Put back')}: ${r.name}, ${r.workout}`} onClick={() => act('putting back', () => feedApi.showPost(ownerKey, r.id, true), t('The workout is in the feed again.'))}>
                      {t('Put back')}
                    </Button>
                  </div>
                )}
              </Line>
            ))}
          </ul>
        </Card>
      )}

      {feed.canStop && feed.stopped.length > 0 && (
        <Card>
          <SectionTitle>{t('Stopped members')}</SectionTitle>
          <ul data-testid="feed-stopped" style={list}>
            {feed.stopped.map((s, i) => (
              <Line key={`${s.gym}:${s.roster}`} first={i === 0} face={<Face src={null} of={s.name} />}>
                <p style={name}>{s.name}</p>
                {s.by === 'gym' && s.reason && <p style={words}>{s.reason}</p>}
                <p style={small}>{dot(s.branch, stoppedWords(s))}</p>
                {s.by === 'gym' && (
                  <div style={buttons}>
                    <Button data-testid="member-allow" variant="ghost" disabled={locked} ariaLabel={`${t('Allow again')}: ${s.name}`} onClick={() => act('allowing', async () => (await feedApi.stopMember(ownerKey, s, false, null)) !== null, t('{name} can use the Gym feed again.', { name: s.name }))}>
                      {t('Allow again')}
                    </Button>
                  </div>
                )}
              </Line>
            ))}
          </ul>
        </Card>
      )}

      {ask?.what === 'post-menu' && (
        <Sheet title={ask.post.name} onClose={close}>
          <p style={{ ...quiet, marginBottom: space.lg }}>{dot(ask.post.workout, shortDay(ask.post.day))}</p>
          <div style={{ display: 'grid', gap: space.sm }}>
            <Button data-testid="menu-remove" variant="ghost" tone="danger" full onClick={() => open({ what: 'remove-post', post: ask.post })}>
              {t('Remove from the feed')}
            </Button>
            {feed.canStop && (
              <Button data-testid="menu-stop" variant="ghost" full onClick={() => open({ what: 'stop', who: ask.post })}>
                {t('Stop this member')}
              </Button>
            )}
          </div>
        </Sheet>
      )}
      {ask?.what === 'remove-post' && (
        <Question
          title={t('Remove this workout from the feed?')}
          error={error}
          yes={t('Remove')}
          locked={locked}
          onYes={() => act('removing', () => feedApi.showPost(ownerKey, ask.post.id, false), t('Removed from the feed.'))}
          onClose={close}
        >
          {t('Gym mates will not see it. {name} will read that the gym removed it. It stays in their own app.', { name: ask.post.name })}
        </Question>
      )}
      {ask?.what === 'remove-report' && (
        <Question
          title={ask.report.kind === 'post' ? t('Remove this workout from the feed?') : t('Remove the photo and the line?')}
          error={error}
          yes={t('Remove')}
          locked={locked}
          onYes={() => act('answering', () => feedApi.answerReport(ownerKey, ask.report.id, true), t('Removed from the feed.'))}
          onClose={close}
        >
          {ask.report.kind === 'post'
            ? t('Gym mates will not see it. {name} will read that the gym removed it. It stays in their own app.', { name: ask.report.name })
            : t('Gym mates will not see the photo and the profile line of {name} any more. The name and the workouts stay in the feed.', { name: ask.report.name })}
        </Question>
      )}
      {ask?.what === 'stop' && (
        <Question
          title={t('Stop {name} in the Gym feed?', { name: ask.who.name })}
          error={error}
          yes={t('Stop this member')}
          locked={locked || !typed}
          onYes={() => typed && act('stopping', async () => (await feedApi.stopMember(ownerKey, ask.who, true, typed)) !== null, t('{name} is stopped.', { name: ask.who.name }))}
          onClose={close}
          field={
            <TextField
              label={t('Why? Only your team and MettleUp see this.')}
              value={reason}
              onChange={setReason}
              multiline
              error={reason.trim().length > STOP_REASON.max ? t('Use {max} letters or fewer.', { max: STOP_REASON.max }) : null}
            />
          }
        >
          {t('Gym mates will not see this member’s workouts and profile, and this member will not see the feed. You can allow them again at any time.')} {t('Their membership does not change.')}
        </Question>
      )}
      {ask?.what === 'off' && (
        <Question title={t('Turn the Gym feed off?')} error={error} yes={t('Turn off')} no={t('Keep it on')} locked={locked} onYes={() => turnFeed(false)} onClose={close}>
          {ranking ? t('Members will not see each other’s workouts or the ranking any more.') : t('Members will not see each other’s workouts any more.')}{' '}
          {t('You can turn it on again within 30 days and all posts come back. After that they are deleted.')} {t('Members keep their workouts in their own app.')}
        </Question>
      )}
    </div>
  );
}

function Question({
  title,
  children,
  field,
  error,
  yes,
  no,
  locked,
  onYes,
  onClose,
}: {
  title: string;
  children: ReactNode;
  field?: ReactNode;
  error: string | null;
  yes: string;
  no?: string;
  locked: boolean;
  onYes: () => unknown;
  onClose: () => void;
}) {
  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button data-testid="feed-no" variant="ghost" onClick={onClose}>
            {no ?? t('Cancel')}
          </Button>
          <Button data-testid="feed-yes" tone="danger" disabled={locked} onClick={onYes}>
            {yes}
          </Button>
        </>
      }
    >
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <p style={{ ...words, marginBottom: field ? space.lg : 0 }}>{children}</p>
      {field}
    </Sheet>
  );
}
