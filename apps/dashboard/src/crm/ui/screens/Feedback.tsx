/**
 * More → Send feedback (launch H7): write to MettleUp; the words are in logic/feedback.ts.
 * R-449: the owner's "MettleUp access" card (let MettleUp support look, and what they looked at) lives here, under
 * the questions, where an owner goes when support needs to see his records (it was under Settings → Sign-in & data).
 * R-1212: the Hindi help videos for new members stand between the message box and the questions; under them, every help video
 * about the admin app's own pages (F685).
 * F209: a question sent here is paid from the gym's AI credits (the sign-in key goes with it). With no credit left the
 * answer comes from the help pages; the owner then gets "Ask for credits" (R-1202: starts the message, sends nothing) and a
 * button to the AI Assistant, where the credits are.
 * R-1320: "Your questions" follows the signed-in person to every device (syncHelp, on opening), with every reply of the
 * MettleUp team under its question. A gym without sign-in keeps its list in this browser.
 */

import { useEffect, useRef, useState } from 'react';

import {
  FEEDBACK_MAX,
  FEEDBACK_WORDS,
  HELP_CHANGED_EVENT,
  asksForCredits,
  markHistorySeen,
  rateHelp,
  readHistory,
  refreshHistory,
  sendFeedback,
  syncHelp,
  type HelpReply,
} from '../../logic/feedback';
import { anyWaiting, HELP_HISTORY_WORDS as H, questionShows, type HelpQuestion } from '../../logic/helpHistory';
import { useAuth, useCan } from '../../auth/AuthProvider';
import { t } from '../../lang/lang';
import { ForgeAccessCard } from '../ForgeAccessCard';
import { AllVideosCard } from '../AllVideosCard';
import { HelpVideosCard } from '../HelpVideosCard';
import { useLandOnFound } from '../landOn';
import { Button, Card, PageHeader, TextField, color, font, space, useIsCompact } from '../kit';
import { navigate, useReopenCount } from '../router';
import { takeHelpDraft } from '../helpDraft';
import { SupportLine } from '../SupportLine';
import { takeWantedReply } from '../useHelpReplies';

const POLL_MS = 5_000;

