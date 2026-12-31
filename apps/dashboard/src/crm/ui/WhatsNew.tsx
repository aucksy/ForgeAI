/**
 * "What's new" in the admin app (R-148; logic/whatsNew.ts). Places:
 * - NewsBell (R-239, owner 31 Oct 2026: "a notifications section on the right upper corner with the
 *   notifications bell"): top right on every page, with the admin app's version (its newest update day).
 *   R-243 ("yes, build HQ messages"): messages from MettleUp HQ (logic/hqNews.ts) are in it, under
 *   "From MettleUp", and count in the same number.
 *   R-245 (owner 31 Oct 2026: "I do not want what's new ... right on the landing page. It should be first
 *   part of notifications panel ... a quick summary ... then they click on see more"): the panel opens
 *   with a short summary of the newest update and "See what's new", then HQ's messages (since R-561 the news is last,
 *   and since R-1393 behind one closed line). Anything new is
 *   tinted with an orange edge and a "New" tag.
 * - NewsSidebarLink (R-239: "outside, maybe in the left bottom corner", not under Settings): the
 *   sidebar's last row, with the version.
 * - WhatsNewScreen: /news, every update to read again (also More -> What's new on a phone).
 * Each change may carry a button to the page where it is; a page this person cannot open has none.
 * R-561 (owner, 15 Nov 2026): the panel in three groups with headings that are easy to notice (ui/GroupLabel.tsx), in
 * this order: "Your gym" (the gym's alerts, 0075: members, payments, joins), "From MettleUp", "What's new"; an empty
 * group is left out and each heading shows its count (logic/bellGroups.ts). Payment notices have their own colour,
 * mark and "Payment" label. While alerts are off for this device, "Turn on alerts" sits at the top (BellAlertsCard).
 * The bell's number also counts the gym's alerts that came since the bell was last opened.
 * R-1393 (owner, 28 Dec 2026: "keep the what's new section collapsed by default ... just a dot"): "What's new" is one
 * closed line each time the bell opens (NewsFold), with the small dot while an update was not seen. Opening that line,
 * or the /news page, marks it seen; opening the bell alone does not. News is never a part of the bell's number.
 * The bell is not in the demo gym (a visitor there has no "update" to hear about).
 * R-604 (owner, 16 Nov 2026, "yes alerts fix"): with 0098 on the server, "Your gym" is this person's to-do list from the
 * server (ui/BellInbox.tsx, logic/alertInbox.ts): an action item stays until it is done in its page, news until it is
 * opened; a folded History at the top keeps the last 7 days; each card has its own X ("Removed. Undo"). Opening the
 * panel reads what it shows (on the server, for this person). Nothing moves while it is open, except a card removed
 * with the X. The bell's number: action items not done + news not read. Without 0098: as before.
 * R-1320: when the MettleUp team replied to this person's own question, the bell has a dot (beside the number when gym
 * jobs wait; the number stays the gym's) and a line on top of "From MettleUp". Opening the bell does not read the
 * reply: the line stays until "Help and feedback" showed it.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { cardRoute, historyWhileOpen, shownWhileOpen, unreadIds, INBOX_WORDS, type HistoryFacts, type InboxAlert } from '../logic/alertInbox';
import { BellHistory, BellInbox, Chevron } from './BellInbox';

import { useAuth, useRole } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { BELL_ALERTS, bellGroups, paymentTone, readBellSeen, saveBellSeen, unseenAlerts } from '../logic/bellGroups';
import { requestIdOf, requestRoute } from '../logic/openRequest';
import { openPanelRoute } from './openRequest';
import { alertAge, alertShown, type GymAlert } from '../logic/gymAlerts';
import type { AlertState } from '../logic/alertHandled';
import { onPanelRefresh } from '../logic/panelRefresh';
import { HELP_HISTORY_WORDS, type HelpQuestion } from '../logic/helpHistory';
import { openAtReply, useHelpReplies } from './useHelpReplies';
import { useShop } from '../shop/ShopProvider';
import { useCrm } from '../store';
import { BellAlertsCard } from './AlertsCards';
import { GroupLabel, groupLabelText } from './GroupLabel';
import { PaymentTag, paymentRowLook } from './PaymentTag';
import { useAlertStates, useNeedsYou } from './NeedsYou';
import { canOpen } from '../auth/permissions';
import type { Role } from '../auth/signin';
import { useDemo } from '../demo/demoMode';
import { HQ_POLL_MS, fetchHqNews, markHqSeen, readHqUnread, type HqMessage } from '../logic/hqNews';
import { startVisiblePoll } from '../logic/visiblePoll';
import {
  ADMIN_NEWS,
  NEWS_SEEN_EVENT,
  SHOWN_UPDATES,
  browserStore,
  currentNews,
  markNewsSeen,
  newsDay,
  readNews,
  type AdminNewsEntry,
  type AdminNewsLine,
} from '../logic/whatsNew';
import { Icon } from './icons';
import { Card, NewDot, PageHeader, SectionTitle, TOUCH, UndoBar, color, font, radius, space, useIsCompact } from './kit';
import { pathFromHash } from './addressChanges';
import { Link, navigate, reopenPage } from './router';

/**
 * R-687 (F232, owner find 18 Nov 2026): open a bell card's page. navigate() does nothing when that page is already
 * open, so the tap looked dead: the page goes back to its top instead, where its waiting list starts.
 * Code review 2 (finding 2, 30 Nov): and the open page applies its address again (the card's person in its search
 * box, scrolled to them), without being rebuilt.
 */
