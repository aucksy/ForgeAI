/**
 * Enquiries (Gym Panel step 5, 15 Oct 2026) — people who asked about joining and have not joined
 * yet. GoGym4U and GymBook both have this; owners open it every morning to see who to call.
 *
 * The default chip is "who to call today" (overdue + due today, the longest overdue first). Each
 * row is one person with the four things an owner does next: call, WhatsApp, make them a member,
 * or move the call to another day — and "Nahi aayenge" to close it, with an undo.
 * The bucket and message rules live in logic/enquiries.ts (pure, tested).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { dialMobileInput } from '@forgeai/theme';

import { useCan } from '../../auth/AuthProvider';
import { useCrm } from '../../store';
import { dateISOFromEpoch, formatDay, relativeDay } from '../../logic/dates';
import {
  asLostReason,
  asSource,
  emptyEnquiryForm,
  ENQUIRY_SOURCES,
  enquiryBucket,
  joinedBySource,
  LOST_REASONS,
  lostReasonLabel,
  sourceLabel,
  sourceRowWords,
  ENQUIRY_FILTERS,
  enquiryFilterFrom,
  filterCounts,
  filterEnquiries,
  enquiryGoneButton,
  enquirySearchEmpty,
  matchesEnquiry,
  findOpenDuplicate,
  followUpMessage,
  followUpPicks,
  validateEnquiry,
  type EnquiryField,
  type EnquiryFilter,
  type EnquiryFormDraft,
} from '../../logic/enquiries';
import { friendReward, invitedAgainOf, invitedAgainWords, referralOf, rewardLineFor, type ByHand, type FriendReward } from '../../logic/referrals';
import { NUMBER_NOT_CHECKED_WORDS, numberNotChecked, numberNotCheckedWords } from '../../logic/numberNotChecked';
import { t } from '../../lang/lang';
import { formTyped, saveMayLand } from '../../logic/formTyped';
import { useCloseAsk } from '../closeAsk';
import { memberPrefill, selfJoinOf } from '../../logic/selfJoin';
import { LATE_SAVE_WORDS, deskAskBeforeSave, deskAskOf, markEnquiryJoined, markJoinedLater } from '../../logic/deskAsk';
import { OFFLINE_SAVE_WORDS } from '../../data/cloud';
import { useOffline } from '../offlineContext';
import { PAGE_ASK_PREFIX, pageAskOf } from '../../gympage/logic';
import { useJoinPayHeld, useJoinPayOn, usePageAiOn, usePagesOpen } from '../../gympage/pagesOpen';
import {
  CHAT_STATUS_WORDS,
  PAGE_CHAT_PREFIXES,
  chatLineNote,
  chatNeedsOwner,
  chatsNeedingOwnerFirst,
  markChatDone,
  noNumber,
  pageChatOf,
} from '../../logic/pageChat';
import { formatINR } from '../../logic/money';
import { ENQUIRY_PAY_WORDS, enquiryPayLine, joinMoneyKnown, joinPayFor, rowKnown, type JoinMoneyKnown } from '../../logic/joinPay';
import { startRenewLooks } from '../../logic/renewLooks';
import { joinPays, type JoinPay } from '../../pay/payApi';
import { payStateKnown, useDeskPay } from '../../pay/useDeskPay';
import { useJoinMoneyCheck, type Unchecked } from '../../pay/useJoinMoneyCheck';
import type { CrmSnapshot } from '../../data/adapter';
import { DIAL_CODES, findDuplicatePhone, formatPhone, normalizePhone, phoneDigits } from '../../logic/members';
import { whatsAppHref } from '../../shop/invite';
import type { Enquiry, Member } from '../../types';
import { MemberFormSheet } from '../forms/MemberFormSheet';
import { closeJoinPays, DeclineFlow, RequestSheet } from '../forms/MemberSheet';
import { DECLINE_WORDS, declinedOf, firstName, isAlreadyDone, moneyToGiveBack, reopenPatch } from '../../logic/decline';
import { hasRealName, numberOnList, ONE_FORM_WORDS } from '../../logic/oneForm';
import {
  Button,
  Card,
  ChipToggle,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pill,
  Row,
  SectionTitle,
  SearchField,
  SelectField,
  Sheet,
  TextField,
  UndoBar,
  TOUCH,
  color,
  font,
  radius,
  space,
} from '../kit';
import { navigate, useReopenCount } from '../router';
import { useLandOnFound } from '../landOn';
import { foundExactly, isExactly } from '../../logic/alertInbox';
import { newRequestId } from '../../data/local';
import { DayField } from '../DayField';
import { JoinPhoto } from '../JoinPhoto';

/** R-1360: as on Today: how often the join page's payments are read again while people can pay there. */
const JOIN_PAYS_EVERY_MS = 2 * 60_000;
const NO_PAYS: readonly JoinPay[] = [];

function filterLabel(f: EnquiryFilter): string {
  switch (f) {
    case 'due':
      return 'Follow up today';
    case 'later':
      return 'Later';
    case 'joined':
      return 'Joined';
    case 'lost':
      return 'Not interested';
    case 'declined':
      // R-995 item 6 (10 Dec prototype): declined membership requests have their own chip.
      return 'Declined';
    case 'all':
      return 'All';
  }
}