export function FeedbackScreen({ showVideos = false }: { showVideos?: boolean }) {
  // R-1392: what was already asked in the AI Assistant.
  const [text, setText] = useState(() => takeHelpDraft(FEEDBACK_MAX));
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; words: string; reply?: HelpReply; aboutCredits?: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [rated, setRated] = useState<'yes' | 'no' | null>(null);
  // MettleUp access: owners of an online gym only (the server refuses anyone else), as on Settings before.
  const session = useAuth().session;
  const online = session?.online === true;
  // F209: the gym's AI credits pay for the answer. Never the demo gym's (made-up data, no credits).
  const forgeKey = online && !session?.demo ? (session?.ownerKey ?? '') : '';
  const owner = useCan()('eraseOrDemo');

  // R-319 item 10: "Your questions", kept in this browser, with late answers and the team's replies.
  const [history, setHistory] = useState<HelpQuestion[]>(() => readHistory());

  const send = async () => {
    if (sending) return;
    setSending(true);
    setNote(null);
    setRated(null);
    const pending = sendFeedback(text, 'more/feedback', fetch, undefined, forgeKey);
    setHistory(readHistory());
    const r = await pending;
    setHistory(readHistory());
    setSending(false);
    if (r.ok) {
      setText('');
      setNote({ ok: true, words: FEEDBACK_WORDS.sent, reply: r.reply, aboutCredits: asksForCredits(text) });
    } else {
      setNote({ ok: false, words: r.words });
    }
  };

  /** R-1202: starts the message for the owner; he adds the number and taps "Send". */
  const askForCredits = () => {
    setNote(null);
    setText(t(FEEDBACK_WORDS.creditsStart));
    box.current?.querySelector('textarea')?.focus();
  };

  return (
    <>
      <PageHeader title="Help and feedback" />
      <Card>
        <p style={{ margin: 0, fontFamily: font.body, fontSize: 15, lineHeight: 1.5, color: color.inkSecondary }}>{FEEDBACK_WORDS.intro}</p>
        <div ref={box}>
          <TextField
            label="Your message"
            value={text}
            onChange={(v) => {
              setText(v.slice(0, FEEDBACK_MAX));
              if (note?.ok) setNote(null);
            }}
            multiline
          />
        </div>
        <p style={{ margin: 0, fontFamily: font.body, fontSize: 13, lineHeight: 1.5, color: color.inkMuted }}>{FEEDBACK_WORDS.aiPrivacy}</p>
        {note?.reply?.credits ? (
          // F209: the AI was not asked (no credit left, or today's AI questions used): the help pages' answer.
          <div role="status" style={{ marginTop: space.md, padding: space.md, borderRadius: 12, border: `1px solid ${color.border}`, background: color.surfaceSunken }}>
            <p style={{ margin: 0, fontFamily: font.body, fontSize: 15, lineHeight: 1.5, color: color.ink, whiteSpace: 'pre-wrap' }}>{note.aboutCredits ? note.reply.text.replace(FEEDBACK_WORDS.serverAsk, '') : note.reply.text}</p>
            {note.reply.credits === 'no_credits' && owner ? (
              <div style={{ marginTop: space.sm, display: 'grid', justifyItems: 'start', gap: space.sm }}>
                {note.aboutCredits ? (
                  <p style={{ margin: 0, fontFamily: font.body, fontSize: 15, fontWeight: 600, color: color.goodText }}>{t(FEEDBACK_WORDS.creditsAsked)}</p>
                ) : (
                  <Button variant="ghost" onClick={askForCredits} data-testid="credits-ask">
                    {t(FEEDBACK_WORDS.askCredits)}
                  </Button>
                )}
                <Button variant="ghost" onClick={() => navigate('/assistant')}>
                  {FEEDBACK_WORDS.getCredits}
                </Button>
              </div>
            ) : null}
          </div>
        ) : note?.reply?.ai ? (
          <div role="status" style={{ marginTop: space.md, padding: space.md, borderRadius: 12, border: `1px solid ${color.border}`, background: color.surfaceSunken }}>
            <p style={{ margin: 0, fontFamily: font.body, fontSize: 15, lineHeight: 1.5, color: color.ink, whiteSpace: 'pre-wrap' }}>{note.reply.text}</p>
            <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>{FEEDBACK_WORDS.aiNote}</p>
            {rated ? (
              <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 15, fontWeight: 600, color: color.goodText }}>
                {rated === 'yes' ? FEEDBACK_WORDS.thanksYes : FEEDBACK_WORDS.thanksNo}
              </p>
            ) : (
              <div style={{ marginTop: space.sm, display: 'flex', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
                <span style={{ flexGrow: 1, fontFamily: font.body, fontSize: 15, fontWeight: 600, color: color.inkSecondary }}>{FEEDBACK_WORDS.solved}</span>
                {(['yes', 'no'] as const).map((h) => (
                  <Button
                    key={h}
                    variant="ghost"
                    onClick={() => {
                      setRated(h);
                      if (note.reply?.id != null) {
                        void rateHelp(note.reply.id, h).then(() => setHistory(readHistory()));
                      }
                    }}
                  >
                    {h === 'yes' ? 'Yes' : 'No'}
                  </Button>
                ))}
              </div>
            )}
          </div>
        ) : note ? (
          <p
            role="status"
            style={{ margin: `${space.md}px 0 0`, fontFamily: font.body, fontSize: 15, fontWeight: 600, color: note.ok ? color.goodText : color.criticalText }}
          >
            {note.reply?.text ?? note.words}
          </p>
        ) : sending ? (
          <p role="status" style={{ margin: `${space.md}px 0 0`, fontFamily: font.body, fontSize: 15, color: color.inkSecondary }}>
            {H.sending}
          </p>
        ) : null}
        <div style={{ marginTop: space.md }}>
          <Button onClick={() => void send()} disabled={sending || !text.trim()} full>
            {sending ? 'Sending…' : 'Send'}
          </Button>
        </div>
        <SupportLine />
      </Card>
      <HelpVideosCard />
      <AllVideosCard show={showVideos} />
      <YourQuestions history={history} setHistory={setHistory} forgeKey={forgeKey} />
      {online && owner && <ForgeAccessCard />}
    </>
  );
}

