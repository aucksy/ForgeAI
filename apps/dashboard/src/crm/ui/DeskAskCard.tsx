/**
 * "Members not on your list" on Today (R-1082, change 1b desk-adds-missing-member, design E14): members whose verified
 * number is not on the gym's list and who tapped "Ask the desk to add me" in the app. One row per request, newest
 * first: the name, number and "Says they are a member", when they asked, and what the desk can do:
 *  - "Add as member": the usual Add member form, filled in, the number marked verified, then the plan;
 *  - their number is on an old record: that line and "Open record" (no "Add as member", review A4);
 *  - a list member with the same name and another number: "You already have …"; the OWNER gets "Update number on this
 *    record" (claim rule, not used in the app on another phone) or "Open record";
 *  - "Close as not a member": asks first, then the usual decline, and the member is told in the app.
 * Owner and staff see it, the same as "Add member" (build answer A1). Hidden when nobody is waiting. Rules and the
 * row's view-model: logic/deskAsk.ts. The rows come from the store, which the panel refreshes on focus and on alerts.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useAuth, useRole } from '../auth/AuthProvider';
import { takerOf } from '../auth/permissions';
import { t } from '../lang/lang';
import { dateISOFromEpoch, formatDay, relativeDay } from '../logic/dates';
import { firstName, isAlreadyDone } from '../logic/decline';
import {
  askResult,
  changeNumberOnRecord,
  closeAsNotMember,
  deskAskRow,
  numberChangeNote,
  waitingDeskAsks,
  type DeskAskRowView,
  type DeskAskWaiting,
  type PlanLine,
} from '../logic/deskAsk';
import { formatPhone } from '../logic/members';
import { deskOpenStep } from '../logic/openRequest';
import { useAppMembers } from '../shop/AppMembers';
import { useCrm } from '../store';
import type { Enquiry, Member } from '../types';
import { Button, Card, ErrorBanner, Row, SectionTitle, Sheet, color, font, space } from './kit';
import { useNeedsYou } from './NeedsYou';
import { useOffline } from './offlineContext';
import { formIsOpen, type JoinToOpen } from './openRequest';
import { navigate } from './router';
import { MakeMemberFlow } from './screens/Enquiries';

/** The plan part of a row's line ("Monthly until 17 Nov 2026"). */
function planWords(p: PlanLine | null): string {
  if (!p || p.kind === 'none') return t('No plan bought');
  if (p.kind === 'on') return t('{plan} until {date}', { plan: p.planName, date: formatDay(p.endsOn) });
  return t('{plan} ended {date}', { plan: p.planName, date: formatDay(p.endsOn) });
}