export function EnquiriesScreen({
  startAdding,
  startWith,
  find,
}: {
  startAdding?: boolean;
  startWith?: string;
  /** R-687: from /enquiries/find/<name>: a bell card's person, or the one the Assistant just saved. */
  find?: string;
} = {}) {
  const { snapshot, today, updateEnquiry, extendMembership, freshSnapshot } = useCrm();
  const enquiries = snapshot.enquiries ?? [];
  // F147: adding free days to a plan is the owner's (the same right as "Freeze / extra days").
  const canReward = useCan()('freeze');
  // memberId set = opened straight after "Add as member": closing it opens that new member's page.
  const [thanking, setThanking] = useState<{ enquiryId: string; memberId: string | null } | null>(null);
  // R-687: /enquiries/<chip> starts on that chip (a finished History card opens the chip that shows its person).
  // Code review 2 (30 Nov 2026): /enquiries/find/<name> starts on All with the name in the search box. A chip worked out
  // for a person goes stale (a "called back" person is due again; tomorrow a "Later" one is in "Follow up today").
  const [filter, setFilter] = useState<EnquiryFilter>(() => (find ? 'all' : (enquiryFilterFrom(startWith) ?? 'due')));
  const [query, setQuery] = useState(find ?? '');
  const [adding, setAdding] = useState(Boolean(startAdding));
  const [rescheduling, setRescheduling] = useState<Enquiry | null>(null);
  // desk-day-fixes: the "Call again" box opened by itself, after a tap on Call or WhatsApp.
  const [afterContact, setAfterContact] = useState(false);
  const { offline } = useOffline();
  const [converting, setConverting] = useState<Enquiry | null>(null);
  const [unchecked, setUnchecked] = useState<Unchecked>(undefined);
  // R-978: Decline on a request (app or web page), with its reason, note and the money tick.
  const [declineFor, setDeclineFor] = useState<Enquiry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<Enquiry | null>(null);

  const counts = useMemo(() => filterCounts(enquiries, today), [enquiries, today]);
  // Launch audit 3 Nov 2026: which source brings people who join (only enquiries with a source).
  const sources = useMemo(() => joinedBySource(enquiries), [enquiries]);
  // F208: while the web page's AI helper is on, the chats that need the owner come first.
  const pageAi = usePageAiOn();
  // R-950 piece D: how each open "Joined online" request is paid, read as Today's card reads it (once per visit; only
  // while the gym takes payments and a request that could be paid online is open).
  const { state: deskPay, key: payKey } = useDeskPay();
  const payOn = deskPay?.on === true && Boolean(payKey);
  const joinWaiting = useMemo(() => enquiries.some((e) => e.status === 'open' && Boolean(selfJoinOf(e)) && !selfJoinOf(e)?.trial), [enquiries]);
  // R-1360: the list with its gym key (after a change of branch, the old gym's list counts for nothing), and as on Today:
  // read again every 2 minutes while people can pay when they join, else until one answer came.
  const [payRead, setPayRead] = useState<{ key: string; list: JoinPay[]; read: boolean; failed: boolean } | null>(null);
  const mine = payRead !== null && payRead.key === payKey ? payRead : null;
  const joinPayList = mine?.list ?? NO_PAYS;
  const held = useJoinPayHeld();
  const joinPayOn = useJoinPayOn();
  // The same rule as Today's card (JoinedOnlineCard.tsx).
  const payOff = payKey === null || (deskPay !== null && !deskPay.on && payStateKnown(deskPay) && (held || deskPay.why !== 'NOT_READY'));
  const known = joinMoneyKnown({ held, off: payOff, read: mine?.read === true, lastFailed: mine?.failed === true });
  const loadPays = useCallback(
    async (enquiryId?: string): Promise<JoinPay[] | null> => {
      if (!payKey) return null;
      try {
        const list = await joinPays(payKey, enquiryId);
        setPayRead({ key: payKey, list, read: true, failed: false });
        return list;
      } catch (e) {
        console.warn('[join-pay] Enquiries: payments on the join page not read', e instanceof Error ? e.message : e);
        setPayRead((old) => ({ ...(old?.key === payKey ? old : { key: payKey, list: [], read: false }), failed: true }));
        return null;
      }
    },
    [payKey],
  );
  const readsPays = joinWaiting && (payOn || (!held && !payOff && deskPay !== null));
  const againPays = joinPayOn || joinPayList.some((p) => p.status === 'open');
  useEffect(() => {
    if (!readsPays) return undefined;
    return startRenewLooks(async () => (await loadPays()) !== null, againPays, JOIN_PAYS_EVERY_MS);
  }, [readsPays, loadPays, againPays]);
  const money = useJoinMoneyCheck({ place: 'enquiries', key: payOff ? null : payKey, held, pays: joinPayList, load: loadPays, tell: setError, leave: () => setConverting(null) });
  const convert = (e: Enquiry) => {
    const go = (next: Unchecked) => {
      setUnchecked(() => next);
      setConverting(e);
    };
    const join = selfJoinOf(e);
    if (join && !join.trial && !join.paid) money.tap(e, go);
    else go(undefined);
  };
  /** "Decline" reads the payments first, as on Today: a person who paid is never declined as "not paid". */
  const [declineCheck, setDeclineCheck] = useState<{ id: string; failed: boolean } | null>(null);
  const checksMoney = (e: Enquiry) => {
    const join = selfJoinOf(e);
    return Boolean(join && !join.trial && !join.paid) && !held && !payOff;
  };
  const decline = async (e: Enquiry) => {
    let known = true;
    if (checksMoney(e)) {
      setDeclineCheck({ id: e.id, failed: false });
      known = (await loadPays(e.id)) !== null;
    }
    // Not known: the row says so, and the box stays closed.
    setDeclineCheck(known ? null : { id: e.id, failed: true });
    if (known) setDeclineFor(e);
  };
  /** At "Yes, decline": read once more, so money that came in while the box was open is never declined unseen. */
  const beforeDecline = async (e: Enquiry) => {
    if (!checksMoney(e)) return closeJoinPays(payKey, e, joinPayList);
    const list = await loadPays(e.id);
    if (!list) throw new Error(t('Could not check their online payment. Check your internet and try again.'));
    const join = selfJoinOf(e);
    if (join && !moneyOf(e) && moneyToGiveBack(join, joinPayFor(e.id, list))) throw new Error(t(DECLINE_WORDS.paidJustNow, { name: firstName(e.name) }));
    return closeJoinPays(payKey, e, list);
  };
  const rows = useMemo(() => {
    const list = filterEnquiries(enquiries, filter, today).filter((e) => matchesEnquiry(e, query));
    return pageAi ? chatsNeedingOwnerFirst(list) : list;
  }, [enquiries, filter, today, pageAi, query]);

  // Code review 2 (findings 2 and 4): the page is not rebuilt when its address changes (the Undo bar and an open sheet
  // stay), so the address is applied here: another card, another chip, or the same card tapped again (reopenPage).
  const reopens = useReopenCount();
  const firstOpen = useRef(true);
  useEffect(() => {
    if (firstOpen.current) {
      firstOpen.current = false;
      return;
    }
    if (find) {
      setFilter('all');
      setQuery(find);
      return;
    }
    setFilter(enquiryFilterFrom(startWith) ?? 'due');
    setQuery('');
  }, [find, startWith, reopens]);
  // R-687 G5: while the box still holds the card's name, the page opens at that person.
  // Code review 4 (30 Nov 2026): only a row that IS the person (their first name or whole name) is ringed, never the
  // first partial match: with Kiran's enquiry deleted, "Kiran" must not ring Ravi Kiran. When no row is the person,
  // the page says Kiran is no longer in Enquiries above the rows that only share the name.
  const wanted = find?.trim().toLowerCase() ?? '';
  const fromCard = wanted !== '' && query.trim().toLowerCase() === wanted;
  const foundId = fromCard ? (foundExactly(rows, (e) => e.name, wanted)?.id ?? null) : null;
  const goneFromCard = fromCard && filter === 'all' && rows.length > 0 && !rows.some((e) => isExactly(e.name, wanted));
  useLandOnFound(foundId ? `${wanted}|${reopens}|${foundId}` : null);

  // The undo bar goes away on its own; the "Nahi aayenge" chip keeps a permanent way back.
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), 8000);
    return () => window.clearTimeout(t);
  }, [undo]);

  const run = useCallback(async (op: () => Promise<void>) => {
    setError(null);
    try {
      await op();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that.');
    }
  }, []);

  const markLost = (e: Enquiry) =>
    run(async () => {
      await updateEnquiry(e.id, { status: 'lost' });
      setUndo(e);
    });

  // R-978: Reopen also clears a decline (the request is open again, with nothing of the decline left on it).
  const reopen = (e: Enquiry) =>
    run(async () => {
      await updateEnquiry(e.id, reopenPatch());
      setUndo(null);
    });

  /** R-978: the money already paid for this request, which Decline does not give back. */
  const moneyOf = (e: Enquiry) => {
    const j = selfJoinOf(e);
    return j ? moneyToGiveBack(j, joinPayFor(e.id, joinPayList)) : null;
  };

  /** F208: the owner answered the visitor; the chat stays, it leaves the top until the visitor needs them again. */
  const chatDone = (e: Enquiry) =>
    run(async () => {
      const chat = markChatDone(e, Date.now());
      if (chat) await updateEnquiry(e.id, { pageChat: chat });
    });

  const setLostReason = (e: Enquiry, value: string) =>
    run(async () => {
      await updateEnquiry(e.id, { lostReason: asLostReason(value) });
    });

  /**
   * F147: the owner's one tap. The days go on the member's plan as ordinary "extra days" (the note names
   * the friend), then the enquiry remembers it so the offer never shows again. A second tap after a lost
   * save finds the note already on the plan and only marks the enquiry. R-1207: `byHand` = "Yes, it is done".
   */
  const giveReward = (e: Enquiry, byHand: ByHand | null) =>
    giveFriendReward(e, snapshot, today, extendMembership, updateEnquiry, byHand, freshSnapshot);

  /** After "Add as member": a referred friend opens the thank-you first, when there is one to give. */
  const joined = (e: Enquiry, member: Member) => {
    const ref = referralOf(e);
    const ready = friendReward({ ...e, status: 'joined', memberId: member.id }, snapshot, today).kind === 'ready';
    if (ref && ready && canReward) setThanking({ enquiryId: e.id, memberId: member.id });
    else navigate(`/members/${member.id}`);
  };

  const thankingEnquiry = thanking ? enquiries.find((x) => x.id === thanking.enquiryId) ?? null : null;

  const addButton = <Button needsInternet onClick={() => setAdding(true)}>+ Add enquiry</Button>;

  return (
    <>
      <PageHeader
        title="Enquiries"
        subtitle="People who asked about joining"
        actions={addButton}
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <div style={{ marginBottom: space.lg }}>
        <ChipToggle
          label="Show enquiries"
          value={filter}
          onChange={(v) => setFilter(v as EnquiryFilter)}
          options={ENQUIRY_FILTERS.map((f) => ({ value: f, label: filterLabel(f), count: counts[f] }))}
        />
      </div>

      {sources.length > 0 && (
        <Card style={{ marginBottom: space.lg }}>
          <SectionTitle>Where enquiries came from</SectionTitle>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4, fontFamily: font.body, fontSize: 14, color: color.ink }}>
            {sources.map((r) => (
              <li key={r.source}>{sourceRowWords(r)}</li>
            ))}
          </ul>
        </Card>
      )}

      {(enquiries.length > 0 || query !== '') && (
        <div style={{ marginBottom: space.md }}>
          <SearchField value={query} onChange={setQuery} placeholder={t('Search name or mobile number')} />
        </div>
      )}

      {goneFromCard ? (
        <div data-gone-notice style={{ marginBottom: space.md }}>
          <Card>
            <EmptyState
              title="Not in Enquiries"
              body={enquirySearchEmpty(query, true)}
              action={
                <Button wrap onClick={() => navigate(`/members/find/${encodeURIComponent(query.trim())}`)}>
                  {enquiryGoneButton(query)}
                </Button>
              }
            />
          </Card>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <Card>
          {query.trim() ? (
            // Code review 2: a card's person who is not on the list any more (deleted) is said plainly, by name.
            <EmptyState
              title={fromCard && filter === 'all' ? 'Not in Enquiries' : 'Nobody matches that'}
              body={enquirySearchEmpty(query, fromCard && filter === 'all')}
              action={
                fromCard && filter === 'all' ? (
                  // G5 round 4: the person most often became a member; this opens Members with their name searched.
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' }}>
                    <Button wrap onClick={() => navigate(`/members/find/${encodeURIComponent(query.trim())}`)}>
                      {enquiryGoneButton(query)}
                    </Button>
                    <Button variant="ghost" wrap onClick={() => setQuery('')}>
                      Show every enquiry
                    </Button>
                  </div>
                ) : (
                  <Button variant="ghost" wrap onClick={() => setQuery('')}>
                    Show every enquiry
                  </Button>
                )
              }
            />
          ) : (
            <EmptyEnquiries filter={filter} total={enquiries.length} action={addButton} />
          )}
        </Card>
      ) : (
        <Card pad={0}>
          {rows.map((e, i) => (
            <EnquiryRow
              key={e.id}
              enquiry={e}
              first={i === 0}
              found={e.id === foundId}
              today={today}
              gymName={snapshot.gym.name}
              onConvert={() => convert(e)}
              checking={money.busyId === e.id}
              busy={money.busyId !== null || (declineCheck !== null && !declineCheck.failed)}
              declineFailed={declineCheck?.id === e.id && declineCheck.failed}
              onReschedule={() => {
                setAfterContact(false);
                setRescheduling(e);
              }}
              onContacted={
                asksNextDay(e, today) && !offline
                  ? () => {
                      setAfterContact(true);
                      setRescheduling(e);
                    }
                  : undefined
              }
              onLost={() => void markLost(e)}
              onDecline={() => void decline(e)}
              onReopen={() => void reopen(e)}
              onLostReason={(v) => void setLostReason(e, v)}
              reward={friendReward(e, snapshot, today)}
              canReward={canReward}
              onReward={() => setThanking({ enquiryId: e.id, memberId: null })}
              onChatDone={() => void chatDone(e)}
              joinPayList={joinPayList}
              known={known}
            />
          ))}
        </Card>
      )}

      {undo && (
        <UndoBar
          message={`${undo.name}: marked not interested.`}
          onUndo={() => void reopen(undo)}
        />
      )}

      {adding && <AddEnquirySheet onClose={() => setAdding(false)} />}
      {rescheduling && <FollowUpSheet enquiry={rescheduling} afterContact={afterContact} onClose={() => setRescheduling(null)} />}
      {declineFor && (
        <DeclineFlow
          enquiry={declineFor}
          money={moneyOf(declineFor)}
          beforeDecline={() => beforeDecline(declineFor)}
          onKeep={() => setDeclineFor(null)}
          onDone={() => setDeclineFor(null)}
        />
      )}
      {converting && (
        <ConvertFlow
          enquiry={converting}
          members={snapshot.members}
          money={moneyOf(converting)}
          beforeDecline={() => beforeDecline(converting)}
          unchecked={unchecked}
          onClose={() => setConverting(null)}
          onError={setError}
          onJoined={(member) => joined(converting, member)}
        />
      )}
      {/* After the form: money that comes in while the form is open is told on top of it. */}
      {money.sheet}
      {thanking && thankingEnquiry && (
        <ThankSheet
          reward={friendReward(thankingEnquiry, snapshot, today)}
          friendName={thankingEnquiry.name}
          afterJoin={thanking.memberId !== null}
          onGive={(byHand) => giveReward(thankingEnquiry, byHand)}
          onClose={() => {
            const next = thanking.memberId;
            setThanking(null);
            if (next) navigate(`/members/${next}`);
          }}
        />
      )}
    </>
  );
}

