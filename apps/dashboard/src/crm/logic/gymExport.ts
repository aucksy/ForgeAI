/**
 * Settings → Your data → "Download main records" (launch plan D8, 21 Oct 2026). Section 8 of the
 * data agreement names these sheets (R-1252); the rest comes on request. One Excel file, one sheet
 * per kind of record, with plain column names, money in rupees and every member's name next to their
 * rows, so it opens in Excel or Google Sheets and moves to any other software. Plus the same records as
 * JSON (exactly what MettleUp holds) for a move that wants every field. PURE except `downloadGymData`.
 */
import type { CrmSnapshot } from '../data/adapter';
import { IST_OFFSET_MS, dateISOFromEpoch, formatDay } from './dates';
import { loadPart } from './panelUpdate';
import { withoutFriendMark } from './referrals';

/**
 * Launch audit 3 Nov 2026: "Last downloaded on 3 Nov 2026 from this browser." under the download
 * button, or the nudge to make a first copy. PURE.
 */
export function lastDownloadWords(at: number | null): string {
  return at
    ? `Last downloaded on ${formatDay(dateISOFromEpoch(at))} from this browser.`
    : 'Not downloaded from this browser yet.';
}

export type Cell = string | number | boolean | null;
export interface ExportSheet {
  name: string;
  rows: Cell[][];
}

const rupees = (paise: number) => Math.round(paise) / 100;
/** India time (R-1202; it was UTC, 5 and a half hours behind). */
const when = (ms: number | null | undefined) => (ms ? new Date(ms + IST_OFFSET_MS).toISOString().replace('T', ' ').slice(0, 16) : null);

/** The gym's records as sheets. Header row first. Voided and cancelled rows are kept, and say so. */
export function gymExportSheets(s: CrmSnapshot, now: Date = new Date()): ExportSheet[] {
  const memberName = new Map(s.members.map((m) => [m.id, m.fullName]));
  const name = (id: string | null | undefined) => (id ? (memberName.get(id) ?? '(removed member)') : null);
  const extraLabels = [...new Set(s.members.flatMap((m) => Object.keys(m.extra ?? {})))];
  return [
    {
      name: 'About',
      rows: [
        ['Gym', s.gym.name],
        ['Gym code', s.gym.joinCode],
        ['Phone', s.gym.phone],
        ['Address', s.gym.address],
        ['GSTIN', s.gym.gstin],
        ['Set up on', when(s.gym.createdAt)],
        ['Downloaded on', when(now.getTime())],
        ['Members', s.members.length],
        ['Memberships', s.memberships.length],
        ['Payments', s.payments.length],
        ['Check-ins', s.visits.length],
        ['Money', 'In rupees. Dates are year-month-day. Times are India time.'],
      ],
    },
    {
      name: 'Members',
      rows: [
        // #47: the gym's own extra details (from an import) follow, one column each, when there are any.
        ['Member id', 'Name', 'Mobile', 'Email', 'Gender', 'Date of birth', 'Address', 'Emergency contact', 'Emergency mobile', 'Joined on', 'Batch', 'Notes', 'Archived', 'Uses the app', 'Guardian who agreed', 'Guardian agreed on', ...extraLabels],
        ...s.members.map((m) => [
          m.id, m.fullName, m.phone, m.email, m.gender, m.dateOfBirth, m.address, m.emergencyName, m.emergencyPhone,
          m.joinedOn, m.batch ?? null, m.notes, m.archived, Boolean(m.appUserId),
          // R-1244: the parent or guardian who agreed, for a member under 18.
          m.guardian?.name ?? null, m.guardian?.on ?? null,
          ...extraLabels.map((k) => m.extra?.[k] ?? null),
        ]),
      ],
    },
    {
      name: 'Plans',
      rows: [
        ['Plan id', 'Name', 'Length', 'Unit', 'Price (Rs)', 'Joining fee (Rs)', 'PT sessions', 'Trainer', 'Description', 'In use'],
        ...s.plans.map((p) => [p.id, p.name, p.durationCount, p.durationUnit, rupees(p.priceP), rupees(p.joiningFeeP), p.ptSessions ?? null, p.trainer ?? null, p.description, p.active]),
      ],
    },
    {
      name: 'Memberships',
      rows: [
        ['Membership id', 'Member', 'Member id', 'Plan', 'Starts', 'Ends', 'Price (Rs)', 'List price (Rs)', 'Joining fee (Rs)', 'Cancelled', 'Sold by', 'Notes', 'Discount reason', 'Pay the rest by'],
        ...s.memberships.map((m) => [
          m.id, name(m.memberId), m.memberId, m.planName, m.startsOn, m.endsOn, rupees(m.priceP), rupees(m.listPriceP), rupees(m.joiningFeeP), m.cancelled, m.soldBy, m.notes ? withoutFriendMark(m.notes) : m.notes,
          // R-893: why the price was lowered, and the pay-by day (blank when none).
          m.discountReason ?? '', m.dueOn ?? '',
        ]),
      ],
    },
    {
      name: 'Payments',
      rows: [
        ['Receipt no', 'Member', 'Member id', 'Paid on', 'Amount (Rs)', 'Method', 'Reference', 'Note', 'Membership id', 'Collected by', 'Voided', 'Why voided', 'Imported'],
        ...s.payments.map((p) => [
          p.receiptNo, name(p.memberId), p.memberId, p.paidOn, rupees(p.amountP), p.method, p.reference, p.note, p.membershipId, p.collectedBy, p.voided, p.voidReason, Boolean(p.importId),
        ]),
      ],
    },
    {
      name: 'Check-ins',
      rows: [['Member', 'Member id', 'Date', 'Time', 'How'], ...s.visits.map((v) => [name(v.memberId), v.memberId, v.visitedOn, when(v.checkedInAt), v.how === 'near' ? 'location' : v.source])],
    },
    {
      name: 'Enquiries',
      rows: [
        ['Name', 'Mobile', 'Interested in', 'Follow up on', 'Status', 'Became member', 'Added'],
        ...(s.enquiries ?? []).map((e) => [e.name, e.phone, e.interest, e.followUpOn, e.status, name(e.memberId), when(e.createdAt)]),
      ],
    },
    {
      name: 'Expenses',
      rows: [['Date', 'Amount (Rs)', 'Category', 'Note'], ...(s.expenses ?? []).map((e) => [e.spentOn, rupees(e.amountP), e.category, e.note])],
    },
  ];
}

/** "Shakti Gym data 2026-10-21" — a file name any phone or computer accepts. PURE. */
export function exportFileBase(gymName: string, now: Date = new Date()): string {
  const safe = gymName.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'Gym';
  return `${safe} data ${dateISOFromEpoch(now.getTime())}`;
}

/** Saves the Excel file and the JSON file. */
export async function downloadGymData(s: CrmSnapshot, saveText: (name: string, text: string, mime: string) => void): Promise<void> {
  const XLSX = await loadPart(() => import('xlsx'));
  const book = XLSX.utils.book_new();
  for (const sheet of gymExportSheets(s)) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(sheet.rows), sheet.name);
  const base = exportFileBase(s.gym.name);
  XLSX.writeFile(book, `${base}.xlsx`, { compression: true });
  saveText(`${base} (for other software).json`, JSON.stringify(s, null, 1), 'application/json');
}