/** `open`: the request that a tap on its alert or on its "Needs you" line opened (RequestLander.tsx). */
export function DeskAskCard({ open = null }: { open?: JoinToOpen | null } = {}) {
  const { snapshot } = useCrm();
  const rows = useMemo(() => waitingDeskAsks(snapshot.enquiries), [snapshot.enquiries]);
  // Kept while the flow runs: the row itself goes away as soon as the member is saved.
  const [making, setMaking] = useState<Enquiry | null>(null);
  const [error, setError] = useState<string | null>(null);
  // "Someone else already handled this request.": the row has left; the line stays until the next tap.
  const [notice, setNotice] = useState<string | null>(null);
  // R-1189 (D7): what the desk's own answer did. It stays, with the title, also when no row is left, until the next tap in
  // the card; leaving Today ends it (the card is gone then).
  const [result, setResult] = useState<ReturnType<typeof askResult> | null>(null);
  // Review fix: once the last row has gone the card hides; a stale line must not come back with the next request.
  const noRows = rows.length === 0;
  // The `open` already used: the rows can be drawn anew (the last one left, a new one came), and must not open it again.
  const used = useRef<JoinToOpen | null>(null);
  useEffect(() => {
    if (noRows) {
      setError(null);
      setNotice(null);
    }
  }, [noRows]);

  if (noRows && !making && !result) return null;

  return (
    <>
      {!noRows || result ? (
        <div data-testid="desk-ask-card" onClickCapture={() => setResult(null)}>
          <Card pad={space.lg} style={{ marginBottom: space.md }}>
            <SectionTitle>{t('Members not on your list')}</SectionTitle>
            {error ? <ErrorBanner>{error}</ErrorBanner> : null}
            {notice ? (
              <p role="status" style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.warning, overflowWrap: 'anywhere' }}>
                {notice}
              </p>
            ) : null}
            {result ? (
              <p role="status" data-testid="desk-ask-result" style={{ margin: noRows ? 0 : `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.goodText, overflowWrap: 'anywhere' }}>
                {t(result.words, result.values)}
              </p>
            ) : null}
            {rows.length > 0 ? (
              <DeskAskRows
                rows={rows}
                open={open}
                used={used}
                onAdd={(enquiry) => {
                  setError(null);
                  setNotice(null);
                  setMaking(enquiry);
                }}
                onError={(m) => {
                  setNotice(null);
                  setError(m);
                }}
                onSaved={(said) => {
                  setError(null);
                  setNotice(null);
                  setResult(said);
                }}
                onHandledElsewhere={() => {
                  setError(null);
                  setNotice(t('Someone else already handled this request.'));
                }}
                onTap={() => {
                  setError(null);
                  setNotice(null);
                }}
              />
            ) : null}
          </Card>
        </div>
      ) : null}
      {making ? (
        <MakeMemberFlow
          enquiry={making}
          onClose={() => setMaking(null)}
          onError={(m) => {
            setError(m);
            setMaking(null);
          }}
        />
      ) : null}
    </>
  );
}

type Confirm = { kind: 'change'; row: DeskAskRowView; record: Member } | { kind: 'close'; row: DeskAskRowView };

/**
 * The rows, drawn only while someone is waiting: the app members list (read once a minute while in view) and the
 * poster numbers decide "This record is used in the app on another phone."
 */
function DeskAskRows({
  rows,
  open,
  used,
  onAdd,
  onError,
  onSaved,
  onHandledElsewhere,
  onTap,
}: {
  rows: DeskAskWaiting[];
  open: JoinToOpen | null;
  used: { current: JoinToOpen | null };
  onAdd: (enquiry: Enquiry) => void;
  onError: (message: string) => void;
  onSaved: (said: ReturnType<typeof askResult>) => void;
  onHandledElsewhere: () => void;
  onTap: () => void;
}) {
  const { snapshot, today, updateEnquiry, updateMember } = useCrm();
  const session = useAuth().session;
  const role = useRole();
  const offline = useOffline().offline;
  const appMembers = useAppMembers().members;
  const linkRows = useNeedsYou().linkRows;
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);

  const nowMs = Date.now();
  const views = rows.map((row) =>
    deskAskRow({ row, members: snapshot.members, memberships: snapshot.memberships, today, nowMs, role, offline, appMembers, linkRows }),
  );

  // F478: the request a tap on its alert or its "Needs you" line opened: a clean one opens the Add member form, as the
  // desk's own tap on "Add as member" does. Opening saves nothing. Any other row only shows, with its ring.
  useEffect(() => {
    if (!open || used.current === open) return;
    used.current = open;
    const v = views.find((x) => x.enquiry.id === open.id);
    if (!v || formIsOpen()) return;
    if (deskOpenStep({ showAdd: v.showAdd, sameName: v.sameName.length > 0, offline }) === 'add') onAdd(v.enquiry);
    // Only a new `open` opens a form: never a redraw of the rows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const run = async (save: () => Promise<void>, said: ReturnType<typeof askResult>) => {
    setBusy(true);
    try {
      await save();
      setConfirm(null);
      onSaved(said);
    } catch (e) {
      setConfirm(null);
      if (isAlreadyDone(e)) onHandledElsewhere();
      else {
        console.warn('[desk-ask] save failed', e instanceof Error ? e.message : e);
        onError(t('We could not save your change. Please try again.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const lineStyle = { fontFamily: font.body, fontSize: 13, color: color.ink, overflowWrap: 'anywhere' } as const;

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: space.lg }}>
        {views.map((v) => {
          const { enquiry, ask } = v;
          const off = v.buttonsOff || busy;
          // R-1103 (board 3yDjr1m4UaSSwgJ8FFYYqE): when "Update number on this record" shows, it is the main button and
          // "Add as member" steps back to a plain one; every other row keeps "Add as member" as the main button.
          const updateFirst = v.sameName.some((s) => s.action === 'update');
          return (
            <div key={enquiry.id} data-testid="desk-ask-row" data-request-row={enquiry.id} tabIndex={-1} style={{ display: 'flex', flexDirection: 'column', gap: space.sm, minWidth: 0 }}>
              <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink, overflowWrap: 'anywhere' }}>
                {`${enquiry.name} · ${formatPhone(enquiry.phone)} · ${t('Says they are a member')}`}
              </div>
              <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
                {t('Asked {time}', { time: relativeDay(dateISOFromEpoch(ask.at), today) })}
              </div>
              {v.oldRecord ? (
                <div style={lineStyle}>
                  {t('Their number is on an old record: {name} · {plan}. Sell a plan to let them in.', { name: v.oldRecord.fullName, plan: planWords(v.oldRecordPlan) })}
                </div>
              ) : null}
              {v.sameName.map((s) => (
                <div key={s.member.id} data-testid="desk-ask-same-name" style={{ display: 'flex', flexDirection: 'column', gap: space.xs, minWidth: 0 }}>
                  <div style={lineStyle}>
                    {t('You already have {name} with number {number} ({plan}, member since {date}).', {
                      name: s.member.fullName,
                      number: formatPhone(s.member.phone),
                      plan: planWords(s.plan),
                      date: formatDay(s.member.joinedOn),
                    })}
                  </div>
                  {s.inUse ? <div style={{ ...lineStyle, color: color.warning, fontWeight: 600 }}>{t('This record is used in the app on another phone.')}</div> : null}
                  {s.action === 'update' ? (
                    <Row gap={space.sm}>
                      <Button
                        wrap
                        variant="primary"
                        needsInternet
                        disabled={off}
                        data-testid="desk-ask-update-number"
                        ariaLabel={`${t('Update number on this record')}: ${s.member.fullName}`}
                        onClick={() => {
                          onTap();
                          setConfirm({ kind: 'change', row: v, record: s.member });
                        }}
                      >
                        {t('Update number on this record')}
                      </Button>
                    </Row>
                  ) : s.action === 'open' ? (
                    <Row gap={space.sm}>
                      <Button
                        wrap
                        variant="ghost"
                        data-testid="desk-ask-same-open"
                        ariaLabel={`${t('Open record')}: ${s.member.fullName}`}
                        onClick={() => navigate(`/members/${s.member.id}`)}
                      >
                        {t('Open record')}
                      </Button>
                    </Row>
                  ) : null}
                </div>
              ))}
              <Row gap={space.sm}>
                {v.showAdd ? (
                  <Button
                    wrap
                    variant={updateFirst ? 'ghost' : 'primary'}
                    needsInternet
                    disabled={off}
                    data-testid="desk-ask-add"
                    ariaLabel={`${t('Add as member')}: ${enquiry.name}`}
                    onClick={() => onAdd(enquiry)}
                  >
                    {t('Add as member')}
                  </Button>
                ) : v.oldRecord ? (
                  <Button
                    wrap
                    data-testid="desk-ask-open-record"
                    ariaLabel={`${t('Open record')}: ${v.oldRecord.fullName}`}
                    onClick={() => navigate(`/members/${v.oldRecord!.id}`)}
                  >
                    {t('Open record')}
                  </Button>
                ) : null}
                <Button
                  wrap
                  variant="ghost"
                  needsInternet
                  disabled={off}
                  data-testid="desk-ask-close"
                  ariaLabel={`${t('Close as not a member')}: ${enquiry.name}`}
                  onClick={() => {
                    onTap();
                    setConfirm({ kind: 'close', row: v });
                  }}
                >
                  {t('Close as not a member')}
                </Button>
              </Row>
              {v.buttonsOff ? (
                <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, overflowWrap: 'anywhere' }}>
                  {t('You are offline. These buttons work when you are back online.')}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {confirm?.kind === 'change' ? (
        <Sheet
          title={t('Update number on this record')}
          onClose={() => (busy ? undefined : setConfirm(null))}
          footer={
            <>
              <Button variant="ghost" disabled={busy} data-testid="desk-ask-change-keep" onClick={() => setConfirm(null)}>
                {t('Keep old number')}
              </Button>
              <Button
                needsInternet
                disabled={busy}
                data-testid="desk-ask-change-confirm"
                onClick={() => {
                  const { row, record } = confirm;
                  void run(
                    () =>
                      changeNumberOnRecord(
                        { updateEnquiry, updateMember },
                        {
                          enquiry: row.enquiry,
                          record,
                          noteLine: numberChangeNote(formatPhone(record.phone), formatDay(today)),
                        },
                      ),
                    askResult('changed', row.enquiry.name),
                  );
                }}
              >
                {busy ? t('Saving…') : t('Change number')}
              </Button>
            </>
          }
        >
          <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 14, color: color.ink, overflowWrap: 'anywhere' }}>
            {t("Change {name}'s number from {old} to {new}? They can then use the app as your member. We keep {old} in their notes.", {
              name: confirm.record.fullName,
              old: formatPhone(confirm.record.phone),
              new: formatPhone(confirm.row.enquiry.phone),
            })}
          </p>
        </Sheet>
      ) : null}
      {confirm?.kind === 'close' ? (
        <Sheet
          title={t('Close as not a member')}
          onClose={() => (busy ? undefined : setConfirm(null))}
          footer={
            <>
              <Button variant="ghost" disabled={busy} data-testid="desk-ask-close-keep" onClick={() => setConfirm(null)}>
                {t('Keep request')}
              </Button>
              <Button
                needsInternet
                tone="danger"
                disabled={busy}
                data-testid="desk-ask-close-confirm"
                onClick={() => {
                  const { row } = confirm;
                  void run(
                    () => closeAsNotMember({ updateEnquiry }, { enquiry: row.enquiry, nowMs: Date.now(), byName: takerOf(session).name }),
                    askResult('closed', row.enquiry.name),
                  );
                }}
              >
                {busy ? t('Saving…') : t('Close request')}
              </Button>
            </>
          }
        >
          <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 14, color: color.ink, overflowWrap: 'anywhere' }}>
            {t('Close this request? We will tell {first} that you could not find their membership.', { first: firstName(confirm.row.enquiry.name) })}
          </p>
        </Sheet>
      ) : null}
    </>
  );
}