/** R-1207 (D18): what the thank-you did. 'already': the days were given before, and none was added now. */
type ThankResult = { kind: 'added'; days: number; to: string } | { kind: 'already' };

/**
 * F147: the owner's one tap (see giveReward above). Shared with Today's "Joined online" (R-513). With `byHand` (days the
 * owner gave by hand were the thank-you) no day is added. The answer is read from the newest records: another desk may
 * have answered the same question a second ago.
 */
async function giveFriendReward(
  e: Enquiry,
  snapshot: CrmSnapshot,
  today: string,
  extendMembership: (membershipId: string, days: number, reason: string) => Promise<unknown>,
  updateEnquiry: (id: string, patch: { referral: NonNullable<Enquiry['referral']> }) => Promise<unknown>,
  byHand: ByHand | null,
  freshSnapshot: () => Promise<CrmSnapshot>,
): Promise<ThankResult> {
  const r = friendReward(e, snapshot, today);
  const ref = referralOf(e);
  // Another desk answered while this sheet was open.
  if (r.kind === 'given') return { kind: 'already' };
  if (r.kind !== 'ready' || !ref) throw new Error(t('Could not add the free days. Try again.'));
  // A first tap can have added the days and then failed: those days count, also when he now says "Yes, it is done".
  const done = rewardLineFor(snapshot.memberships, snapshot.enquiries ?? [], r.member.id, e);
  if (!byHand && !done) await extendMembership(r.membership.id, r.days, r.reason);
  const rewardGiven = done
    ? { days: done.days, membershipId: done.membership.id, on: today }
    : byHand
    ? { days: byHand.days, membershipId: byHand.membershipId, on: byHand.at === null ? today : dateISOFromEpoch(byHand.at) }
    : { days: r.days, membershipId: r.membership.id, on: today };
  await updateEnquiry(e.id, { referral: { ...ref, rewardGiven } });
  try {
    const now = await freshSnapshot();
    const line = rewardLineFor(now.memberships, now.enquiries ?? [], r.member.id, e);
    return line ? { kind: 'added', days: line.days, to: line.membership.endsOn } : { kind: 'already' };
  } catch {
    // Saved, but the newest records could not be read: what this desk did itself.
    return byHand ? { kind: 'already' } : { kind: 'added', days: r.days, to: r.newEnd };
  }
}