function openCardPage(route: string, { atRow = false } = {}): void {
  // R-1124: a request opens Today at that person (ui/openRequest.ts), from any page and also when Today is open.
  if (requestIdOf(route)) {
    openPanelRoute(route);
  } else if (pathFromHash(window.location.hash) !== route) {
    navigate(route);
  } else {
    // A page opened at a person scrolls to them itself (landOn.ts); a smooth trip to the top would fight that.
    if (!atRow && !/\/find\/|^\/money\/paid\//.test(route)) window.scrollTo({ top: 0, behavior: 'smooth' });
    reopenPage();
  }
}

/** "Version 31 Oct 2026": the admin app's version is its newest update's day. */
export const ADMIN_VERSION = `Version ${newsDay(currentNews() ?? '')}`;

/** The updates this browser has not seen yet; empties when they are marked seen anywhere on the page. */
function useUnreadNews(demo: boolean): readonly AdminNewsEntry[] {
  const [entries, setEntries] = useState<readonly AdminNewsEntry[]>(() => (demo ? [] : readNews()));
  useEffect(() => {
    const seen = () => setEntries([]);
    window.addEventListener(NEWS_SEEN_EVENT, seen);
    return () => window.removeEventListener(NEWS_SEEN_EVENT, seen);
  }, []);
  return entries;
}

/** R-243: HQ's messages, asked for when the page opens and every HQ_POLL_MS; none in the demo gym. */
function useHqNews(demo: boolean): { messages: HqMessage[]; unread: HqMessage[]; seen: () => void } {
  const [messages, setMessages] = useState<HqMessage[]>([]);
  const [unread, setUnread] = useState<HqMessage[]>([]);
  useEffect(() => {
    if (demo) return undefined;
    let live = true;
    let sig = '';
    const load = async () => {
      const list = await fetchHqNews();
      if (!live) return;
      // Only a real change redraws (a poll that redraws everything jumps the page).
      const next = JSON.stringify(list);
      if (next === sig) return;
      sig = next;
      setMessages(list);
      setUnread(readHqUnread(list, browserStore()));
    };
    // R-245: a desk that comes back to the tab sees a new message without waiting for the timer.
    // R-522: and nothing is asked while the tab is hidden (logic/visiblePoll.ts).
    const stop = startVisiblePoll(load, HQ_POLL_MS);
    // R-561: the top bar's Refresh reads MettleUp's messages again too.
    const leave = onPanelRefresh(async () => {
      await load();
    });
    return () => {
      live = false;
      stop();
      leave();
    };
  }, [demo]);
  const seen = () => {
    markHqSeen(messages, browserStore());
    setUnread([]);
  };
  return { messages, unread, seen };
}

/** "31 Oct 2026" for a moment, by the India date. PURE. */
export function hqDay(at: string): string {
  const ms = Date.parse(at);
  return Number.isNaN(ms) ? '' : newsDay(new Date(ms + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10));
}

/** The button an HQ message gets for this person: an admin app page they may open, or an https address. */
export function hqGo(m: HqMessage, role: Role): { label: string; path?: string; href?: string } | null {
  if (!m.link || !m.label) return null;
  if (m.link.startsWith('https://')) return { label: m.label, href: m.link };
  return canOpen(role, m.link) ? { label: m.label, path: m.link } : null;
}

const newTag = (
  <span style={{ padding: '1px 8px', borderRadius: radius.pill, background: color.accentSoft, color: color.accentBright, fontSize: 11, fontWeight: 800 }}>New</span>
);

/** R-593: a gym alert someone already handled (it is off Today and out of the bell's number). Made at render, so it
 * follows the language picked. */
function DoneTag() {
  return (
    <span data-done-tag style={{ padding: '1px 8px', borderRadius: radius.pill, background: color.surfaceSunken, color: color.inkSecondary, fontSize: 11, fontWeight: 800 }}>
      {t('Done')}
    </span>
  );
}

/** R-245: one item in the bell. While it is new: a raised background, an orange edge (and a "New" tag). */
function rowStyle(isNew: boolean) {
  return {
    display: 'grid',
    gap: 4,
    padding: `${space.sm}px ${space.md}px`,
    borderRadius: radius.md,
    borderLeft: `3px solid ${isNew ? color.accent : 'transparent'}`,
    background: isNew ? color.surfaceRaised : 'transparent',
  } as const;
}

/** How many lines of the newest update the bell shows before "See what's new". */
const SUMMARY_LINES = 2;

/**
 * R-245: the newest update in short, and the way to the whole list. R-1393: one closed line, like History in this
 * panel; the dot stands there while an update was not seen, and goes when the line opens.
 */
function NewsFold({
  entry,
  unseen,
  isNew,
  newCount,
  onOpen,
  onSee,
  first,
}: {
  entry: AdminNewsEntry;
  /** An update nobody opened in this browser: the dot. */
  unseen: boolean;
  /** The newest update was new when the bell opened: its "New" tag stays while the panel is open. */
  isNew: boolean;
  newCount: number;
  onOpen: () => void;
  onSee: () => void;
  first: boolean;
}) {
  const [unfolded, setUnfolded] = useState(false);
  const boxId = useId();
  const box = useRef<HTMLElement>(null);
  // It is the last line of the panel: what opens is moved into view.
  useEffect(() => {
    if (unfolded) box.current?.scrollIntoView({ block: 'nearest' });
  }, [unfolded]);
  const more = entry.lines.length - SUMMARY_LINES;
  return (
    <section ref={box} aria-label="What's new in the admin app" data-testid="bell-news" style={{ display: 'grid', gap: space.sm, marginTop: first ? 0 : space.lg }}>
      <h3 style={{ margin: 0 }}>
        <button
          type="button"
          data-testid="bell-news-fold"
          className="tap-row bell-fold"
          aria-expanded={unfolded}
          aria-controls={boxId}
          onClick={() => {
            if (!unfolded) onOpen();
            setUnfolded(!unfolded);
          }}
          style={{
            width: '100%',
            minHeight: TOUCH,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space.sm,
            padding: `${space.xs}px ${space.md}px`,
            border: `1px solid ${color.border}`,
            borderRadius: radius.md,
            background: 'transparent',
            color: color.ink,
            cursor: 'pointer',
          }}
        >
          <span style={{ ...groupLabelText, display: 'flex', alignItems: 'center', gap: space.sm }}>
            <span data-group-label="">{t("What's new")}</span>
            {unseen ? <NewDot /> : null}
          </span>
          <Chevron dir={unfolded ? 'up' : 'down'} />
        </button>
      </h3>
      {unfolded ? (
      <div id={boxId} style={rowStyle(isNew)}>
        <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: space.sm, fontFamily: font.body, fontSize: 13, fontWeight: 700, color: color.inkSecondary }}>
          {`Update of ${newsDay(entry.id)}`}
          {isNew ? newTag : null}
        </p>
        <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
          {entry.lines.slice(0, SUMMARY_LINES).map((l) => (
            <li
              key={l.text}
              style={{ fontFamily: font.body, fontSize: 14, lineHeight: 1.45, color: color.ink, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
            >
              {l.text}
            </li>
          ))}
        </ul>
        {more > 0 || newCount > 1 ? (
          <p style={{ margin: 0, fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>
            {[more > 0 ? `${more} more ${more === 1 ? 'change' : 'changes'}` : '', newCount > 1 ? `${newCount} updates since you last looked` : ''].filter(Boolean).join(' · ')}
          </p>
        ) : null}
        <button type="button" style={linkStyle} onClick={onSee}>
          See what's new ›
        </button>
      </div>
      ) : null}
    </section>
  );
}

/** R-1320: "The MettleUp team replied to your question", with the way to the reply. It is there only while it is new. */
function ReplyRow({ q, onRead }: { q: HelpQuestion; onRead: () => void }) {
  return (
    <article data-testid="bell-reply" style={rowStyle(true)}>
      <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: space.sm, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
        {hqDay(q.replyAt)}
        {newTag}
      </p>
      <h3 style={{ margin: 0, fontFamily: font.body, fontSize: 15, fontWeight: 700, color: color.ink }}>{t(HELP_HISTORY_WORDS.bellTitle)}</h3>
      <p
        style={{ margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.45, color: color.inkSecondary, overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
      >
        {q.text}
      </p>
      <button type="button" data-testid="bell-read-reply" style={linkStyle} onClick={onRead}>
        {t(HELP_HISTORY_WORDS.bellButton)} ›
      </button>
    </article>
  );
}

function HqMessages({
  messages,
  replies,
  fresh,
  role,
  onGo,
  onReadReply,
  first,
}: {
  messages: readonly HqMessage[];
  replies: readonly HelpQuestion[];
  fresh: ReadonlySet<string>;
  role: Role;
  onGo: () => void;
  onReadReply: (key: string) => void;
  first: boolean;
}) {
  return (
    <section aria-label="From MettleUp" style={{ display: 'grid', gap: space.sm }}>
      <GroupLabel as="h3" first={first} count={messages.length + replies.length}>
        {t('From MettleUp')}
      </GroupLabel>
      {replies.map((q) => (
        <ReplyRow key={q.key} q={q} onRead={() => onReadReply(q.key)} />
      ))}
      {messages.map((m) => {
        const go = hqGo(m, role);
        return (
          <article key={m.id} style={rowStyle(fresh.has(`hq-${m.id}`))}>
            <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: space.sm, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
              {hqDay(m.at)}
              {fresh.has(`hq-${m.id}`) ? newTag : null}
            </p>
            <h3 style={{ margin: 0, fontFamily: font.body, fontSize: 15, fontWeight: 700, color: color.ink }}>{m.title}</h3>
            <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.45, color: color.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.body}</p>
            {go?.path ? (
              <button
                type="button"
                style={linkStyle}
                onClick={() => {
                  onGo();
                  navigate(go.path as string);
                }}
              >
                {go.label} ›
              </button>
            ) : go?.href ? (
              <a href={go.href} target="_blank" rel="noopener noreferrer" style={{ ...linkStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>
                {go.label} ›
              </a>
            ) : null}
          </article>
        );
      })}
    </section>
  );
}

/** R-561: "Your gym": the newest of the gym's alerts, each opening its page; a payment one in its own colour. */
function GymAlerts({
  alerts,
  fresh,
  onGo,
  first,
  stateOf,
}: {
  alerts: readonly GymAlert[];
  fresh: ReadonlySet<string>;
  onGo: (route: string) => void;
  first: boolean;
  stateOf: (a: GymAlert) => AlertState;
}) {
  // The shop's own orders, so a shop line says ready or collected exactly as Today does.
  const { orders } = useShop();
  const now = Date.now();
  return (
    <section aria-label="Your gym" style={{ display: 'grid', gap: space.xs }}>
      <GroupLabel as="h3" first={first} count={alerts.length}>
        {t('Your gym')}
      </GroupLabel>
      <ul data-testid="bell-gym-alerts" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: space.xs }}>
        {alerts.map((a) => {
          const shown = alertShown(a, orders);
          const tone = paymentTone(a);
          const isNew = fresh.has(`alert-${a.id}`);
          const done = stateOf(a) === 'done';
          const pay = tone ? paymentRowLook(tone) : null;
          return (
            <li key={a.id}>
              <button
                type="button"
                data-testid="bell-gym-alert-line"
                className="tap-row"
                data-pay-row={tone ?? undefined}
                // R-687 G5 family: the older bell list opens a payment or app-join card at its person too.
                onClick={() => onGo(requestRoute(a, cardRoute(a, shown.route)))}
                style={{
                  width: '100%',
                  minHeight: TOUCH,
                  display: 'grid',
                  gap: 4,
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: `${space.sm}px ${space.md}px`,
                  border: 'none',
                  borderRadius: radius.md,
                  borderLeft: pay ? pay.borderLeft : `3px solid ${isNew ? color.accent : 'transparent'}`,
                  background: pay ? pay.background : isNew ? color.surfaceRaised : 'transparent',
                  color: color.ink,
                  fontFamily: font.body,
                }}
              >
                {tone || isNew || done ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
                    {tone ? <PaymentTag tone={tone} /> : null}
                    {isNew ? newTag : null}
                    {done ? <DoneTag /> : null}
                  </span>
                ) : null}
                <span style={{ fontSize: 14, lineHeight: 1.45, fontWeight: a.urgent && !shown.done ? 600 : 400 }}>{shown.line}</span>
                <span style={{ fontSize: 12, color: color.inkSecondary }}>{alertAge(a.at, now)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The button a line gets for this person, or null. PURE. */
export function newsGo(line: AdminNewsLine, role: Role): { label: string; path: string } | null {
  return line.go && canOpen(role, line.go.path) ? line.go : null;
}

const linkStyle = {
  background: 'none',
  border: 'none',
  padding: 0,
  minHeight: TOUCH,
  cursor: 'pointer',
  fontFamily: font.body,
  fontSize: 14,
  fontWeight: 700,
  color: color.accentBright,
  textAlign: 'left',
} as const;

function NewsLines({ entry, role, onGo }: { entry: AdminNewsEntry; role: Role; onGo?: () => void }) {
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: space.sm }}>
      {entry.lines.map((l) => {
        const go = newsGo(l, role);
        return (
          <li key={l.text} style={{ display: 'grid', gap: 2 }}>
            <span style={{ fontFamily: font.body, fontSize: 14, color: color.ink, lineHeight: 1.45 }}>{l.text}</span>
            {go && (
              <button
                type="button"
                style={linkStyle}
                onClick={() => {
                  onGo?.();
                  navigate(go.path);
                }}
              >
                {go.label} ›
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** /news: every update, newest first. Opening it marks them seen (R-1393: the bell's dot goes, also from the menu). */
export function WhatsNewScreen() {
  const role = useRole();
  useEffect(() => markNewsSeen(), []);
  return (
    <>
      <PageHeader title="What's new" subtitle={`Changes to the admin app, newest first. ${ADMIN_VERSION}.`} />
      {ADMIN_NEWS.filter((e) => e.lines.length > 0).map((e) => (
        <Card key={e.id} style={{ marginBottom: space.lg }}>
          <SectionTitle>{newsDay(e.id)}</SectionTitle>
          <NewsLines entry={e} role={role} />
        </Card>
      ))}
    </>
  );
}

/** R-239: the bell, top right. Its number: what waits in the gym (R-1007). An update of the panel is a dot (R-1393). */
export function NewsBell() {
  const demo = useDemo() !== null;
  const role = useRole();
  const compact = useIsCompact();
  const unread = useUnreadNews(demo);
  const hq = useHqNews(demo);
  // R-1320: the team's replies this person has not read; only with a sign-in (the rule of the Help page, Feedback.tsx).
  const session = useAuth().session;
  const replies = useHelpReplies(!demo && session?.online === true && !session.demo ? session.ownerKey : '');
  // R-561: the gym's alerts (0075; none before it, and none in the demo gym), newest first, for this person.
  const { alerts, inbox, inboxDo, linkRows } = useNeedsYou();
  // R-604: the server's truth (0098) when it is there; the browser's own rules before it.
  const serverTruth = !demo && inbox !== null;
  const { orders } = useShop();
  // What the open panel shows, as it was when it opened (nothing moves under the finger), and the cards removed here.
  const [frozen, setFrozen] = useState<{ open: InboxAlert[]; history: InboxAlert[] } | null>(null);
  const [removedHere, setRemovedHere] = useState<ReadonlyMap<string, number>>(new Map());
  const [undo, setUndo] = useState<{ id: string; line: string } | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!undo) return undefined;
    const t = window.setTimeout(() => setUndo(null), 7_000);
    return () => window.clearTimeout(t);
  }, [undo]);
  // Fresh-eyes review (15 Nov 2026): each branch keeps its own seen time; switching branch reads that branch's.
  const { snapshot } = useCrm();
  const gymId = String(snapshot.gym.gymId);
  // Code review 4 (30 Nov 2026): what History's outcome lines need to tell the same story as the page they open.
  const historyFacts = useMemo<HistoryFacts>(
    () => ({ enquiries: snapshot.enquiries, members: snapshot.members, memberships: snapshot.memberships, phoneLinks: linkRows }),
    [snapshot.enquiries, snapshot.members, snapshot.memberships, linkRows],
  );
  const [seen, setSeen] = useState<{ gymId: string; at: number | null }>(() => ({ gymId, at: readBellSeen(browserStore(), gymId) }));
  if (seen.gymId !== gymId) setSeen({ gymId, at: readBellSeen(browserStore(), gymId) });
  const alertsSeen = seen.gymId === gymId ? seen.at : null;
  // R-593: the number counts only what still needs someone (a conversation marked done is not news to act on).
  const stateOf = useAlertStates();
  const newAlerts = demo ? [] : unseenAlerts(alerts.filter((a) => stateOf(a) === 'waiting'), alertsSeen, Date.now());
  const [open, setOpen] = useState(false);
  // Which updates were new when the list opened: they keep their "New" tag while it stays open.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const box = useRef<HTMLDivElement>(null);
  // A phone: the dim cover, the panel and the Undo bar live in a layer on the page itself (layer), above the bottom
  // tab bar (see below). A tap in that layer is a tap in the bell, not "away" from it.
  const layer = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<{ top: number; bottom: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const n = e.target as Node | null;
      if (!n || box.current?.contains(n) || layer.current?.contains(n)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  // Code review 4 (30 Nov 2026): where the top bar ends and the bottom tab bar starts, measured again when the phone
  // turns, the window changes size or the top bar grows (the demo bar): the dim cover starts right under the top bar
  // (it was read once, so a turned phone left a lit strip that took taps), and the panel ends above the tab bar (its
  // last History line sat behind the bar and could not be tapped).
  useEffect(() => {
    if (!open || !compact) return undefined;
    const header = box.current?.closest('header') ?? null;
    const measure = () => {
      const top = Math.max(0, Math.round(header?.getBoundingClientRect().bottom ?? 0));
      const nav = document.querySelector<HTMLElement>('nav[aria-label="Main"]')?.getBoundingClientRect();
      const bottom = nav && nav.height > 0 && nav.top > top ? Math.round(nav.top) : window.innerHeight;
      setEdges((e) => (e && e.top === top && e.bottom === bottom ? e : { top, bottom }));
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (header) seen?.observe(header);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      seen?.disconnect();
    };
  }, [open, compact]);
  if (demo) return null;
  // R-1007 (one count everywhere): with the server's list the bell's number IS the gym's number (this person's open jobs
  // plus unread gym news, owner_alert_list's rule), the same one Today's menu badge and the tab title show
  // (NeedsYou.tsx total). MettleUp's own news (What's new, From MettleUp) no longer adds to it: when nothing from the
  // gym waits, it shows as a dot. Without the server's list, alerts and messages from MettleUp count in one number;
  // R-1393: an update never does.
  const productNews = unread.length + hq.unread.length;
  const count = serverTruth && inbox ? inbox.count : hq.unread.length + newAlerts.length;
  const newsDot = count === 0 && (productNews > 0 || replies.length > 0);
  // R-1320: the number has the dot's place, so the dot of a reply stands on the bell's other side.
  const replyDot = count > 0 && replies.length > 0;
  const bellName =
    count > 0
      ? serverTruth
        ? `Notifications, ${count} waiting for you`
        : `Notifications, ${count} new`
      : productNews > 0
        ? 'Notifications, news from MettleUp'
        : 'Notifications';
  const newest = ADMIN_NEWS.find((e) => e.lines.length > 0);
  const newUpdates = ADMIN_NEWS.filter((e) => fresh.has(e.id)).length;
  const gymShown = alerts.slice(0, BELL_ALERTS);
  const hqShown = hq.messages.slice(0, SHOWN_UPDATES);
  // The panel opened before the server's first answer: what came is shown as it is (frozen from the next opening).
  const still = frozen ?? (inbox ? { open: inbox.open, history: inbox.history } : null);
  const inboxShown = serverTruth && inbox && still ? shownWhileOpen(still.open, inbox, removedHere) : [];
  const historyShown = serverTruth && still ? historyWhileOpen(still.open, still.history, removedHere) : [];
  const otherGroups = bellGroups({ gym: serverTruth ? 0 : gymShown.length, mettleup: hqShown.length + replies.length, news: newest?.lines.length ?? 0 });
  // R-604: "Your gym" is always there with the server's truth (an empty list says nothing is waiting).
  const groups = serverTruth ? [{ id: 'gym' as const, title: 'Your gym', count: inboxShown.length }, ...otherGroups] : otherGroups;
  const goAlert = (a: InboxAlert, route: string) => {
    inboxDo.opened(a.id);
    setOpen(false);
    openCardPage(requestRoute(a, route));
  };
  const removeAlert = (a: InboxAlert, line: string) => {
    setRemovedHere((m) => new Map(m).set(a.id, Date.now()));
    inboxDo.remove(a.id);
    setUndo({ id: a.id, line });
    // The X is gone with its card: the panel keeps the keyboard's place.
    panelRef.current?.focus({ preventScroll: true });
  };
  const undoRemove = () => {
    if (!undo) return;
    const id = undo.id;
    setRemovedHere((m) => {
      const next = new Map(m);
      next.delete(id);
      return next;
    });
    inboxDo.undo(id);
    setUndo(null);
  };
  const toggle = () => {
    if (!open) {
      const gymNew = serverTruth && inbox ? unreadIds(inbox) : newAlerts.map((a) => a.id);
      setFresh(new Set([...unread.map((e) => e.id), ...hq.unread.map((m) => `hq-${m.id}`), ...gymNew.map((id) => `alert-${id}`)]));
      if (serverTruth && inbox) {
        // R-604: freeze what is shown, and read it (for this person, on the server).
        setFrozen({ open: inbox.open, history: inbox.history });
        setRemovedHere(new Map());
        inboxDo.read(gymNew);
      }
      if (hq.unread.length > 0) hq.seen();
      const newestAlert = alerts[0]?.at;
      if (newestAlert && newestAlert > (alertsSeen ?? 0)) {
        saveBellSeen(browserStore(), gymId, newestAlert);
        setSeen({ gymId, at: newestAlert });
      }
    }
    setOpen(!open);
  };
  const panel = (
    <section
      ref={panelRef}
      tabIndex={-1}
      role="dialog"
      aria-label="Notifications"
      // R-687 (F232): the AI Assistant's button hides while the bell is open (on a phone it lay over the panel's
      // lower right and took the tap meant for a card), the way it hides for dialogs and toasts.
      data-floating="bell"
      style={{
        outline: 'none',
        // A phone: the full width under the header. A computer: hangs from the bell.
        position: compact ? 'fixed' : 'absolute',
        top: compact ? (edges ? edges.top + space.xs : 'calc(var(--demo-bar, 0px) + 64px)') : TOUCH + space.sm,
        left: compact ? space.lg : undefined,
        right: compact ? space.lg : 0,
        width: compact ? undefined : 380,
        // A phone: it ends above the bottom tab bar, so its last line can always be scrolled to and tapped.
        maxHeight: compact ? (edges ? Math.max(160, edges.bottom - edges.top - space.xs - space.sm) : 'calc(100vh - var(--demo-bar, 0px) - 160px)') : 'min(calc(100vh - 120px), 760px)', // Fresh eyes (12 Dec 2026): a desktop used half its height and cut a card mid-line
        overscrollBehavior: 'contain',
        overflowY: 'auto',
        zIndex: 50,
        background: color.surface,
        border: `1px solid ${color.border}`,
        borderRadius: radius.lg,
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.28)',
        padding: space.lg,
        textAlign: 'left',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md, marginBottom: space.md }}>
        <h2 style={{ margin: 0, fontFamily: font.display, fontSize: 18, color: color.ink }}>{t('Notifications')}</h2>
        <span style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>{ADMIN_VERSION}</span>
      </div>
      {/* R-561: while alerts are off for this device, until they are on or the card is closed. */}
      <BellAlertsCard />
      {/* R-604: History at the top, folded to one row. */}
      {serverTruth ? <BellHistory items={historyShown} orders={orders} facts={historyFacts} onGo={goAlert} /> : null}
      {groups.map((g, i) =>
        g.id === 'gym' && serverTruth ? (
          <BellInbox key={g.id} first={i === 0} items={inboxShown} fresh={fresh} orders={orders} onGo={goAlert} onRemove={removeAlert} />
        ) : g.id === 'gym' ? (
          <GymAlerts
            key={g.id}
            first={i === 0}
            alerts={gymShown}
            fresh={fresh}
            stateOf={stateOf}
            onGo={(route) => {
              setOpen(false);
              openCardPage(route);
            }}
          />
        ) : g.id === 'mettleup' ? (
          <HqMessages
            key={g.id}
            first={i === 0}
            messages={hqShown}
            replies={replies}
            fresh={fresh}
            role={role}
            onGo={() => setOpen(false)}
            onReadReply={(key) => {
              setOpen(false);
              openAtReply(key);
              openCardPage('/feedback', { atRow: true });
            }}
          />
        ) : newest ? (
          <NewsFold
            key={g.id}
            first={i === 0}
            entry={newest}
            unseen={unread.length > 0}
            isNew={fresh.has(newest.id)}
            newCount={newUpdates}
            onOpen={() => {
              if (unread.length > 0) markNewsSeen();
            }}
            onSee={() => {
              setOpen(false);
              navigate('/news');
            }}
          />
        ) : null,
      )}
    </section>
  );
  const undoBar = undo ? (
    <div className="bell-undo">
      <UndoBar message={t(INBOX_WORDS.removed)} onUndo={undoRemove} undoLabel={t(INBOX_WORDS.undoLabel, { line: undo.line })} />
    </div>
  ) : null;
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button
        type="button"
        data-testid="bell-button"
        aria-label={replies.length > 0 ? `${bellName}. ${t(HELP_HISTORY_WORDS.bellSpoken)}` : bellName}
        aria-expanded={open}
        onClick={toggle}
        style={{
          position: 'relative',
          width: TOUCH,
          height: TOUCH,
          display: 'grid',
          placeItems: 'center',
          background: open ? color.accentSoft : 'transparent',
          border: `1px solid ${color.border}`,
          borderRadius: radius.pill,
          color: open ? color.accentBright : color.ink,
          cursor: 'pointer',
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        <Icon name="bell" size={20} />
        {count > 0 ? (
          <span
            aria-hidden
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              minWidth: 18,
              height: 18,
              padding: '0 5px',
              display: 'grid',
              placeItems: 'center',
              borderRadius: radius.pill,
              background: color.accent,
              color: '#1F0D05',
              fontFamily: font.body,
              fontSize: 10,
              fontWeight: 800,
            }}
          >
            {/* R-604: a busy morning reads "99+" (the full number is in the bell's name). */}
            {count > 99 ? '99+' : count}
          </span>
        ) : newsDot ? (
          <span
            aria-hidden
            data-bell-news-dot
            style={{ position: 'absolute', top: 2, right: 2, width: 10, height: 10, borderRadius: radius.pill, background: color.accent }}
          />
        ) : null}
        {replyDot ? (
          <span
            aria-hidden
            data-bell-reply-dot
            style={{ position: 'absolute', top: 2, left: 2, width: 10, height: 10, borderRadius: radius.pill, background: color.accent }}
          />
        ) : null}
      </button>
      {open && !compact ? panel : null}
      {/* R-604: a mis-tap on the X is one tap from undone (inside the bell's box: tapping it never closes the panel). */}
      {undo && !compact ? undoBar : null}
      {/* Code review 4 (30 Nov 2026): on a phone the dim cover, the panel and the Undo bar are drawn on the page itself,
          not inside the top bar. Inside it they could not rise above the bottom tab bar (the top bar's own layer is
          under it), so the tab bar stayed lit and took taps while the bell was open, and the panel's last line sat
          behind it. */}
      {compact && (open || undo)
        ? createPortal(
            <div ref={layer} data-bell-layer>
              {open ? (
                // R-687 G5 round 4 (feel review, 30 Nov 2026): on a phone the page behind the open bell is dimmed and
                // takes no tap, the bottom tab bar too. A tap on the dim part only closes the bell. It starts under the
                // top bar, so Refresh and "Screen and language" still answer the first tap (that tap closes the bell).
                <div
                  data-bell-scrim
                  aria-hidden
                  onClick={() => setOpen(false)}
                  style={{
                    position: 'fixed',
                    top: edges?.top ?? Math.max(0, Math.round(box.current?.closest('header')?.getBoundingClientRect().bottom ?? 0)),
                    left: 0,
                    right: 0,
                    bottom: 0,
                    zIndex: 49,
                    background: 'rgba(0, 0, 0, 0.45)',
                    // A finger dragged on the dim part does not scroll the page behind it.
                    touchAction: 'none',
                  }}
                />
              ) : null}
              {open ? panel : null}
              {undo ? undoBar : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** R-239: the sidebar's last row (a computer): What's new and the version, outside Settings. */
export function NewsSidebarLink({ active }: { active: boolean }) {
  return (
    <Link to="/news">
      <span
        aria-current={active ? 'page' : undefined}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: space.md,
          minHeight: 44,
          padding: `${space.xs}px ${space.md}px`,
          borderRadius: radius.md,
          background: active ? color.accentSoft : 'transparent',
          color: active ? color.accentBright : color.inkSecondary,
          fontFamily: font.body,
        }}
      >
        <Icon name="news" size={20} />
        <span style={{ display: 'grid' }}>
          <span style={{ fontSize: 14, fontWeight: active ? 700 : 500 }}>What's new</span>
          <span style={{ fontSize: 11, color: color.inkMuted }}>{ADMIN_VERSION}</span>
        </span>
      </span>
    </Link>
  );
}