function day(at: number): string {
  try {
    return new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch (e) {
    console.warn('[help] date not shown', e);
    return '';
  }
}

/** This person's questions, newest first, with the answer and every reply from the team (`forgeKey` '': of this browser). */
function YourQuestions({ history, setHistory, forgeKey }: { history: HelpQuestion[]; setHistory: (h: HelpQuestion[]) => void; forgeKey: string }) {
  const [now, setNow] = useState(() => Date.now());
  const [newKeys, setNewKeys] = useState<Set<string>>(() => new Set());
  const list = useRef<HTMLDivElement>(null);
  // "Read the reply" in the bell opens this page at that reply: it stands below the message box and the videos.
  // With this page already open, the bell only asks it to apply its address again (reopenPage).
  const reopens = useReopenCount();
  const [{ wanted, tap }, setWanted] = useState(() => ({ wanted: takeWantedReply(), tap: 0 }));
  useEffect(() => {
    const key = takeWantedReply();
    if (key) setWanted({ wanted: key, tap: reopens });
  }, [reopens]);
  useLandOnFound(wanted && newKeys.has(wanted) ? `${wanted}|${tap}` : null);

  // On opening: the person's own list from the server; without a sign-in, late answers for this browser's list.
  useEffect(() => {
    void (forgeKey ? syncHelp(forgeKey) : refreshHistory()).then(() => setHistory(readHistory()));
  }, [forgeKey, setHistory]);

  // The bell found something while this page is open: only the saved list is read again, so there is no loop.
  useEffect(() => {
    const changed = () => setHistory(readHistory());
    window.addEventListener(HELP_CHANGED_EVENT, changed);
    return () => window.removeEventListener(HELP_CHANGED_EVENT, changed);
  }, [setHistory]);

  // A reply not read before is "New" while this page is open.
  useEffect(() => {
    const fresh = history.filter((q) => q.reply && !q.replySeen).map((q) => q.key);
    setNewKeys((prev) => (fresh.every((k) => prev.has(k)) ? prev : new Set([...prev, ...fresh])));
  }, [history]);

  // It counts as read when its first line was on the screen: the list stands below the message box and the videos, so a
  // reply that comes while somebody writes there must not take the dot of the bell away.
  const compact = useIsCompact();
  const unread = history.filter((q) => q.reply && !q.replySeen).map((q) => `${q.key}:${q.replyAt}`).join(' ');
  useEffect(() => {
    if (!unread || !list.current) return undefined;
    const titles = Array.from(list.current.querySelectorAll<HTMLElement>('[data-unread-reply]'));
    const read = (el: Element) => setHistory(markHistorySeen(el.getAttribute('data-unread-reply') ?? ''));
    if (typeof IntersectionObserver === 'undefined') {
      titles.forEach(read);
      return undefined;
    }
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          read(e.target);
        }
      },
      // Without a phone's bars at the top and the bottom, which cover the page. A computer has none: there the bell's
      // "Read the reply" puts the reply 8 px from the top.
      { rootMargin: compact ? '-64px 0px -80px 0px' : '0px', threshold: 1 },
    );
    titles.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [unread, setHistory, compact]);

  // An answer on its way: ask again every few seconds.
  const waiting = anyWaiting(history, now);
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => {
      setNow(Date.now());
      void refreshHistory().then(setHistory);
    }, POLL_MS);
    return () => window.clearInterval(t);
  }, [waiting, setHistory]);

  const text = (size: number, c: string, weight = 400) => ({ margin: 0, fontFamily: font.body, fontSize: size, lineHeight: 1.5, color: c, fontWeight: weight }) as const;
  return (
    <Card style={{ marginTop: space.lg }}>
      <div ref={list}>
        <h2 style={{ margin: 0, fontFamily: font.display, fontSize: 18, color: color.ink }}>{H.title}</h2>
        {history.length === 0 ? (
          <p style={{ ...text(15, color.inkSecondary), marginTop: space.sm }}>{t(forgeKey ? H.emptySignedIn : H.empty)}</p>
        ) : (
          history.map((q) => {
            const shows = questionShows(q, now);
            const isNew = newKeys.has(q.key);
            return (
              <div key={q.key} style={{ marginTop: space.md, paddingTop: space.md, borderTop: `1px solid ${color.border}`, display: 'grid', gap: space.xs }}>
                <p style={text(12, color.inkMuted)}>{day(q.at)}</p>
                <p style={{ ...text(15, color.ink, 600), whiteSpace: 'pre-wrap' }}>{q.text}</p>
                {shows === 'waiting' ? <p role="status" style={text(15, color.inkSecondary)}>{H.waiting}</p> : null}
                {shows === 'answer' ? (
                  <div style={{ padding: space.md, borderRadius: 12, border: `1px solid ${color.border}`, background: color.surfaceSunken }}>
                    <p style={{ ...text(15, color.ink), whiteSpace: 'pre-wrap' }}>{q.answer}</p>
                    <p style={{ ...text(12, color.inkMuted), marginTop: space.xs }}>{FEEDBACK_WORDS.aiNote}</p>
                    {q.rated ? <p style={{ ...text(13, color.inkSecondary), marginTop: space.xs }}>{q.rated === 'yes' ? H.youSaidYes : H.youSaidNo}</p> : null}
                  </div>
                ) : null}
                {shows === 'team-will-reply' ? <p style={text(15, color.inkSecondary)}>{H.teamWillReply}</p> : null}
                {q.replies.map((r, i) => {
                  // "New" stands on the newest reply (the last one): the read mark is of that one.
                  const newest = i === q.replies.length - 1;
                  const fresh = isNew && newest;
                  return (
                    <div
                      key={`${r.at}:${i}`}
                      data-testid="team-reply"
                      data-found-row={fresh && q.key === wanted ? '' : undefined}
                      style={{ padding: space.md, borderRadius: 12, border: `1px solid ${fresh ? color.accent : color.border}`, background: color.surfaceSunken }}
                    >
                      <p data-unread-reply={newest && q.reply && !q.replySeen ? q.key : undefined} style={text(13, color.ink, 700)}>
                        {H.replyTitle}
                        {fresh ? (
                          <span style={{ marginLeft: space.sm, padding: '1px 8px', borderRadius: 999, background: color.accentSoft, color: color.ink, fontSize: 12 }}>
                            {H.newBadge}
                          </span>
                        ) : null}
                      </p>
                      {q.replies.length > 1 && r.at ? <p style={text(12, color.inkMuted)}>{day(Date.parse(r.at))}</p> : null}
                      <p style={{ ...text(15, color.ink), whiteSpace: 'pre-wrap', marginTop: space.xs }}>{r.text}</p>
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </Card>
  );
}