/**
 * R-513: "Make member" on Today's "Joined online" card. The same steps as "Add as member" on this screen: the
 * filled-in Add member form, then Sell membership on the plan they picked (nothing collected: they pay at the
 * desk), the F147 thank-you when a member invited them, then the new member's page.
 */
export function MakeMemberFlow({
  enquiry,
  money,
  beforeDecline,
  unchecked,
  onClose,
  onError,
}: {
  enquiry: Enquiry;
  money?: { amountP: number } | null;
  beforeDecline?: () => Promise<void>;
  /** R-1360: they may have paid online (pay/useJoinMoneyCheck.tsx). */
  unchecked?: () => void;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const { snapshot, today, updateEnquiry, extendMembership, freshSnapshot } = useCrm();
  const canReward = useCan()('freeze');
  const [thankFor, setThankFor] = useState<string | null>(null);
  const thanking = useRef(false);
  const fresh = (snapshot.enquiries ?? []).find((x) => x.id === enquiry.id) ?? enquiry;

  if (thankFor) {
    return (
      <ThankSheet
        reward={friendReward(fresh, snapshot, today)}
        friendName={fresh.name}
        afterJoin
        onGive={(byHand) => giveFriendReward(fresh, snapshot, today, extendMembership, updateEnquiry, byHand, freshSnapshot)}
        onClose={() => {
          onClose();
          navigate(`/members/${thankFor}`);
        }}
      />
    );
  }
  return (
    <ConvertFlow
      enquiry={enquiry}
      members={snapshot.members}
      money={money}
      beforeDecline={beforeDecline}
      unchecked={unchecked}
      onClose={() => {
        if (!thanking.current) onClose();
      }}
      onError={onError}
      onJoined={(member) => {
        const ready = friendReward({ ...enquiry, status: 'joined', memberId: member.id }, snapshot, today).kind === 'ready';
        if (referralOf(enquiry) && ready && canReward) {
          thanking.current = true;
          setThankFor(member.id);
        } else navigate(`/members/${member.id}`);
      }}
    />
  );
}

/** R-513: the row's line for a "Become a member" request. */
function selfJoinLine(e: Enquiry): string | null {
  const j = selfJoinOf(e);
  if (!j) return null;
  // F210 (0088): a free trial picked on the page instead of a plan.
  if (j.trial) {
    const days = j.trial.days === 1 ? '1 day' : `${j.trial.days} days`;
    return `Free trial online: ${days}, ${formatDay(j.startsOn)} to ${formatDay(j.trial.endsOn)}. Nothing paid.`;
  }
  // R-950 piece D: the money and how it is paid are on the line under this one (enquiryPayLine).
  return `Asked to join online: ${j.planName}, from ${formatDay(j.startsOn)}.`;
}

function EmptyEnquiries({ filter, total, action }: { filter: EnquiryFilter; total: number; action: ReactNode }) {
  if (total === 0) {
    return (
      <EmptyState
        title="No enquiries yet"
        body="When someone walks in or calls to ask about joining, add them here with a day to call back."
        action={action}
      />
    );
  }
  const [title, body] =
    filter === 'due'
      ? ['Nobody to call today', 'Every follow-up is on a later day.']
      : filter === 'later'
        ? ['Nothing scheduled later', undefined]
        : filter === 'joined'
          ? ['Nobody has joined from an enquiry yet', undefined]
          : filter === 'lost'
            ? ['Nobody marked not interested', undefined]
            : filter === 'declined'
              ? ['No declined requests', undefined]
              : ['No enquiries', undefined];
  return <EmptyState title={title} body={body} />;
}

// ---------------------------------------------------------------- one row

/**
 * desk-day-fixes: after a call to a person who is due, the page asks for the next day. Not for a request from the app or
 * the web page (Approve and Decline are its next step), nor for "Ask the desk to add me". PURE.
 */
function asksNextDay(e: Enquiry, today: string): boolean {
  if (e.status !== 'open' || selfJoinOf(e) !== null || deskAskOf(e) !== null) return false;
  const bucket = enquiryBucket(e, today);
  return bucket === 'overdue' || bucket === 'today';
}

function EnquiryRow({
  enquiry: e,
  first,
  found,
  today,
  gymName,
  onConvert,
  onReschedule,
  onContacted,
  onLost,
  onDecline,
  onReopen,
  onLostReason,
  reward,
  canReward,
  onReward,
  onChatDone,
  joinPayList,
  known,
  checking,
  busy,
  declineFailed,
}: {
  enquiry: Enquiry;
  first: boolean;
  /** R-687 G5: the person a bell card opened this page at (landOn.ts brings them on screen). */
  found?: boolean;
  today: string;
  gymName: string;
  onConvert: () => void;
  onReschedule: () => void;
  /** Call or WhatsApp was tapped for a person who is due: ask for the next day. */
  onContacted?: () => void;
  onLost: () => void;
  /** R-978: Decline, for a "Become a member" request (app or web page) in place of "Not interested". */
  onDecline: () => void;
  onReopen: () => void;
  onLostReason: (value: string) => void;
  reward: FriendReward;
  canReward: boolean;
  onReward: () => void;
  onChatDone: () => void;
  /** R-950 piece D: the join page's payments (Today's card reads the same list). */
  joinPayList: readonly JoinPay[];
  /** R-1360: does the panel know who paid online? (logic/joinPay.ts) */
  known: JoinMoneyKnown;
  /** The check before "Add as member" runs for this row; `busy`: for any row. */
  checking: boolean;
  busy: boolean;
  /** "Decline" could not read the payments. */
  declineFailed: boolean;
}) {
  const bucket = enquiryBucket(e, today);
  const referral = referralOf(e);
  // R-539 (0085): a member invited this person again (their number was already an open enquiry).
  const again = invitedAgainOf(e);
  const againWords = again ? invitedAgainWords(again) : null;
  // F207: a question asked on the gym's web page (the server also put it on the interest line, for older apps). Shown
  // only while gym web pages are open to visitors (pagesOpen.ts); the interest line's copy of it never shows.
  const asked = pageAskOf(e);
  const pageAsk = usePagesOpen() ? asked : null;
  // F208: the visitor's whole chat with the web page's AI helper (supabase 0094), only while PAGE_AI is on.
  const chatRaw = pageChatOf(e);
  const chat = usePageAiOn() ? chatRaw : null;
  const needsOwner = chatNeedsOwner(chat);
  const numberless = noNumber(e);
  const open = e.status === 'open';
  const request = selfJoinOf(e) !== null;
  const declined = declinedOf(e);
  const followTone =
    bucket === 'overdue' ? color.criticalText : bucket === 'today' ? color.warning : color.inkSecondary;

  return (
    <div
      data-found-row={found ? '' : undefined}
      style={{
        padding: space.lg,
        borderTop: first ? 'none' : `1px solid ${color.border}`,
        display: 'grid',
        gap: space.md,
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', gap: space.md, alignItems: 'flex-start', justifyContent: 'space-between', minWidth: 0 }}>
        {/* R-950: the face photo added when joining online, round, beside the name (0148). */}
        {selfJoinOf(e) && <JoinPhoto enquiryId={e.id} />}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, color: color.ink, overflowWrap: 'anywhere' }}>
            {e.name}
          </div>
          <div style={{ fontFamily: font.mono, fontSize: 13, color: color.inkSecondary, marginTop: 2 }}>
            {numberless ? <span style={{ fontFamily: font.body }}>No number left yet</span> : formatPhone(e.phone)}
          </div>
          {/* R-653 (0123): a web form's typed number; nobody confirmed it. Never on Join online. */}
          {!numberless && numberNotChecked(e) && (
            // Feel review 29 Nov: a warning bar on the left, so it does not read like the grey notes around it.
            <div
              data-testid="number-not-confirmed"
              style={{ marginTop: space.xs, minWidth: 0, borderLeft: `3px solid ${color.warning}`, paddingLeft: space.sm }}
            >
              <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color: color.warning }}>{t(NUMBER_NOT_CHECKED_WORDS.label)}</div>
              <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary, overflowWrap: 'anywhere' }}>
                {(({ line, vars }) => t(line, vars))(numberNotCheckedWords(referralOf(e) != null, e.name))}
              </div>
            </div>
          )}
          {/* R-513: the server's "Joined online: ..." note (F210: "Free trial online: ...") is the older app's copy of the line below. */}
          {e.interest && !(selfJoinLine(e) && (e.interest.startsWith('Joined online:') || e.interest.startsWith('Free trial online:'))) && !(asked && e.interest.startsWith(PAGE_ASK_PREFIX)) && !(chat && PAGE_CHAT_PREFIXES.some((x) => e.interest?.startsWith(x))) && (
            <div style={{ fontFamily: font.body, fontSize: 13, color: color.ink, marginTop: 4, overflowWrap: 'anywhere' }}>
              {e.interest}
            </div>
          )}
          {selfJoinLine(e) && (
            <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.accentBright, marginTop: 4, overflowWrap: 'anywhere' }}>
              {selfJoinLine(e)}
            </div>
          )}
          {(() => {
            // R-950 piece D: how this request is paid, while it is open (not for a free trial: "Nothing paid").
            const j = selfJoinOf(e);
            if (!j || j.trial || !open) return null;
            const pay = enquiryPayLine(j, joinPayFor(e.id, joinPayList), rowKnown(known, joinPayList, e.id));
            return (
              <div
                data-testid="enquiry-join-pay"
                style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: pay.kind === 'paid' ? color.goodText : pay.kind === 'checking' ? color.inkSecondary : color.warning, marginTop: 2, overflowWrap: 'anywhere' }}
              >
                {t(ENQUIRY_PAY_WORDS[pay.kind], { total: formatINR(pay.amountP) })}
              </div>
            );
          })()}
          {pageAsk && (
            <div style={{ marginTop: 4, minWidth: 0 }}>
              <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.accentBright }}>Asked on your web page</div>
              <div style={{ fontFamily: font.body, fontSize: 13, color: color.ink, marginTop: 2, overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>
                {`“${pageAsk.question}”`}
              </div>
            </div>
          )}
          {chat && (
            <div style={{ marginTop: 6, minWidth: 0 }} data-testid="page-chat">
              <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.accentBright }}>Chat on your web page</div>
              <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color: needsOwner ? color.warning : color.inkSecondary, marginTop: 2 }}>
                {CHAT_STATUS_WORDS[chat.status]}
                {chat.status !== 'answered' && !needsOwner ? ' · Done' : ''}
              </div>
              {chat.messages.length > 0 ? (
                <ol
                  aria-label="The whole chat, newest last"
                  style={{ listStyle: 'none', margin: `${space.sm}px 0 0`, padding: space.sm, display: 'grid', gap: 6, maxHeight: 320, overflowY: 'auto', background: color.surfaceSunken, borderRadius: radius.md }}
                >
                  {chat.messages.map((m, i) => {
                    const note = chatLineNote(m);
                    return (
                      <li key={m.id || i} style={{ fontFamily: font.body, fontSize: 13, lineHeight: 1.4, color: color.ink, overflowWrap: 'anywhere' }}>
                        <span style={{ fontWeight: 700, color: m.from === 'ai' ? color.inkSecondary : color.ink }}>{m.from === 'ai' ? 'AI helper: ' : 'Visitor: '}</span>
                        {m.text}
                        {note && <div style={{ fontSize: 12, fontWeight: 600, color: color.warning, marginTop: 1 }}>{note}</div>}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginTop: 2 }}>
                  The chat's messages were deleted 90 days after the last one.
                </div>
              )}
            </div>
          )}
          {/* F147: a friend a member invited from the app. Only the member's name, never their number. */}
          {referral && (
            <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.accentBright, marginTop: 4, overflowWrap: 'anywhere' }}>
              {`Referred by ${referral.by}`}
            </div>
          )}
          {againWords && (
            <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.accentBright, marginTop: 4, overflowWrap: 'anywhere' }}>
              {t(againWords.key, againWords.vars)}
            </div>
          )}
          {sourceLabel(e.source) && (
            <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginTop: 4 }}>
              {`Heard about us: ${sourceLabel(e.source)}`}
            </div>
          )}
          {open && (
            <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: followTone, marginTop: 4 }}>
              {e.followUpOn
                ? `Call back ${formatDay(e.followUpOn)} · ${relativeDay(e.followUpOn, today)}`
                : 'No call-back day set'}
            </div>
          )}
        </div>
        <StatusPill bucket={bucket} declined={declined !== null} />
      </div>

      <div style={actionsGrid}>
        {/* F208: a visitor who only chatted left no number: nothing to call yet. */}
        {!numberless && (
          <>
            <a href={`tel:+${phoneDigits(e.phone)}`} onClick={onContacted} style={linkButton} aria-label={`Call ${e.name}`}>
              Call
            </a>
            <a
              href={whatsAppHref(followUpMessage(e, { name: gymName }), e.phone)}
              target="_blank"
              rel="noreferrer"
              onClick={onContacted}
              style={linkButton}
              aria-label={`WhatsApp ${e.name}`}
            >
              WhatsApp
            </a>
          </>
        )}
        {needsOwner && (
          <Button wrap variant="ghost" needsInternet onClick={onChatDone} ariaLabel={`Mark the web page chat with ${e.name} as done`}>
            Mark as done
          </Button>
        )}
        {open && (
          <>
            <Button wrap needsInternet disabled={request && busy} onClick={onConvert} data-testid="enquiry-add-member" ariaLabel={`Make ${e.name} a member`}>
              {checking ? t('Checking…') : 'Add as member'}
            </Button>
            <Button wrap variant="ghost" needsInternet onClick={onReschedule} ariaLabel={`Change follow-up date for ${e.name}`}>
              Follow-up date
            </Button>
            {/* R-978: a request from the app or the web page is declined (reason and note for the team, a kind line for
                them); "Not interested" stays for enquiries the desk typed. */}
            {request ? (
              <Button wrap variant="ghost" tone="danger" needsInternet disabled={busy} onClick={onDecline} data-testid="r978-row-decline" ariaLabel={t('Decline {name}’s request', { name: e.name })}>
                {t(DECLINE_WORDS.button)}
              </Button>
            ) : (
              /* UAT 5 Nov 2026: an outlined button like its neighbours, not bare red words. */
              <Button wrap variant="ghost" tone="danger" needsInternet onClick={onLost} ariaLabel={`${e.name} is not interested`}>
                Not interested
              </Button>
            )}
          </>
        )}
        {e.status === 'joined' && e.memberId && (
          <Button wrap variant="ghost" onClick={() => navigate(`/members/${e.memberId}`)}>
            Open member
          </Button>
        )}
        {e.status === 'lost' && (
          <Button wrap variant="ghost" needsInternet onClick={onReopen} ariaLabel={`Reopen ${e.name}`}>
            Reopen
          </Button>
        )}
        {reward.kind === 'ready' && canReward && (
          <Button wrap needsInternet onClick={onReward} ariaLabel={`Give ${reward.by} free days for bringing ${e.name}`}>
            {/* UAT 5 Nov 2026: the name made it 3 lines; "Referred by" above already names them. */}
            Give free days
          </Button>
        )}
      </div>

      {declineFailed && (
        <div role="status" data-testid="enquiry-pay-unread" style={{ marginTop: -space.sm, fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.warning, overflowWrap: 'anywhere' }}>
          {t('Could not check their online payment. Check your internet and try again.')}
        </div>
      )}

      {reward.kind !== 'none' && reward.kind !== 'ready' && (reward.kind === 'given' || canReward) && (
        <div style={{ marginTop: -space.sm, fontFamily: font.body, fontSize: 13, color: color.inkSecondary, overflowWrap: 'anywhere' }}>
          {rewardNote(reward)}
        </div>
      )}

      {/* Launch audit 3 Nov 2026: why they did not join (optional), so the owner sees a pattern. */}
      {/* R-978: a declined request shows the team's reason and note (never shown to the person). */}
      {e.status === 'lost' && declined && (
        <div data-testid="r978-declined-line" style={{ marginTop: -space.sm, fontFamily: font.body, fontSize: 13, color: color.inkSecondary, overflowWrap: 'anywhere' }}>
          <div style={{ fontWeight: 600, color: color.ink }}>
            {declined.reason ? t('Declined: {reason}', { reason: t(declined.reason) }) : t(DECLINE_WORDS.pill)}
          </div>
          {declined.gaveBackP ? (
            <div data-testid="r978-declined-gave-back">{t(DECLINE_WORDS.gaveBack, { amount: formatINR(declined.gaveBackP) })}</div>
          ) : null}
          {declined.note ? <div style={{ whiteSpace: 'pre-line' }}>{declined.note}</div> : null}
        </div>
      )}
      {e.status === 'lost' && !declined && (
        <div style={{ marginTop: -space.md }}>
          <SelectField
            label={`Why did ${e.name} not join? (optional)`}
            value={e.lostReason ?? ''}
            onChange={onLostReason}
            options={[{ value: '', label: lostReasonLabel(e.lostReason) ? 'Clear the reason' : 'Not known' }, ...LOST_REASONS]}
          />
        </div>
      )}
    </div>
  );
}

/** F147: why the thank-you is not offered on a joined friend's row (or that it was given). */
function rewardNote(r: Exclude<FriendReward, { kind: 'none' } | { kind: 'ready' }>): string {
  const vars = { by: r.by, n: r.days };
  const one = r.days === 1;
  switch (r.kind) {
    case 'given':
      return t(one ? '{by} got 1 free day for this friend.' : '{by} got {n} free days for this friend.', vars);
    case 'no_member':
      return t(
        one
          ? '{by} is not on your member list, so the 1 free day cannot be added here.'
          : '{by} is not on your member list, so the {n} free days cannot be added here.',
        vars,
      );
    case 'no_plan':
      return t(
        one
          ? '{by} has no plan running, so there is nothing to add the 1 free day to. Add it by hand when {by} renews.'
          : '{by} has no plan running, so there is nothing to add the {n} free days to. Add them by hand when {by} renews.',
        vars,
      );
  }
}

/** R-1207 (D18): the question about days given by hand. With a date only when the plan says when. */
function byHandQuestion(x: ByHand, by: string, friend: string): string {
  const one = x.days === 1;
  if (x.at === null) {
    return t(
      one
        ? '{by} also got 1 extra day by hand. Was that the thank-you for {friend}?'
        : '{by} also got {n} extra days by hand. Was that the thank-you for {friend}?',
      { by, n: x.days, friend },
    );
  }
  return t(
    one
      ? '{by} got 1 extra day on {date}, after {friend} joined. Was that the thank-you for {friend}?'
      : '{by} got {n} extra days on {date}, after {friend} joined. Was that the thank-you for {friend}?',
    { by, n: x.days, date: formatDay(dateISOFromEpoch(x.at)), friend },
  );
}

function StatusPill({ bucket, declined }: { bucket: ReturnType<typeof enquiryBucket>; declined?: boolean }) {
  switch (bucket) {
    case 'overdue':
      return <Pill tone="critical">Overdue</Pill>;
    case 'today':
      return <Pill tone="warn">Today</Pill>;
    case 'joined':
      return <Pill tone="good">Joined</Pill>;
    case 'lost':
      return <Pill tone="muted">{declined ? t(DECLINE_WORDS.pill) : 'Not interested'}</Pill>;
    default:
      return null;
  }
}

/**
 * Two buttons a row on a 375px phone, more on a wider screen, one a row on a very narrow one;
 * every one at least 44px tall. A label too long for its half wraps onto a second line inside its
 * button instead of spilling out of it.
 */
const actionsGrid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(140px, 100%), 1fr))',
  gap: space.sm,
};

const linkButton: CSSProperties = {
  minHeight: TOUCH,
  padding: '10px 14px',
  borderRadius: radius.pill,
  border: `1px solid ${color.borderStrong}`,
  color: color.accentBright,
  fontFamily: font.body,
  fontWeight: 700,
  fontSize: 14,
  textDecoration: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  textAlign: 'center',
  lineHeight: 1.25,
  minWidth: 0,
  overflowWrap: 'anywhere',
};

// ---------------------------------------------------------------- add

function AddEnquirySheet({ onClose }: { onClose: () => void }) {
  const { snapshot, today, createEnquiry } = useCrm();
  const [form, setForm] = useState<EnquiryFormDraft>(() => emptyEnquiryForm(today));
  const [first] = useState(form);
  const [fieldError, setFieldError] = useState<{ field: EnquiryField; message: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // C7-1: one id for this sheet's save, so a second press after "no internet" saves once.
  const [requestId] = useState(newRequestId);
  // Launch audit 3 Nov 2026: where they heard about the gym (optional).
  const [source, setSource] = useState('');
  // R-1314: a name, a number or a wish that is typed is not lost by one tap on the cross.
  const [mayLand, setMayLand] = useState(false);
  const words = (f: EnquiryFormDraft) => ({ name: f.name, phone: f.phone, interest: f.interest });
  const closeAsk = useCloseAsk({ typed: formTyped(words(first), words(form)), saving, kept: false, mayLand, savedName: null }, onClose);

  const set = (key: EnquiryField) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFieldError(null);
    setFormError(null);
  };
  const errorFor = (field: EnquiryField) => (fieldError?.field === field ? fieldError.message : null);

  // Warn, don't block: the same person can ask twice, or share a family number.
  const typed = normalizePhone(form.dialCode, form.phone);
  const dupe = typed ? findOpenDuplicate(snapshot.enquiries ?? [], typed.e164) : null;
  const member = typed ? findDuplicatePhone(snapshot.members, typed.e164) : null;

  const dialOptions = [...new Set<string>([...DIAL_CODES, form.dialCode])].map((c) => ({ value: c, label: c }));

  const save = async () => {
    const result = validateEnquiry(form, today);
    if (!result.ok) {
      setFieldError({ field: result.field, message: result.message });
      return;
    }
    setSaving(true);
    try {
      await createEnquiry({ ...result.value, requestId, source: asSource(source) });
      onClose();
    } catch (e) {
      if (saveMayLand(e)) setMayLand(true);
      setFormError(e instanceof Error ? e.message : 'Could not save this enquiry.');
    } finally {
      setSaving(false);
    }
  };

  const phoneNote = member
    ? `${member.fullName} is already a member with this number.`
    : dupe
      ? `${dupe.name} already asked from this number${dupe.followUpOn ? ` (call back ${formatDay(dupe.followUpOn)})` : ''}. You can still save.`
      : undefined;

  return (
    <Sheet
      title="Add enquiry"
      onClose={closeAsk.leave}
      ask={closeAsk.ask}
      footer={
        <>
          <Button variant="ghost" onClick={closeAsk.leave}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save enquiry'}
          </Button>
        </>
      }
    >
      {formError && <ErrorBanner>{formError}</ErrorBanner>}

      <TextField
        label="Name"
        value={form.name}
        onChange={set('name')}
        error={errorFor('name')}
        autoFocus
        placeholder="Rohit Meena"
      />

      <Row gap={space.sm} align="flex-start">
        <div style={{ width: 110 }}>
          <SelectField label="Code" value={form.dialCode} onChange={set('dialCode')} options={dialOptions} />
        </div>
        <div style={{ flex: 1, minWidth: 180 }}>
          <TextField
            label="Mobile number"
            value={form.phone}
            onChange={(v) => set('phone')(dialMobileInput(form.dialCode, form.phone, v))}
            error={errorFor('phone')}
            inputMode="tel"
            placeholder="98765 43210"
          />
        </div>
      </Row>
      {phoneNote && !errorFor('phone') && (
        <div role="status" style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: color.warning, marginTop: 5 }}>
          {phoneNote}
        </div>
      )}

      <TextField
        label="Interested in (optional)"
        value={form.interest}
        onChange={set('interest')}
        error={errorFor('interest')}
        placeholder="3 months, evening batch"
      />

      <SelectField
        label="Where did they hear about us? (optional)"
        value={source}
        onChange={setSource}
        options={[{ value: '', label: 'Not asked' }, ...ENQUIRY_SOURCES]}
      />

      <DayField
        label="Follow-up date"
        value={form.followUpOn}
        onChange={set('followUpOn')}
        error={errorFor('followUpOn')}
        hint={form.followUpOn ? `Call back on ${formatDay(form.followUpOn)} (${relativeDay(form.followUpOn, today)})` : 'No date: it goes under Later.'}
      />
      <QuickPicks today={today} value={form.followUpOn} onPick={set('followUpOn')} />
    </Sheet>
  );
}

function QuickPicks({ today, value, onPick }: { today: string; value: string; onPick: (d: string) => void }) {
  return (
    <div style={{ ...actionsGrid, marginTop: space.sm }}>
      {followUpPicks(today).map((p) => (
        <Button key={p.date} variant={value === p.date ? 'primary' : 'ghost'} onClick={() => onPick(p.date)}>
          {p.label}
        </Button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- follow-up date

/** `note`: one more sentence; `onSaved`: the day that was saved (F592, "Call later" on Today). */
export function FollowUpSheet({
  enquiry,
  afterContact = false,
  note,
  onSaved,
  onlyIfOpen = false,
  onClose,
}: {
  enquiry: Enquiry;
  afterContact?: boolean;
  note?: string;
  onSaved?: (date: string) => void;
  /** Refused when another desk answered the request meanwhile. */
  onlyIfOpen?: boolean;
  onClose: () => void;
}) {
  const { today, updateEnquiry } = useCrm();
  // After a call, and for "Call later" on Today, the box starts empty: today's date would change nothing.
  const [custom, setCustom] = useState(
    !afterContact && enquiry.followUpOn && (onSaved ? enquiry.followUpOn > today : enquiry.followUpOn >= today) ? enquiry.followUpOn : '',
  );
  const [error, setError] = useState<string | null>(null);
  const [earlier, setEarlier] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async (date: string) => {
    if (!date) {
      setError('Pick a date.');
      return;
    }
    if (date < today) {
      setError('The follow-up date can’t be in the past.');
      return;
    }
    // F592: "Call later" with today's date would close the box and change nothing.
    if (onSaved && date === today) {
      setError(t('Pick a day after today.'));
      return;
    }
    setSaving(true);
    setError(null);
    setEarlier(false);
    try {
      await updateEnquiry(enquiry.id, { followUpOn: date, ...(onlyIfOpen ? { onlyIfOpen } : {}) });
      onSaved?.(date);
      onClose();
    } catch (e) {
      if (e instanceof Error && e.message === LATE_SAVE_WORDS) setEarlier(true);
      else setError(isAlreadyDone(e) ? t(DECLINE_WORDS.already) : e instanceof Error ? e.message : 'Could not save that.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      title={`Call ${enquiry.name} again`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save(custom)} disabled={saving}>
            Save date
          </Button>
        </>
      }
    >
      <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
        {afterContact
          ? t(
              'When do you want to call {name} again? Tap a day to save it, or pick a date and tap “Save date”. If they want to join or said no, tap “Cancel” and use the buttons under their name.',
              { name: enquiry.name },
            )
          : t('Tap a day to save it, or pick a date and tap “Save date”.')}
        {note ? ` ${note}` : null}
      </p>
      {/* An earlier change went through and this one was stopped: not a fault of the date box. */}
      {earlier && (
        <p role="alert" data-testid="follow-up-earlier" style={{ margin: `${space.md}px 0 0`, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>
          {t('An earlier change was saved just now, because the internet came back. This day is not saved. Tap “Cancel”, look at the call-back day of {name}, and set the day again if it is wrong.', { name: enquiry.name })}
        </p>
      )}
      <div style={{ ...actionsGrid, marginTop: space.md }}>
        {followUpPicks(today).map((p) => (
          <Button key={p.date} variant="ghost" onClick={() => void save(p.date)} disabled={saving}>
            {p.label}
          </Button>
        ))}
      </div>
      <DayField
        label="Or pick a date"
        value={custom}
        onChange={(v) => {
          setCustom(v);
          setError(null);
        }}
        error={error}
        hint={custom ? relativeDay(custom, today) : undefined}
      />
    </Sheet>
  );
}

// ---------------------------------------------------------------- make them a member

/**
 * "Add as member" (and Today's "Make member"). R-978 (admin onboarding v2): the ONE member form, with the person,
 * the plan and the payment on one sheet (no Sell membership step after it). A "Become a member" request opens it as a
 * request (with Decline); a desk-typed enquiry opens it as Add member. When the member is saved, the enquiry closes as
 * joined (linked to them). The number already on the list under the SAME name, on a desk-typed enquiry: the short
 * "Already a member" sheet links them (another name: the one form asks "Is this the same person?").
 */
const noInternet = (e: unknown): boolean => e instanceof Error && e.message === OFFLINE_SAVE_WORDS;

function ConvertFlow({
  enquiry,
  members,
  money,
  beforeDecline,
  unchecked,
  onClose,
  onError,
  onJoined,
}: {
  enquiry: Enquiry;
  members: readonly Member[];
  /** R-978: money already paid for this request, which Decline does not give back. */
  money?: { amountP: number } | null;
  /** R-978: closes the join page's open payment before Decline (Today's card). */
  beforeDecline?: () => Promise<void>;
  /** R-1360: they may have paid online (pay/useJoinMoneyCheck.tsx). */
  unchecked?: () => void;
  onClose: () => void;
  onError: (message: string) => void;
  /** Opens the member's page, or first the F147 thank-you for a friend a member invited. */
  onJoined: (member: Member) => void;
}) {
  const { updateEnquiry, setMemberArchived } = useCrm();
  const request = selfJoinOf(enquiry) !== null;
  // Frozen when the flow opens: bringing an archived member back must not swap this sheet half-way through.
  const [existing] = useState(() => {
    if (request) return null;
    const hit = numberOnList(members, enquiry.phone, enquiry.name);
    return hit.kind === 'same' ? hit.member : null;
  });
  const [busy, setBusy] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const added = useRef(false);

  const link = async (member: Member): Promise<void> => {
    try {
      // A desk request is joined only while still open (review fix: two desks); others as before.
      await markEnquiryJoined({ updateEnquiry }, enquiry, member.id);
      onJoined(member);
    } catch (e) {
      if (noInternet(e)) {
        onError(t(ONE_FORM_WORDS.requestWaits, { name: member.fullName }));
        void markJoinedLater(() => markEnquiryJoined({ updateEnquiry }, enquiry, member.id), noInternet);
      } else onError(e instanceof Error ? e.message : 'The member was saved, but the enquiry was not closed.');
    }
    onClose();
  };

  if (existing?.archived) {
    // The number belongs to someone who was archived: the owner cannot see them in the roster. Bring them back and
    // link the enquiry in one tap.
    return (
      <Sheet
        title="Already a member (archived)"
        onClose={onClose}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              wrap
              data-testid="enquiry-bring-back"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setRestoreError(null);
                try {
                  await setMemberArchived(existing.id, false);
                } catch (e) {
                  setRestoreError(e instanceof Error ? e.message : 'Could not restore that member.');
                  setBusy(false);
                  return;
                }
                await link({ ...existing, archived: false });
                setBusy(false);
              }}
            >
              Bring back and mark joined
            </Button>
          </>
        }
      >
        {restoreError && <ErrorBanner>{restoreError}</ErrorBanner>}
        <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 14, color: color.ink, overflowWrap: 'anywhere' }}>
          {`${existing.fullName} already has ${formatPhone(enquiry.phone)}, but they were archived, so they are not in the list.`}
        </p>
      </Sheet>
    );
  }

  if (existing) {
    return (
      <Sheet
        title="Already a member"
        onClose={onClose}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              data-testid="enquiry-mark-joined"
              onClick={async () => {
                setBusy(true);
                await link(existing);
                setBusy(false);
              }}
            >
              Mark joined and open
            </Button>
          </>
        }
      >
        <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 14, color: color.ink }}>
          {`${existing.fullName} is already a member with ${formatPhone(enquiry.phone)}.`}
        </p>
      </Sheet>
    );
  }

  const closeUnlessSaved = () => {
    // Saved: link() closes the flow once the enquiry is marked joined.
    if (!added.current) onClose();
  };
  const saved = (member: Member) => {
    added.current = true;
    void link(member);
  };

  if (request) {
    return <RequestSheet enquiry={enquiry} money={money ?? null} beforeDecline={beforeDecline} unchecked={unchecked} onClose={closeUnlessSaved} onSaved={saved} />;
  }
  // R-1082: a request from the app ("Ask the desk to add me") carries a number the member verified with WhatsApp.
  // Two desks on one request (review fix): refused before anything is saved when another desk already handled it, as
  // the "Joined online" form does (MemberSheet.tsx); the form shows its "already handled" line.
  // R-1189: the form says who asked (its title is only "Add member"); an enquiry the desk typed has no such line.
  const deskAskIntro =
    deskAskOf(enquiry) === null
      ? undefined
      : hasRealName(enquiry.name) ? t(ONE_FORM_WORDS.deskAsk, { name: firstName(enquiry.name) }) : t(ONE_FORM_WORDS.deskAskNoName);
  return (
    <MemberFormSheet
      initial={memberPrefill(enquiry)}
      oneForm={{ mode: 'enquiry', intro: deskAskIntro, phoneChecked: deskAskOf(enquiry) !== null, beforeSave: deskAskBeforeSave({ updateEnquiry }, enquiry) }}
      onClose={closeUnlessSaved}
      onSaved={saved}
    />
  );
}

// ---------------------------------------------------------------- F147: thank the member who brought them

/**
 * One tap by the owner: add the gym's free days to the plan of the member who invited this friend.
 * Opens right after "Add as member" for a referred friend, or from the joined row's button. Never
 * automatic; "Not now" leaves the button on the row for later. R-1207 (D18): when the member got days by hand
 * after the friend joined, it first asks whether those were the thank-you. A question, never a block.
 */
function ThankSheet({
  reward: live,
  friendName,
  afterJoin,
  onGive,
  onClose,
}: {
  reward: FriendReward;
  friendName: string;
  /** Opened straight after "Add as member": closing opens the new member's page. */
  afterJoin: boolean;
  onGive: (byHand: ByHand | null) => Promise<ThankResult>;
  onClose: () => void;
}) {
  // Read once, so the words do not change while a save runs.
  const [first, setFirst] = useState<FriendReward | null>(live.kind === 'ready' ? live : null);
  if (!first && live.kind === 'ready') setFirst(live);
  const byHand = first?.kind === 'ready' ? first.byHand : null;
  const by = first?.kind === 'ready' ? first.by : '';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ThankResult | null>(null);
  const reward = busy && first ? first : live;
  const p = { margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 14, color: color.ink, overflowWrap: 'anywhere' } as const;
  const closeWords = afterJoin ? t('Open {friend}', { friend: friendName }) : t('Close');

  if (done) {
    return (
      <Sheet
        title={done.kind === 'added' ? t('Free days added') : t('Marked as given')}
        onClose={onClose}
        footer={<Button onClick={onClose} data-testid="thank-done-close">{closeWords}</Button>}
      >
        <p style={p}>
          {done.kind === 'already'
            ? t('{by} already got the days for {friend}. No more days were added.', { by, friend: friendName })
            : t(
                done.days === 1
                  ? '{by} got 1 free day. Their plan now ends on {day}.'
                  : '{by} got {n} free days. Their plan now ends on {day}.',
                { by, n: done.days, day: formatDay(done.to) },
              )}
        </p>
      </Sheet>
    );
  }
  if (reward.kind !== 'ready') {
    return (
      <Sheet title={t('Free days')} onClose={onClose} footer={<Button onClick={onClose} data-testid="thank-none-close">{closeWords}</Button>}>
        <p style={p}>{reward.kind === 'none' ? t('There are no free days to give for this friend.') : rewardNote(reward)}</p>
      </Sheet>
    );
  }
  const one = reward.days === 1;
  const give = async (answer: ByHand | null) => {
    setBusy(true);
    setError(null);
    try {
      setDone(await onGive(answer));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not add the free days. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={t('Thank {by}', { by: reward.by })}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t('Not now')}
          </Button>
          {byHand && (
            <Button wrap needsInternet disabled={busy} onClick={() => void give(byHand)} data-testid="thank-by-hand">
              {t('Yes, it is done')}
            </Button>
          )}
          <Button wrap variant={byHand ? 'ghost' : 'primary'} needsInternet disabled={busy} onClick={() => void give(null)} data-testid="thank-give">
            {byHand
              ? t(one ? 'No, give 1 free day' : 'No, give {n} free days', { n: reward.days })
              : t(one ? 'Give 1 free day' : 'Give {n} free days', { n: reward.days })}
          </Button>
        </>
      }
    >
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {byHand && (
        <p data-testid="friend-by-hand" style={{ ...p, fontWeight: 700 }}>
          {byHandQuestion(byHand, reward.by, friendName)}
        </p>
      )}
      <p style={p}>{t('{friend} joined. {by} invited them from the MettleUp app.', { friend: friendName, by: reward.by })}</p>
      <p style={p}>
        {t(
          one
            ? '{by}’s plan ends on {end}. With 1 free day it ends on {newEnd}.'
            : '{by}’s plan ends on {end}. With {n} free days it ends on {newEnd}.',
          { by: reward.by, n: reward.days, end: formatDay(reward.membership.endsOn), newEnd: formatDay(reward.newEnd) },
        )}
      </p>
      <p style={{ ...p, fontSize: 13, color: color.inkSecondary }}>
        {t('You set these free days in Settings → Member app. If you tap Not now, you can still give them later from this enquiry.')}
      </p>
    </Sheet>
  );
}
