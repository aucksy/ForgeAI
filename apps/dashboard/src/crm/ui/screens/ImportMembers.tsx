/**
 * Import members from Excel or CSV (15 Oct 2026) — `/members/import`.
 *
 * Research (Audit/crm-research/RESEARCH.md §9 rec 9): an owner moving off his register or sheet
 * on day one. One screen: pick a file -> check which column is which -> see every row's fate ->
 * add them in batches of 500 (one save each — one push online) with progress -> a summary and the
 * skipped rows as a file to fix.
 *
 * The spreadsheet reader (read-excel-file, MIT) is loaded only when a file is picked, so the
 * panel's first load does not grow. Every decision is in `logic/importMembers.ts` and tested.
 * Owner and Staff may both import: adding members is front-desk work (auth/permissions.ts).
 */

import { countOf, oneOrMany } from '../../logic/plural';
import { t } from '../../lang/lang';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { csvFilename } from '../../logic/csv';
import {
  applyCellEdits,
  cellText,
  columnLetter,
  defaultPriceOnlyAnswer,
  emptyColumnMap,
  extrasOverCap,
  fieldLabel,
  findHeaderRow,
  importAction,
  IMPORT_FIELDS,
  MAX_IMPORT_ROWS,
  planImport,
  rowVerdict,
  skippedRowsCsv,
  SKIP_BRANCH,
  templateCsv,
  termsPreview,
  under18InFile,
  MAX_EXTRAS,
  usableExtras,
  type BranchRouting,
  type Cell,
  type CellEdits,
  type ColumnMap,
  type ExtraColumn,
  type ImportField,
  type ImportPlan,
  type ImportRow,
  type NotMemberRow,
  type RowStatus,
} from '../../logic/importMembers';
import {
  AI_WORDS,
  aiColumnsPayload,
  applyAiPicks,
  askAiForColumns,
  columnName,
  columnSamples,
  findIdColumns,
  idNamedColumns,
  freeColumns,
  sheetStats,
} from '../../logic/aiImport';
import { branchesToOpen, branchNamesInFile, rowsPerBranch, type BranchNameInFile } from '../../logic/importBranches';
import { guessMapAt, sheetExtras, sheetWidth, type ExtraChoice } from '../../logic/importGuess';
import { mergeSaveResults, rowsToRetry, saveImport, type ImportSaver, type ImportSaveResult, type NamedMember, type SkippedRow } from '../../logic/importSave';
import { IMPORTED_PLAN_NAME } from '../../logic/importTerms';
import { formatPhone } from '../../logic/members';
import { durationLabel } from '../../logic/planLength';
import { useCrm } from '../../store';
import { useAuth, useRole } from '../../auth/AuthProvider';
import { matchBranchName, useBranches } from '../../branches/context';
import type { CrmData, CrmSnapshot, UndoImportResult } from '../../data/adapter';
import type { DurationUnit, Member } from '../../types';
import { otherBalanceMembers, previewImportMoney, type ImportMoneyPreview, type ImportOtherBalance, type ImportOwing } from '../../data/importPreview';
import { settlePriceOnly } from '../../data/local';
import { OWED_AFTER_END_DAYS, type PriceOnlyAnswer } from '../../logic/importTerms';
import { pastImports, planUndo, pricesThatGoBack, undoCount } from '../../logic/undoImport';
import { peopleInUse } from '../../shop/api';
import { bestSheet, offerNext, readSheets, sheetKind, usableSheets, type SheetRows } from '../../logic/sheets';
import { formatINR } from '../../logic/money';
import { PartNotLoadedError, UPDATE_WORDS, checkForUpdate } from '../../logic/panelUpdate';
import { saysGymFull } from '../../shop/gymFull';
import { downloadCsv } from '../download';
import { Button, Card, ChipToggle, ErrorBanner, Grid, PageHeader, Pill, Row, SectionTitle, SelectField, TextField, TOUCH, color, font, radius, space } from '../kit';
import { ChoiceTiles } from '../forms/MemberSteps';
import { navigate } from '../router';
import { ReloadButton } from '../UpdateLine';
import { useUnsavedWork } from '../unsavedWork';

/** Bigger than any gym's member list; stops a wrong file (a video) from freezing the tab. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** Rows drawn at once; the counts above always cover the whole file. */
const SHOW_ROWS = 200;
/** R-1065: names in "See who" before "Show all". */
const SHOW_OWING = 20;

/** New plans listed in the preview; the rest is "and {n} more". */
const SHOW_PLANS = 8;

/** desk-day-fixes: a plan this file will make. `gymId` only when the file goes to several branches. */
export interface PreviewPlan {
  gymId: string | null;
  name: string;
  unit: DurationUnit;
  count: number;
}

type Stage = 'pick' | 'reading' | 'review' | 'running' | 'done';
type Filter = 'all' | RowStatus;

interface Loaded {
  name: string;
  rows: Cell[][];
  /** 16 Oct 2026: every usable sheet in the file, and the one shown. */
  sheets: SheetRows[];
  sheet: number;
  /** The sheet was picked by the app (not by the owner). */
  auto: boolean;
}

/**
 * #36 / #41: what the import did, branch by branch (`logic/importSave.ts`), plus the import id so
 * "Try again" files the waiting rows under the same import (one "Undo this import" per branch).
 */
interface Result extends ImportSaveResult {
  importId: string;
  /** R-1065: the answer this import was saved with; "Try again" uses the same one. */
  priceOnlyAnswer: PriceOnlyAnswer;
  /** Members whose balance in the file is not the one MettleUp keeps, as said before Add. Null: it could not be worked out. */
  otherBalance?: { undo: number; hand: number } | null;
}

/** The lines about those members, on the review page and on "Import finished". Words: member-words. PURE. */
function otherBalanceLines(c: { undo: number; hand: number }): { id: string; text: string; n: number }[] {
  return [
    {
      id: 'other-balance-undo',
      n: c.undo,
      text:
        c.undo === 1
          ? '1 member has a different balance in this file. MettleUp keeps the balance it has now. To use the balance from this file, first undo the earlier import.'
          : '{n} members have a different balance in this file. MettleUp keeps the balance it has now. To use the balances from this file, first undo the earlier import.',
    },
    {
      id: 'other-balance-hand',
      n: c.hand,
      text:
        c.hand === 1
          ? '1 member has a different balance in this file. MettleUp keeps the balance it has now. If the file is right, change this by hand on the member’s page.'
          : '{n} members have a different balance in this file. MettleUp keeps the balance it has now. If the file is right, change these by hand on the member’s page.',
    },
  ].filter((l) => l.n > 0);
}

/** R-1065: the money of one import, for the plan and the answer it was worked out with. */
interface MoneyShown {
  plan: ImportPlan;
  answer: PriceOnlyAnswer;
  /** Null: it could not be worked out. */
  money: (Omit<ImportMoneyPreview, 'receipts' | 'plans'> & { plans: PreviewPlan[] }) | null;
}

/** The rows whose plan or payment is saved, in the order the import hands them to importTerms. PURE. */
function termItems(rows: readonly ImportRow[], priceOnlyAnswer: PriceOnlyAnswer) {
  return rows
    .filter((r) => r.term && r.draft && (r.status === 'add' || r.existing !== null || r.sameAsRow !== null))
    .sort((a, b) => a.rowNumber - b.rowNumber)
    .map((r) => ({ phone: r.draft!.phone, term: { ...r.term!, priceOnlyAnswer } }));
}

/** #41: another branch's records, opened to check duplicates and to save into. */
type OtherBranch =
  | { state: 'opening' }
  | { state: 'open'; data: CrmData; snapshot: CrmSnapshot }
  | { state: 'failed'; words: string };

/**
 * #47 / R-157: the AI matches the columns by itself when a sheet opens (owner only). `fallback`: it
 * could not be used, our own rules matched (one calm line; the reason is logged).
 */
type AiState =
  | { stage: 'idle' }
  | { stage: 'asking' }
  | { stage: 'done'; filled: number }
  | { stage: 'fallback' };

/**
 * Let the browser draw before heavy work: "Reading the file…" shows before a big sheet is parsed.
 * A plain timer, not an animation frame, so a tab in the background still moves on.
 */
function letThePagePaint(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 50));
}

export function ImportMembersScreen() {
  const { snapshot, today, createMembers, updateMember, importTerms, setMemberArchived } = useCrm();
  // Data migration: memberships and receipts are the owner's (the server refuses a Staff session's plans).
  const role = useRole();
  // #41: a gym with several branches. With one branch (`multi` false) nothing below changes.
  const branchCtx = useBranches();
  const multi = branchCtx.multi;
  const currentGymId = branchCtx.currentGymId;
  const branchList = useMemo(() => branchCtx.branches.map((b) => ({ gymId: b.gymId, name: b.name })), [branchCtx.branches]);
  const match = useCallback((typed: string) => matchBranchName(typed, branchList), [branchList]);
  const branchName = useCallback(
    (gymId: string) => branchList.find((b) => b.gymId === gymId)?.name ?? (gymId === '' ? 'this branch' : 'that branch'),
    [branchList],
  );
  const [stage, setStage] = useState<Stage>('pick');
  const [error, setError] = useState<string | null>(null);
  /** R-1202: the part that reads files did not load, so the banner also has "Reload". */
  const [partFailed, setPartFailed] = useState(false);
  const [file, setFile] = useState<Loaded | null>(null);
  const [headerRow, setHeaderRow] = useState(0);
  const [map, setMap] = useState<ColumnMap>(emptyColumnMap);
  const [dupMode, setDupMode] = useState<'skip' | 'fill'>('skip');
  const [filter, setFilter] = useState<Filter>('all');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<Result | null>(null);
  // R-1202: a file under review, a save that runs, and rows that wait for "Try again" are lost with a reload.
  const rowsWait = stage === 'done' && result !== null && result.skipped.some((row) => row.waiting);
  useUnsavedWork(stage === 'reading' || stage === 'review' || stage === 'running' || rowsWait, stage === 'running');
  const input = useRef<HTMLInputElement>(null);
  // #47 AI import: the owner's extra details, the fields the AI filled in, and the AI card.
  const { session } = useAuth();
  const [extraChoices, setExtraChoices] = useState<Record<number, ExtraChoice>>({});
  const [aiFields, setAiFields] = useState<ImportField[]>([]);
  const [ai, setAi] = useState<AiState>({ stage: 'idle' });
  /** Bumped whenever the sheet or its header row changes: an AI answer for the old one is dropped. */
  const aiTurn = useRef(0);
  /** R-157: the columns as they are now (the AI's answer lands on them), and the boxes the owner set by hand. */
  const mapRef = useRef<ColumnMap>(map);
  const ownerPicked = useRef<Set<ImportField>>(new Set());
  useEffect(() => {
    mapRef.current = map;
  }, [map]);
  // #41: the owner's pick for each branch name in the file, the branch for each sheet, and the
  // other branches opened for this import.
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [sheetGym, setSheetGym] = useState<Record<number, string>>({});
  const [others, setOthers] = useState<Record<string, OtherBranch>>({});
  // #36: fixes typed into "Rows to check", and the rows the owner skipped there.
  const [edits, setEdits] = useState<CellEdits>({});
  const [skippedByOwner, setSkippedByOwner] = useState<ReadonlySet<number>>(new Set());
  const [lastFixed, setLastFixed] = useState<string | null>(null);
  const [importedSheets, setImportedSheets] = useState<readonly number[]>([]);

  const headers = useMemo(() => (file ? (file.rows[headerRow] ?? []).map(cellText) : []), [file, headerRow]);
  const width = useMemo(() => (file ? sheetWidth(file.rows) : 0), [file]);
  const idCols = useMemo(() => (file ? findIdColumns(file.rows, headerRow, width) : []), [file, headerRow, width]);
  const idColNums = useMemo(() => idCols.map((c) => c.col), [idCols]);
  const idNamed = useMemo(() => (file ? idNamedColumns(file.rows, headerRow, width, idColNums) : []), [file, headerRow, width, idColNums]);
  const free = useMemo(() => (file ? freeColumns(file.rows, headerRow, width, map, idColNums) : []), [file, headerRow, width, map, idColNums]);
  // #36: every other column is kept unless the owner unticks it; a column that only numbers the
  // rows starts unticked (and says so).
  const extras = useMemo<ExtraColumn[]>(
    () => (file ? sheetExtras(file.rows, headerRow, map, idColNums, extraChoices) : []),
    [file, headerRow, map, idColNums, extraChoices],
  );

  // The sheet with the owner's fixes typed in: what is checked and saved.
  const sheetRows = useMemo(() => (file ? applyCellEdits(file.rows, edits) : []), [file, edits]);

  // #41: where each row goes.
  const defaultSheetGym = useMemo(() => {
    if (!file || !multi) return currentGymId;
    const name = file.sheets[file.sheet]?.name ?? '';
    return (file.sheets.length > 1 ? match(name) : null) ?? currentGymId;
  }, [file, multi, match, currentGymId]);
  const sheetGymId = file ? sheetGym[file.sheet] ?? defaultSheetGym : currentGymId;
  const branchNames = useMemo<BranchNameInFile[]>(
    () => (file && multi && map.branch !== null ? branchNamesInFile(sheetRows, headerRow, map, { match, answers }) : []),
    [file, multi, map, sheetRows, headerRow, match, answers],
  );
  const needed = useMemo(
    () => (multi ? branchesToOpen(branchNames, sheetGymId, currentGymId, map.branch !== null) : []),
    [multi, branchNames, sheetGymId, currentGymId, map.branch],
  );
  // Open each other branch the rows go to (once): its members are checked for duplicates, and the rows are saved into it.
  useEffect(() => {
    if (stage !== 'review') return;
    for (const id of needed) {
      if (others[id]) continue;
      setOthers((prev) => ({ ...prev, [id]: { state: 'opening' } }));
      void (async () => {
        try {
          const data = await branchCtx.dataFor(id);
          const snap = await data.load();
          setOthers((prev) => ({ ...prev, [id]: { state: 'open', data, snapshot: snap } }));
        } catch (e) {
          console.warn('[ForgeErr] import members: branch could not be opened', id, e);
          const words = e instanceof Error && e.message ? e.message : 'It could not be opened.';
          setOthers((prev) => ({ ...prev, [id]: { state: 'failed', words } }));
        }
      })();
    }
  }, [needed, others, branchCtx, stage]);
  const stillOpening = needed.filter((id) => !others[id] || others[id]!.state === 'opening');
  const routing = useMemo<BranchRouting | undefined>(() => {
    if (!multi) return undefined;
    const rosters: Record<string, readonly Member[]> = {};
    const failed: Record<string, string> = {};
    for (const [id, o] of Object.entries(others)) {
      if (o.state === 'open') rosters[id] = o.snapshot.members;
      else if (o.state === 'failed') failed[id] = o.words;
    }
    return { branches: branchList, currentGymId, sheetGymId: map.branch === null ? sheetGymId : null, match, answers, rosters, failed };
  }, [multi, others, branchList, currentGymId, map.branch, sheetGymId, match, answers]);

  const plan = useMemo(
    () =>
      file && stage === 'review'
        ? planImport(sheetRows, headerRow, map, snapshot.members, today, { extras, idCols: idColNums, branches: routing })
        : null,
    [file, stage, sheetRows, headerRow, map, snapshot.members, today, extras, idColNums, routing],
  );

  // UAT U-A10: the money the import will really save as receipts, worked out by the import itself
  // (#41: on each branch's own records).
  // R-1065: the numbers of the last answer stay on the page while the new ones are worked out, and Add
  // waits until they match what is on the page. Not worked out (`money` null): the import still works.
  const [shown, setShown] = useState<MoneyShown | null>(null);
  // R-1065: "Have they paid?". Until the owner picks, the answer follows the columns.
  const [pickedAnswer, setPickedAnswer] = useState<PriceOnlyAnswer | null>(null);
  const answer = pickedAnswer ?? defaultPriceOnlyAnswer(map);
  useEffect(() => {
    if (!plan || role !== 'owner') return;
    let cancelled = false;
    const groups = new Map<string, ImportRow[]>();
    for (const r of plan.rows) {
      const g = r.gymId === undefined || r.gymId === currentGymId ? '' : r.gymId;
      groups.set(g, [...(groups.get(g) ?? []), r]);
    }
    const gymIds = [...groups.keys()];
    const runs = [...groups.entries()].map(([g, rows]) => {
      const o = g === '' ? null : others[g];
      const snap = g === '' ? snapshot : o?.state === 'open' ? o.snapshot : null;
      if (!snap) return Promise.resolve(NO_MONEY);
      const adds = rows.filter((r) => r.status === 'add' && r.draft !== null).map((r) => r.draft!);
      return previewImportMoney(snap, adds, termItems(rows, answer), today);
    });
    void Promise.all(runs)
      .then((all) => {
        if (cancelled) return;
        const each = all.filter((r) => r !== null);
        const sum = (pick: (m: ImportMoneyPreview) => number) => each.reduce((t, r) => t + pick(r), 0);
        setShown({
          plan,
          answer,
          money:
            each.length < all.length
              ? null
              : {
                  paidP: sum((r) => r.paidP),
                  markedPaidP: sum((r) => r.markedPaidP),
                  askMembers: sum((r) => r.askMembers),
                  duesP: sum((r) => r.duesP),
                  duesMembers: sum((r) => r.duesMembers),
                  bookedP: sum((r) => r.bookedP),
                  owing: each.flatMap((r) => r.owing),
                  otherBalance: each.flatMap((r) => r.otherBalance ?? []),
                  plans: all.flatMap((r, i) => {
                    const gymId = gymIds.length > 1 ? gymIds[i] || currentGymId : null;
                    return (r?.plans ?? []).map((p) => ({ gymId, ...p }));
                  }),
                },
        });
      })
      .catch((e: unknown) => {
        console.warn('[ForgeErr] import: money preview', e);
        if (cancelled) return;
        setShown({ plan, answer, money: null });
      });
    return () => {
      cancelled = true;
    };
  }, [plan, answer, snapshot, role, today, others, currentGymId]);
  const moneyReady = role !== 'owner' || (shown !== null && shown.plan === plan && shown.answer === answer);
  const branchesNotOpened = needed.filter((id) => others[id]?.state === 'failed').map(branchName);

  const fail = (message: string, cause?: unknown) => {
    console.warn('[ForgeErr] import members:', message, cause ?? '');
    setError(message);
    setStage('pick');
  };

  const readFile = async (f: File) => {
    setPartFailed(false);
    setError(null);
    setResult(null);
    if (f.size > MAX_FILE_BYTES) {
      return fail('That file is over 5 MB. It is too big for a member list. Pick the Excel or CSV file with your members.');
    }
    setStage('reading');
    // A big .xlsx takes seconds to read and the page cannot draw meanwhile: show "Reading the file…" first.
    await letThePagePaint();
    let all: SheetRows[];
    try {
      const read = await readSheets(f.name, await f.arrayBuffer(), letThePagePaint);
      if (read === 'unknown') {
        return fail('That is not an Excel or CSV file. Pick a .xlsx, .xls or .csv file.');
      }
      all = read;
    } catch (e) {
      if (e instanceof PartNotLoadedError) {
        setPartFailed(true);
        void checkForUpdate(true);
        return fail(t(UPDATE_WORDS.fileNotRead), e);
      }
      return fail('We couldn’t read that file. Open it in Excel, save it again as .xlsx or CSV, and try once more.', e);
    }
    const sheets = usableSheets(all);
    if (sheets.length === 0) {
      return fail('That file has no member rows. It needs one row of column names, then one row per member.');
    }
    // Checking every row comes next (the list below): let the page draw once more first.
    await letThePagePaint();
    setAnswers({});
    setSheetGym({});
    setImportedSheets([]);
    openSheet({ name: f.name, rows: [], sheets, sheet: 0, auto: true }, bestSheet(sheets));
  };

  /**
   * Our column guesses for a header row: by name, then by what is in the columns; ID-number columns
   * taken back out. #41: with several branches, a column of branch names is found even when its name
   * says nothing; with one branch, a "Branch" column is just another detail to keep.
   */
  const guessMap = (rows: Cell[][], h: number): ColumnMap => guessMapAt(rows, h, today, multi ? match : null);

  /** A new sheet or header row: typed fixes and skips, and the answer about money, start again. */
  const resetRows = () => {
    setPickedAnswer(null);
    setShown(null);
    setEdits({});
    setSkippedByOwner(new Set());
    setLastFixed(null);
  };

  /** Show one sheet of the file: its header row and column guesses start again. */
  const openSheet = (loaded: Loaded, i: number) => {
    const rows = loaded.sheets[i]?.rows ?? [];
    const h = findHeaderRow(rows);
    setFile({ ...loaded, rows, sheet: i });
    setHeaderRow(h);
    const guessed = guessMap(rows, h);
    mapRef.current = guessed;
    setMap(guessed);
    resetAi();
    resetRows();
    setFilter('all');
    setStage('review');
    void matchWithAi(rows, h);
  };

  /** A new sheet or header row: the AI's earlier answer and the extra details start again. */
  const resetAi = () => {
    aiTurn.current += 1;
    ownerPicked.current = new Set();
    setExtraChoices({});
    setAiFields([]);
    setAi({ stage: 'idle' });
  };

  /**
   * R-157: no button. When a sheet (or a header row) opens, the owner's sheet goes to the AI once:
   * the masked column names, 5 example rows (names and addresses as their shape, #59) and our own
   * counts per column. Its sure picks are applied over our rules when the counts back them; boxes
   * the owner already changed stay. Staff: our rules only. Any failure: our rules stand, one calm line.
   */
  const matchWithAi = async (rows: Cell[][], h: number) => {
    if (role !== 'owner') return;
    const turn = aiTurn.current;
    if (!session) {
      console.warn('[ai-match] not asked: this gym is not signed in online; our own rules matched');
      setAi({ stage: 'fallback' });
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      console.warn('[ai-match] not asked: this device is offline; our own rules matched');
      setAi({ stage: 'fallback' });
      return;
    }
    const w = sheetWidth(rows);
    const ids = findIdColumns(rows, h, w).map((c) => c.col);
    const names = (rows[h] ?? []).map(cellText);
    setAi({ stage: 'asking' });
    const answer = await askAiForColumns(session.ownerKey, aiColumnsPayload(rows, h, w, ids, mapRef.current));
    if (turn !== aiTurn.current) return; // the owner moved to another sheet meanwhile
    if (!answer.ok) {
      setAi({ stage: 'fallback' }); // logged in askAiForColumns
      return;
    }
    // #41: a gym with one branch has no Branch box: that column stays a detail to keep.
    const picks = multi ? answer.picks : answer.picks.filter((p) => !('field' in p.target && p.target.field === 'branch'));
    const applied = applyAiPicks(mapRef.current, picks, ids, names, sheetStats(rows, h, w), [...ownerPicked.current]);
    mapRef.current = applied.map;
    setMap(applied.map);
    setAiFields(applied.aiFields);
    // A detail the owner already ticked or renamed stays as the owner left it.
    setExtraChoices((prev) => ({ ...applied.extras, ...prev }));
    const named = Object.values(applied.extras).filter((e) => e.on).length;
    setAi({ stage: 'done', filled: applied.aiFields.length + named });
  };

  const setExtra = (col: number, change: Partial<ExtraChoice>) => {
    setExtraChoices((prev) => {
      const now = extras.find((e) => e.col === col);
      if (!now) return prev;
      return { ...prev, [col]: { label: now.label, on: now.on, ai: now.ai, aiIgnored: now.aiIgnored, ...change } };
    });
  };

  const pickColumn = (field: ImportField, value: string) => {
    const col = value === '' ? null : Number(value);
    ownerPicked.current.add(field);
    setAiFields((prev) => prev.filter((f) => f !== field));
    setMap((prev) => {
      const next = { ...prev };
      // One column feeds one field: taking it here frees it elsewhere.
      if (col !== null) for (const f of IMPORT_FIELDS) if (next[f] === col) next[f] = null;
      next[field] = col;
      return next;
    });
  };

  const changeHeaderRow = (value: string) => {
    if (!file) return;
    const h = Number(value);
    setHeaderRow(h);
    const guessed = guessMap(file.rows, h);
    mapRef.current = guessed;
    setMap(guessed);
    resetAi();
    resetRows();
    void matchWithAi(file.rows, h);
  };

  /** #36: the owner's fix for one row, from "Rows to check". */
  const fixRow = (row: ImportRow, fix: Record<number, string>) => {
    setEdits((prev) => ({ ...prev, [row.rowNumber - 1]: { ...(prev[row.rowNumber - 1] ?? {}), ...fix } }));
    setLastFixed(`Row ${row.rowNumber} checked again.`);
  };

  /** The store each branch saves through: this branch's own (so the screens redraw), the others' opened. */
  const saverFor = async (gymId: string): Promise<ImportSaver> => {
    if (gymId === '' || gymId === currentGymId) return { createMembers, updateMember, importTerms, setMemberArchived };
    const o = others[gymId];
    if (o?.state === 'open') return o.data;
    return branchCtx.dataFor(gymId);
  };

  const run = async () => {
    if (!plan || !file) return;
    // Frozen now: each save re-reads the gym, and a live plan would start calling the members
    // just added "already a member".
    const rows = plan.rows;
    const importId = `import-${Date.now().toString(36)}`;
    setStage('running');
    setProgress({ done: 0, total: 0 });
    // #36 / #41: branch by branch; a failure only holds back its own rows (logic/importSave.ts).
    // Every record this import makes carries one id (data migration, 15 Oct 2026).
    const saved = await saveImport({
      rows,
      dupMode,
      role,
      importId,
      priceOnlyAnswer: answer,
      saverFor,
      branchName,
      currentGymId,
      onProgress: (done, total) => setProgress({ done, total }),
    });
    for (const b of saved.branches) if (b.stopped) console.warn('[ForgeErr] import members: saving stopped', b.gymId, b.stopped);
    const other = shown?.money ? otherBalanceMembers(shown.money.otherBalance ?? []) : null;
    setResult({ ...saved, importId, priceOnlyAnswer: answer, otherBalance: other });
    setImportedSheets((prev) => [...prev, file.sheet]);
    // The other branches changed: they are opened again for the next sheet.
    setOthers({});
    setStage('done');
  };

  /** #36: "Try again": only the rows still waiting, under the same import. */
  const retry = async () => {
    if (!result) return;
    const rows = rowsToRetry(result);
    if (rows.length === 0) return;
    setStage('running');
    setProgress({ done: 0, total: 0 });
    const again = await saveImport({
      rows,
      dupMode,
      role,
      importId: result.importId,
      priceOnlyAnswer: result.priceOnlyAnswer,
      saverFor,
      branchName,
      currentGymId,
      onProgress: (done, total) => setProgress({ done, total }),
    });
    setResult({ ...mergeSaveResults(result, again), importId: result.importId, priceOnlyAnswer: result.priceOnlyAnswer, otherBalance: result.otherBalance });
    setStage('done');
  };

  // Only the last screen offers it, so the numbers of big sheets are not counted at every tap before.
  const nextSheet = file && stage === 'done' ? file.sheets.findIndex((sh, i) => i !== file.sheet && !importedSheets.includes(i) && offerNext(sh)) : -1;
  /** R-1210: the open sheet is a list of people who are not members, by its name. */
  const otherList = file !== null && sheetKind(file.sheets[file.sheet]?.name ?? '') === 'outside';

  const startOver = () => {
    setFile(null);
    setResult(null);
    setError(null);
    resetAi();
    resetRows();
    setOthers({});
    setStage('pick');
  };

  const downloadSample = () => downloadCsv(csvFilename(['members sample']), templateCsv());

  return (
    <>
      <PageHeader
        title="Import members from Excel"
        subtitle="Bring in your members from an Excel sheet or your old gym software"
        actions={
          stage !== 'running' ? (
            <Button variant="ghost" wrap onClick={() => navigate('/members')}>
              ← Members
            </Button>
          ) : undefined
        }
      />

      {error && (
        <ErrorBanner>
          {error}
          {partFailed && (
            <div style={{ marginTop: space.sm }}>
              <ReloadButton />
            </div>
          )}
        </ErrorBanner>
      )}

      <input
        ref={input}
        type="file"
        accept=".xlsx,.csv,.xls,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        style={{ display: 'none' }}
        aria-label="Choose an Excel or CSV file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          // Cleared so picking the same file again (after fixing it) still reads it.
          e.target.value = '';
          if (f) void readFile(f);
        }}
      />

      {(stage === 'pick' || stage === 'reading') && (
        <Card style={{ marginBottom: space.lg }}>
          <SectionTitle>Your file</SectionTitle>
          <ol style={list}>
            <li>
              One row per member, with a name and a 10-digit mobile. Joining date, gender, birthday, address, batch, plan, fees, valid till and notes are optional.
            </li>
            <li>
              Works with .xlsx, old .xls and .csv, and files with several sheets. Dates like 15/08/2026 are fine.
            </li>
            <li>
              Other columns (locker number, blood group…) can be kept as extra details. Aadhaar and PAN numbers are never imported.
            </li>
            <li>
              Nothing is saved until you check the list and tap Add.
            </li>
          </ol>
          {stage === 'reading' && (
            <p role="status" aria-live="polite" style={{ ...muted, color: color.ink, fontWeight: 700, marginBottom: space.md }}>
              Reading the file… a big sheet can take a few seconds.
            </p>
          )}
          <Row gap={space.sm}>
            <Button wrap disabled={stage === 'reading'} onClick={() => input.current?.click()}>
              {stage === 'reading' ? 'Reading the file…' : 'Choose file'}
            </Button>
            <Button variant="ghost" wrap onClick={downloadSample}>
              Download sample file
            </Button>
          </Row>
        </Card>
      )}

      {stage === 'review' && file && plan && (
        <>
          {/* R-157: the AI matches by itself (owner only); one line says how it went. */}
          {role === 'owner' && ai.stage !== 'idle' && <AiLine ai={ai} />}

          <Card style={{ marginBottom: space.lg }}>
            <SectionTitle>Which column is which</SectionTitle>
            <p style={muted}>
              {`${file.name}${file.sheets.length > 1 ? `, sheet "${file.sheets[file.sheet]?.name ?? ''}"${file.auto && !otherList ? ' (it looks most like a member list)' : ''}` : ''}. We matched them from the column names and what is in them. Change any that are wrong.`}
            </p>
            {otherList && (
              <p role="note" data-testid="import-other-list" style={{ ...muted, color: color.warning, marginTop: space.sm }}>
                {t('This sheet looks like another list, not your members. Everybody you add from it becomes a member.')}
              </p>
            )}
            {file.sheets.length > 1 && (
              <SelectField
                label="Sheet"
                value={String(file.sheet)}
                onChange={(v) => openSheet({ ...file, auto: false }, Number(v))}
                options={file.sheets.map((sh, i) => ({
                  value: String(i),
                  label: `${sh.name} (${countOf(filledRows(sh.rows), 'row')})${importedSheets.includes(i) ? ' · added' : ''}`,
                }))}
              />
            )}
            <SelectField
              label="Column names are on row"
              value={String(headerRow)}
              onChange={changeHeaderRow}
              options={file.rows.slice(0, 10).map((r, i) => ({
                value: String(i),
                label: `${i + 1}: ${r.map(cellText).filter(Boolean).slice(0, 4).join(', ').slice(0, 60) || '(empty)'}`,
              }))}
            />
            <Grid min={200}>
              {/* #41: the Branch box only for a gym with 2 or more branches. */}
              {IMPORT_FIELDS.filter((f) => multi || f !== 'branch').map((field) => (
                <SelectField
                  key={field}
                  label={fieldLabel(field) + (field === 'fullName' || field === 'phone' ? ' *' : '') + (aiFields.includes(field) ? ` · ${AI_WORDS.tag}` : '')}
                  value={map[field] === null ? '' : String(map[field])}
                  onChange={(v) => pickColumn(field, v)}
                  options={[
                    { value: '', label: '— Not in the file —' },
                    // Review of #47: every column can be picked by hand, an ID-number one too (its
                    // Aadhaar / PAN numbers are cut out of whatever is read).
                    ...Array.from({ length: width }, (_, i) => ({
                      value: String(i),
                      label: `${columnLetter(i)} · ${(headers[i] || '(no name)').slice(0, 40)}${idColNums.includes(i) ? ' (ID numbers)' : ''}`,
                    })),
                  ]}
                />
              ))}
            </Grid>
            {idCols.map((c) => (
              <p key={c.col} style={{ ...muted, marginTop: space.md, color: color.warning }}>
                {`Not imported: ${columnName(headers, c.col)} has ${c.kind === 'aadhaar' ? 'Aadhaar' : 'PAN'} numbers. ID numbers are never imported.`}
              </p>
            ))}
            {idNamed.map((col) => (
              <p key={`named-${col}`} style={{ ...muted, marginTop: space.md }}>
                {`${columnName(headers, col)} is read as usual. Any Aadhaar or PAN number in it is left out.`}
              </p>
            ))}
            {(map.plan !== null || map.amount !== null || map.expiry !== null) && map.expiry === null && map.startDate === null && (
              <p style={{ ...muted, marginTop: space.lg }}>
                Pick the “Valid till” or “Plan start” column to bring each plan in with its dates. Without either, the plan and fees go into the member’s notes.
              </p>
            )}
            {map.joinedOn === null && (
              <p style={{ ...muted, marginTop: space.sm }}>
                {map.expiry !== null || map.startDate !== null
                  ? 'No joining date column: each member’s plan start is used (today when there is none).'
                  : 'No joining date column: everyone gets today’s date.'}
              </p>
            )}
          </Card>

          {multi && map.branch !== null && (
            <BranchNamesCard
              names={branchNames}
              branches={branchList}
              others={others}
              needed={needed}
              counts={rowsPerBranch(plan.rows)}
              onPick={(key, gymId) => setAnswers((prev) => ({ ...prev, [key]: gymId }))}
              onRetry={(id) => setOthers((prev) => { const next = { ...prev }; delete next[id]; return next; })}
            />
          )}
          {multi && map.branch === null && (
            <SheetBranchCard
              branches={branchList}
              value={sheetGymId}
              severalSheets={file.sheets.length > 1}
              other={sheetGymId !== currentGymId ? others[sheetGymId] ?? { state: 'opening' } : null}
              name={branchName(sheetGymId)}
              onPick={(gymId) => setSheetGym((prev) => ({ ...prev, [file.sheet]: gymId }))}
              onRetry={() => setOthers((prev) => { const next = { ...prev }; delete next[sheetGymId]; return next; })}
            />
          )}

          {free.length > 0 && (
            <ExtrasCard
              extras={extras}
              names={(col) => columnName(headers, col)}
              samples={(col) => columnSamples(file.rows, headerRow, col)}
              onChange={setExtra}
            />
          )}

          {(map.fullName === null || map.phone === null) && (
            <ErrorBanner>
              {map.fullName === null && map.phone === null
                ? 'Pick the columns with the name and the mobile number.'
                : map.fullName === null
                  ? 'Pick the column with the name.'
                  : 'Pick the column with the mobile number.'}
            </ErrorBanner>
          )}

          <Review
            rows={plan.rows}
            counts={plan.counts}
            leftOut={plan.leftOut}
            notMembers={plan.notMembers}
            filter={filter}
            setFilter={setFilter}
            dupMode={dupMode}
            setDupMode={setDupMode}
            plansToo={role === 'owner' && termsPreview(plan.rows).members > 0}
            branchOf={multi ? branchName : null}
            today={today}
          />

          <RowsToCheck
            rows={plan.rows.filter((r) => r.status === 'problem' && !r.ownerSkipped && !skippedByOwner.has(r.rowNumber))}
            skipped={skippedByOwner.size}
            map={map}
            sheetRows={sheetRows}
            lastFixed={lastFixed}
            onFix={fixRow}
            onSkip={(r) => setSkippedByOwner((prev) => new Set([...prev, r.rowNumber]))}
            onUnskip={() => setSkippedByOwner(new Set())}
          />

          <TermsLine
            rows={plan.rows}
            owner={role === 'owner'}
            shown={shown}
            ready={moneyReady}
            answer={answer}
            onAnswer={setPickedAnswer}
            notOpened={branchesNotOpened}
            plans={shown?.plan === plan ? (shown.money?.plans ?? null) : null}
            failed={shown?.plan === plan && shown.money === null}
            branchOf={branchName}
          />

          {stillOpening.length > 0 && (
            <p role="status" aria-live="polite" style={{ ...muted, color: color.ink, fontWeight: 700, margin: `${space.lg}px 0 0` }}>
              {`Opening ${stillOpening.map((id) => branchName(id)).join(', ')}… The Add button works once ${stillOpening.length === 1 ? 'it is' : 'they are'} open.`}
            </p>
          )}

          <ActionBar
            plan={plan.rows}
            role={role}
            dupMode={dupMode}
            blocked={map.fullName === null || map.phone === null || stillOpening.length > 0 || !moneyReady}
            onRun={() => void run()}
            onOther={() => input.current?.click()}
          />
        </>
      )}

      {stage === 'running' && (
        <Card>
          <SectionTitle>Adding members…</SectionTitle>
          <p style={muted}>
            {`${progress.done} of ${progress.total} done. Keep this page open until it finishes.`}
          </p>
          <div
            role="progressbar"
            aria-label="Import progress"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            style={{ marginTop: space.lg, height: 10, borderRadius: radius.pill, background: color.surfaceSunken, overflow: 'hidden' }}
          >
            <div
              style={{
                height: '100%',
                width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                background: color.accent,
                transition: 'width 120ms linear',
              }}
            />
          </div>
        </Card>
      )}

      {stage === 'done' && result && file && (
        <DoneCard
          result={result}
          multi={multi}
          currentGymId={currentGymId}
          branchName={branchName}
          onDownload={() =>
            downloadCsv(
              csvFilename(['skipped rows', file.name.replace(/\.[^.]+$/, '')]),
              skippedRowsCsv(headers, result.skipped, idColNums),
            )
          }
          onRetry={() => void retry()}
          nextSheet={nextSheet >= 0 ? file.sheets[nextSheet]?.name ?? '' : null}
          onNextSheet={() => {
            if (nextSheet < 0) return;
            setResult(null);
            openSheet({ ...file, auto: false }, nextSheet);
          }}
          onStartOver={startOver}
        />
      )}
      {role === 'owner' && (stage === 'pick' || stage === 'done') && <PastImports />}
    </>
  );
}

function Review({
  rows,
  counts,
  leftOut,
  notMembers,
  filter,
  setFilter,
  dupMode,
  setDupMode,
  plansToo,
  branchOf,
  today,
}: {
  rows: ImportRow[];
  counts: { add: number; duplicate: number; problem: number };
  leftOut: number;
  notMembers: readonly NotMemberRow[];
  filter: Filter;
  setFilter: (f: Filter) => void;
  dupMode: 'skip' | 'fill';
  setDupMode: (m: 'skip' | 'fill') => void;
  /** The owner's file has plans too: "Skip them" leaves the details alone, and still adds the plans. */
  plansToo: boolean;
  /** #41: a gym with several branches: each row says where it goes. */
  branchOf: ((gymId: string) => string) | null;
  today: string;
}) {
  const children = under18InFile(rows, dupMode, today);
  const totals = notMembers.filter((r) => r.why === 'total').map((r) => r.rowNumber);
  const strays = notMembers.filter((r) => r.why === 'stray').map((r) => r.rowNumber);
  const inGym = rows.filter((r) => r.existing !== null).length;
  const shown = rows.filter((r) => filter === 'all' || r.status === filter);
  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>Check the list</SectionTitle>
      <p style={{ margin: 0, fontFamily: font.body, fontSize: 15, color: color.ink }}>
        {`${countOf(rows.length, 'row')}: ${counts.add} will be added, ${counts.duplicate} already members or repeated, ${counts.problem} with a problem.`}
      </p>
      {leftOut > 0 && (
        <p style={{ ...muted, color: color.warning, marginTop: space.sm }}>
          {`Only the first ${MAX_IMPORT_ROWS} rows can be imported at once. ${leftOut} more rows were left out. Import them as a second file.`}
        </p>
      )}
      {/* #36: rows that are not members are named, never dropped without a word. */}
      {totals.length > 0 && (
        <p style={{ ...muted, marginTop: space.sm }}>
          {`Not added: ${rowsWord(totals)} ${totals.length === 1 ? 'is a totals row' : 'are totals rows'}, not ${totals.length === 1 ? 'a member' : 'members'}.`}
        </p>
      )}
      {strays.length > 0 && (
        <p style={{ ...muted, marginTop: space.sm }}>
          {`Not added: ${rowsWord(strays)} ${strays.length === 1 ? 'has' : 'have'} only one cell filled in, with no name and no mobile.`}
        </p>
      )}

      {inGym > 0 && (
        <div style={{ marginTop: space.lg }}>
          <p style={{ ...muted, marginBottom: space.sm }}>
            {`${inGym} are already members of your gym (same mobile). For them:`}
          </p>
          <ChipToggle
            label="Members already in the gym"
            value={dupMode}
            onChange={(v) => setDupMode(v === 'fill' ? 'fill' : 'skip')}
            options={[
              { value: 'skip', label: 'Skip them' },
              { value: 'fill', label: 'Fill in their blank details' },
            ]}
          />
          {dupMode === 'fill' && (
            <p style={{ ...muted, marginTop: space.sm }}>
              Only empty details are filled in. Their name, mobile and joining date stay as they are.
            </p>
          )}
          {dupMode === 'skip' && plansToo && (
            <p data-testid="import-skip-plans" style={{ ...muted, marginTop: space.sm }}>
              {t('Their details stay as they are. New plans and payments in this file are still added.')}
            </p>
          )}
        </div>
      )}

      <div style={{ margin: `${space.lg}px 0` }}>
        <ChipToggle
          label="Show rows"
          value={filter}
          onChange={(v) => setFilter(v as Filter)}
          options={[
            { value: 'all', label: 'All', count: rows.length },
            { value: 'add', label: 'Will be added', count: counts.add },
            { value: 'duplicate', label: 'Already members', count: counts.duplicate },
            { value: 'problem', label: 'Problems', count: counts.problem },
          ]}
        />
      </div>

      {/* R-1244: said, never refused: the desk asks after the import. */}
      {children > 0 && (
        <p data-testid="import-under-18" style={{ ...muted, color: color.ink, marginBottom: space.md }}>
          {/* member-words */}
          {oneOrMany(
            children,
            t('1 member in this file is under 18. Ask their parent or guardian, then add the name on the member’s page.'),
            t('{n} members in this file are under 18. Ask a parent or guardian of each one, then add the name on the member’s page.', { n: children }),
          )}
        </p>
      )}

      {shown.length === 0 ? (
        <p style={muted}>No rows here.</p>
      ) : (
        <div style={{ display: 'grid', gap: space.sm }}>
          {shown.slice(0, SHOW_ROWS).map((r) => (
            <RowCard key={r.rowNumber} row={r} branch={branchOf && r.gymId !== undefined ? branchOf(r.gymId) : null} />
          ))}
        </div>
      )}
      {shown.length > SHOW_ROWS && (
        <p style={{ ...muted, marginTop: space.md }}>
          {`Showing the first ${SHOW_ROWS} of ${shown.length}. All of them are counted above.`}
        </p>
      )}
    </Card>
  );
}

const TONE: Record<RowStatus, string> = {
  add: color.goodText,
  duplicate: color.warning,
  problem: color.criticalText,
};

function RowCard({ row, branch }: { row: ImportRow; branch: string | null }) {
  const { today } = useCrm();
  const role = useRole();
  const name = row.draft?.fullName || row.name;
  return (
    <div
      style={{
        border: `1px solid ${color.border}`,
        borderRadius: radius.md,
        background: color.surfaceSunken,
        padding: `${space.md}px ${space.lg}px`,
        fontFamily: font.body,
        fontSize: 14,
        color: color.ink,
        minWidth: 0,
        overflowWrap: 'anywhere',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.sm }}>
        <span style={{ fontWeight: 700, minWidth: 0 }}>
          {`Row ${row.rowNumber}`} · {name || '(no name)'}
        </span>
        <span style={{ fontSize: 12, fontWeight: 700, color: TONE[row.status], minWidth: 0 }}>{rowVerdict(row, role === 'owner' ? today : null)}</span>
      </div>
      {row.draft && (
        <div style={{ color: color.inkSecondary, marginTop: 2 }}>
          {formatPhone(row.draft.phone)}
          {branch ? ` · Goes to ${branch}` : ''}
        </div>
      )}
      {row.draft?.extra && Object.keys(row.draft.extra).length > 0 && (
        <div style={{ color: color.inkSecondary, fontSize: 13, marginTop: 2 }}>
          {Object.entries(row.draft.extra)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' · ')}
        </div>
      )}
      {row.problems.map((p) => (
        <div key={p} style={{ color: color.criticalText, marginTop: 4 }}>
          {p}
        </div>
      ))}
      {row.warnings.map((w) => (
        <div key={w} style={{ color: color.warning, fontSize: 13, marginTop: 4 }}>
          {w}
        </div>
      ))}
    </div>
  );
}

function ActionBar({
  plan,
  role,
  dupMode,
  blocked,
  onRun,
  onOther,
}: {
  plan: ImportRow[];
  role: 'owner' | 'staff';
  dupMode: 'skip' | 'fill';
  blocked: boolean;
  onRun: () => void;
  onOther: () => void;
}) {
  // C7-18: an owner importing a file whose members are all in already (the staff's import, the
  // second half of a split file, a retry) can still add their plans and payments.
  const { label, enabled } = importAction(plan, dupMode, role);
  return (
    <div style={{ marginTop: space.lg }}>
      <Row gap={space.sm}>
        <Button wrap disabled={blocked || !enabled} onClick={onRun} data-testid="import-run">
          {label}
        </Button>
        <Button variant="ghost" wrap onClick={onOther}>
          Choose another file
        </Button>
      </Row>
    </div>
  );
}

/** R-157: how the automatic AI match went, in one calm line (no button: it runs by itself). */
function AiLine({ ai }: { ai: AiState }) {
  return (
    <div role="status" aria-live="polite" style={{ marginBottom: space.lg }}>
      <p style={{ ...muted, color: ai.stage === 'fallback' ? color.warning : color.ink, fontWeight: 700 }}>
        {ai.stage === 'asking'
          ? AI_WORDS.asking
          : ai.stage === 'done'
            ? ai.filled > 0
              ? AI_WORDS.done(ai.filled)
              : AI_WORDS.agreed
            : AI_WORDS.fallback}
      </p>
      {ai.stage === 'asking' && <p style={{ ...muted, marginTop: space.xs }}>{AI_WORDS.privacy}</p>}
    </div>
  );
}

/**
 * #47: columns that fit no box. Each one ticked becomes the gym's own detail on every member it
 * has a value for ("Locker No.: 12"), shown on the member's page. Nothing is kept unless ticked.
 */
function ExtrasCard({
  extras,
  names,
  samples,
  onChange,
}: {
  extras: readonly ExtraColumn[];
  names: (col: number) => string;
  samples: (col: number) => string[];
  onChange: (col: number, change: Partial<ExtraChoice>) => void;
}) {
  const kept = usableExtras(extras).length;
  const ticked = extras.filter((e) => e.on).length;
  // #36: every ticked column past the cap is named before the import.
  const over = extrasOverCap(extras);
  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>Other columns in your file</SectionTitle>
      <p style={muted}>
        These columns fit none of the boxes above. Each ticked column is kept as a detail on the member’s page. You can change its name. Untick a column you don’t need.
      </p>
      <ul style={{ listStyle: 'none', margin: `${space.sm}px 0 0`, padding: 0, display: 'grid' }}>
        {extras.map((e, i) => {
          const eg = samples(e.col);
          return (
            <li key={e.col} style={{ borderTop: i ? `1px solid ${color.border}` : 'none', padding: `${space.sm}px 0` }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: space.sm, minHeight: TOUCH, fontFamily: font.body, fontSize: 15, color: color.ink, cursor: 'pointer', minWidth: 0, overflowWrap: 'anywhere' }}>
                <input type="checkbox" checked={e.on} onChange={() => onChange(e.col, { on: !e.on })} style={{ width: 20, height: 20, flex: 'none' }} />
                <span style={{ minWidth: 0 }}>{`Keep ${names(e.col)}`}</span>
                {e.ai && <Pill tone="muted">AI</Pill>}
              </label>
              {eg.length > 0 && <p style={{ ...muted, fontSize: 13, paddingLeft: 28 }}>{`e.g. ${eg.join(', ')}`}</p>}
              {!e.on && e.aiIgnored && (
                <p style={{ ...muted, fontSize: 13, paddingLeft: 28 }}>AI says this column is not needed, so it is not kept. Tick it to keep it.</p>
              )}
              {!e.on && !e.aiIgnored && e.rowNumbers && (
                <p style={{ ...muted, fontSize: 13, paddingLeft: 28 }}>It only numbers the rows, so it is not kept. Tick it to keep it.</p>
              )}
              {e.on && (
                <div style={{ paddingLeft: 28 }}>
                  <TextField label="Name on the member’s page" value={e.label} onChange={(v) => onChange(e.col, { label: v })} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {over.length > 0 && (
        <p style={{ ...muted, marginTop: space.sm, color: color.warning }}>
          {`Not brought in: ${over.map((e) => names(e.col)).join(', ')}. One member can keep at most ${MAX_EXTRAS} details from your file. Untick other columns to bring these in.`}
        </p>
      )}
      {ticked > 0 && kept < Math.min(ticked, MAX_EXTRAS) && (
        <p style={{ ...muted, marginTop: space.sm, color: color.warning }}>A ticked column with no name is not kept. Give it a name.</p>
      )}
    </Card>
  );
}

/** Rows of "Rows to check" drawn at once (the rest are in the skipped-rows file after the import). */
const CHECK_ROWS = 50;

/**
 * #41: one sheet for all branches. Each different name in its Branch column is listed ONCE: the
 * branch it was matched to (changeable), or "Pick a branch" when none fits. "Skip these rows"
 * leaves that name's rows out on purpose.
 */
function BranchNamesCard({
  names,
  branches,
  others,
  needed,
  counts,
  onPick,
  onRetry,
}: {
  names: readonly BranchNameInFile[];
  branches: readonly { gymId: string; name: string }[];
  others: Readonly<Record<string, OtherBranch>>;
  needed: readonly string[];
  counts: ReadonlyMap<string, { add: number; duplicate: number }>;
  onPick: (key: string, gymId: string) => void;
  onRetry: (gymId: string) => void;
}) {
  const waiting = names.filter((nm) => nm.target === null);
  const nameOf = (id: string) => branches.find((b) => b.gymId === id)?.name ?? 'that branch';
  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>Branches in your file</SectionTitle>
      <p style={muted}>Your file has a column with each member’s branch. Check that each name goes to the right branch.</p>
      {waiting.length > 0 && (
        <p style={{ ...muted, color: color.warning, marginTop: space.sm }}>
          {`${waiting.length === 1 ? '1 name matches' : `${waiting.length} names match`} none of your branches. Pick a branch for ${waiting.length === 1 ? 'it' : 'each one'}, or pick “Skip these rows”. Until then, those rows wait under “Rows to check”.`}
        </p>
      )}
      <Grid min={220}>
        {names.map((nm) => (
          <SelectField
            key={nm.key}
            label={nm.shown ? `“${nm.shown.slice(0, 40)}” · ${n(nm.rows, 'row')}` : `No branch written · ${n(nm.rows, 'row')}`}
            value={nm.target ?? ''}
            onChange={(v) => onPick(nm.key, v)}
            error={nm.target === null ? 'Pick a branch for these rows.' : null}
            options={[
              ...(nm.target === null ? [{ value: '', label: 'Pick a branch' }] : []),
              ...branches.map((b) => ({ value: b.gymId, label: b.name })),
              { value: SKIP_BRANCH, label: 'Skip these rows' },
            ]}
          />
        ))}
      </Grid>
      {needed.map((id) => {
        const o = others[id];
        if (o?.state !== 'failed') return null;
        return (
          <div key={id} style={{ marginTop: space.md }}>
            <p style={{ ...muted, color: color.warning }}>{`Could not open ${nameOf(id)}: ${o.words} Its rows wait under “Rows to check”.`}</p>
            <div style={{ marginTop: space.sm }}>
              <Button variant="ghost" wrap onClick={() => onRetry(id)}>
                {`Try to open ${nameOf(id)} again`}
              </Button>
            </div>
          </div>
        );
      })}
      {counts.size > 0 && (
        <p style={{ ...muted, marginTop: space.md }}>
          {[...counts.entries()].map(([id, c]) => `${nameOf(id)}: ${c.add} to add`).join(' · ')}
        </p>
      )}
    </Card>
  );
}

/** #41: no Branch column. The owner says which branch this sheet's members go to (one sheet per branch). */
function SheetBranchCard({
  branches,
  value,
  severalSheets,
  other,
  name,
  onPick,
  onRetry,
}: {
  branches: readonly { gymId: string; name: string }[];
  value: string;
  severalSheets: boolean;
  other: OtherBranch | null;
  name: string;
  onPick: (gymId: string) => void;
  onRetry: () => void;
}) {
  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>Branch</SectionTitle>
      <SelectField
        label="Add the members in this sheet to"
        value={value}
        onChange={onPick}
        options={branches.map((b) => ({ value: b.gymId, label: b.name }))}
      />
      {severalSheets && (
        <p style={{ ...muted, marginTop: space.sm }}>
          One sheet for each branch? Pick the branch for this sheet. When it is added, you can add the next sheet.
        </p>
      )}
      {other?.state === 'failed' && (
        <div style={{ marginTop: space.md }}>
          <p style={{ ...muted, color: color.warning }}>{`Could not open ${name}: ${other.words}`}</p>
          <div style={{ marginTop: space.sm }}>
            <Button variant="ghost" wrap onClick={onRetry}>
              {`Try to open ${name} again`}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

/**
 * #36 "never stop halfway": the rows that can't go in yet, each with its reason. The owner fixes
 * the name, mobile or joining date right here ("Check again") or skips the row; every other row
 * still goes in.
 */
function RowsToCheck({
  rows,
  skipped,
  map,
  sheetRows,
  lastFixed,
  onFix,
  onSkip,
  onUnskip,
}: {
  rows: readonly ImportRow[];
  skipped: number;
  map: ColumnMap;
  sheetRows: readonly (readonly unknown[])[];
  lastFixed: string | null;
  onFix: (row: ImportRow, fix: Record<number, string>) => void;
  onSkip: (row: ImportRow) => void;
  onUnskip: () => void;
}) {
  if (rows.length === 0 && skipped === 0 && !lastFixed) return null;
  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>Rows to check</SectionTitle>
      <p style={muted}>
        {rows.length > 0
          ? `${n(rows.length, 'row')} can’t be added yet. The reason is under each row. Fix it here and tap “Check again”, or tap “Skip this row”. All the other rows still go in.`
          : 'Every row can be added now.'}
      </p>
      {lastFixed && (
        <p role="status" aria-live="polite" style={{ ...muted, color: color.ink, fontWeight: 700, marginTop: space.sm }}>
          {lastFixed}
        </p>
      )}
      <div style={{ display: 'grid', gap: space.sm, marginTop: space.md }}>
        {rows.slice(0, CHECK_ROWS).map((r) => (
          <FixRow key={r.rowNumber} row={r} map={map} sheetRow={sheetRows[r.rowNumber - 1] ?? []} onFix={onFix} onSkip={onSkip} />
        ))}
      </div>
      {rows.length > CHECK_ROWS && (
        <p style={{ ...muted, marginTop: space.md }}>
          {`Showing the first ${CHECK_ROWS} of ${rows.length}. After the import, download the skipped rows and fix the rest in Excel.`}
        </p>
      )}
      {skipped > 0 && (
        <div style={{ marginTop: space.md }}>
          <Row gap={space.sm}>
            <p style={muted}>{`You skipped ${n(skipped, 'row')}. ${skipped === 1 ? 'It is' : 'They are'} not added.`}</p>
            <Button variant="ghost" wrap onClick={onUnskip}>
              Show skipped rows again
            </Button>
          </Row>
        </div>
      )}
    </Card>
  );
}

const FIX_FIELDS = ['fullName', 'phone', 'joinedOn'] as const;
const FIX_HINT: Record<(typeof FIX_FIELDS)[number], string> = {
  fullName: 'The member’s name',
  phone: '10 digits, like 98765 43210',
  joinedOn: 'Like 15/08/2026',
};

function FixRow({
  row,
  map,
  sheetRow,
  onFix,
  onSkip,
}: {
  row: ImportRow;
  map: ColumnMap;
  sheetRow: readonly unknown[];
  onFix: (row: ImportRow, fix: Record<number, string>) => void;
  onSkip: (row: ImportRow) => void;
}) {
  const fields = FIX_FIELDS.filter((f) => map[f] !== null);
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f, cellText(sheetRow[map[f]!])])));
  // A row whose only trouble is its branch is fixed by the branch picker above, not by typing.
  const onlyBranch = row.problems.length === 1 && (row.needsBranch || row.branchWaiting);
  return (
    <div
      style={{
        border: `1px solid ${color.border}`,
        borderRadius: radius.md,
        background: color.surfaceSunken,
        padding: `${space.md}px ${space.lg}px`,
        fontFamily: font.body,
        fontSize: 14,
        color: color.ink,
        minWidth: 0,
        overflowWrap: 'anywhere',
      }}
    >
      <div style={{ fontWeight: 700 }}>{`Row ${row.rowNumber} · ${row.name || '(no name)'}`}</div>
      {row.problems.map((p) => (
        <div key={p} style={{ color: color.criticalText, marginTop: 4 }}>
          {p}
        </div>
      ))}
      {!onlyBranch && fields.length > 0 && (
        <Grid min={180}>
          {fields.map((f) => (
            <TextField
              key={f}
              label={`${fieldLabel(f)}, row ${row.rowNumber}`}
              value={vals[f] ?? ''}
              hint={FIX_HINT[f]}
              inputMode={f === 'phone' ? 'tel' : 'text'}
              onChange={(v) => setVals((prev) => ({ ...prev, [f]: v }))}
            />
          ))}
        </Grid>
      )}
      <div style={{ marginTop: space.md }}>
        <Row gap={space.sm}>
          {!onlyBranch && fields.length > 0 && (
            <Button wrap onClick={() => onFix(row, Object.fromEntries(fields.map((f) => [map[f]!, vals[f] ?? ''])))}>
              Check again
            </Button>
          )}
          <Button variant="ghost" wrap onClick={() => onSkip(row)} ariaLabel={`Skip row ${row.rowNumber}`}>
            Skip this row
          </Button>
        </Row>
      </div>
    </div>
  );
}

/**
 * The end of an import: what went in (branch by branch when there are several), what was left out
 * on purpose, and what is waiting because something failed, with "Try again" for just those rows.
 */
/** R-1207 line 4: "Import finished" names at most this many members a line, then "and 5 more". */
const NAMES_SHOWN = 10;

export function DoneCard({
  result,
  multi,
  currentGymId,
  branchName,
  onDownload,
  onRetry,
  nextSheet,
  onNextSheet,
  onStartOver,
}: {
  result: Result;
  multi: boolean;
  currentGymId: string;
  branchName: (gymId: string) => string;
  onDownload: () => void;
  onRetry: () => void;
  nextSheet: string | null;
  onNextSheet: () => void;
  onStartOver: () => void;
}) {
  const added = result.branches.reduce((t, b) => t + b.added, 0);
  const updated = result.branches.reduce((t, b) => t + b.updated, 0);
  const waiting = result.skipped.filter((s) => s.waiting);
  const withTerms = result.branches.filter((b) => b.terms);
  const terms = withTerms.length
    ? withTerms.reduce(
        (t, b) => ({
          plans: t.plans + b.terms!.plans,
          memberships: t.memberships + b.terms!.memberships,
          payments: t.payments + b.terms!.payments,
          skipped: t.skipped + b.terms!.skipped,
        }),
        { plans: 0, memberships: 0, payments: 0, skipped: 0 },
      )
    : null;
  // Nobody new, only plans for members of the gym: "0 added, 0 skipped" reads as if nothing was saved.
  const problems = result.branches.some((b) => b.termsError || b.stopped || b.openError);
  const onlyPlans = added === 0 && updated === 0 && result.skipped.length === 0 && terms !== null && terms.memberships + terms.skipped > 0 && !problems;
  const otherLines = terms && result.otherBalance ? otherBalanceLines(result.otherBalance) : [];
  const named = (gymId: string) => branchName(gymId);
  // R-1207 line 4: with more than one branch each line starts with its branch, as the lines above do.
  const inBranch = (gymId: string) => (multi ? `${named(gymId)}: ` : '');
  const more = (count: number) => (count > NAMES_SHOWN ? t('and {n} more', { n: count - NAMES_SHOWN }) : null);
  const backWords = (back: readonly NamedMember[]) => {
    if (back.length === 1) return t('{name} was archived and is back on your Members list, because this file has a new plan for them.', { name: back[0]!.fullName });
    const names = [...back.slice(0, NAMES_SHOWN).map((m) => m.fullName), more(back.length)].filter(Boolean).join(', ');
    return t('{n} archived members are back on your Members list, because this file has new plans for them: {names}.', { n: back.length, names });
  };
  const intoOthers = multi && result.branches.some((b) => b.gymId !== currentGymId && b.gymId !== '' && b.added > 0);
  return (
    <Card>
      <SectionTitle>Import finished</SectionTitle>
      <p style={{ margin: 0, fontFamily: font.display, fontSize: 20, fontWeight: 700, color: color.ink }}>
        {onlyPlans
          ? terms!.memberships > 0
            ? t(terms!.payments > 0 ? 'Plans added: {plans}. Receipts added: {receipts}.' : 'Plans added: {plans}.', { plans: terms!.memberships, receipts: terms!.payments })
            : otherLines.length > 0 || result.otherBalance === null
              ? t('No new plans or payments were added.')
              : t('Everything in this file was here already.')
          : `${added} added, ${result.skipped.length} skipped`}
        {updated > 0 ? `, ${updated} filled in` : ''}
      </p>
      {multi &&
        result.branches.map((b) => (
          <p key={b.gymId} style={{ ...muted, marginTop: space.sm }}>
            {`${named(b.gymId)}: ${n(b.added, 'member')} added${b.updated > 0 ? `, ${b.updated} filled in` : ''}${b.terms && b.terms.memberships > 0 ? `, ${n(b.terms.memberships, 'plan')} with dates` : ''}.`}
          </p>
        ))}
      {terms && (terms.memberships > 0 || terms.skipped > 0) && (
        <p style={{ ...muted, marginTop: space.sm }}>
          {`${n(terms.memberships, 'plan')} with their dates · ${n(terms.payments, 'receipt')}${terms.plans > 0 ? ` · ${n(terms.plans, 'new plan name')} added to Plans` : ''}${terms.skipped > 0 ? ` · ${terms.skipped} already here, not added again` : ''}.`}
        </p>
      )}
      {otherLines.map((l) => (
        <p key={l.id} data-testid={`done-${l.id}`} style={{ ...muted, marginTop: space.sm, color: color.ink }}>
          {t(l.text, { n: l.n })}
        </p>
      ))}
      {result.branches.map((b) =>
        b.back?.length ? (
          <p key={`back-${b.gymId}`} data-testid="import-back" style={{ ...muted, marginTop: space.sm, overflowWrap: 'anywhere' }}>
            {`${inBranch(b.gymId)}${backWords(b.back)}`}
          </p>
        ) : null,
      )}
      {result.branches.map((b) =>
        b.stillArchived?.length ? (
          <div key={`still-${b.gymId}`} data-testid="import-still-archived" style={{ marginTop: space.md, overflowWrap: 'anywhere' }}>
            <ErrorBanner>
              {b.stillArchived.slice(0, NAMES_SHOWN).map((m, i) => (
                <div key={m.id}>
                  {`${i === 0 ? inBranch(b.gymId) : ''}${t('The plan is saved, but {name} is still archived. Open their page and tap “Restore member”.', { name: m.fullName })}`}
                </div>
              ))}
              {b.stillArchived.length > NAMES_SHOWN && <div>{more(b.stillArchived.length)}</div>}
            </ErrorBanner>
          </div>
        ) : null,
      )}
      {result.branches
        .filter((b) => b.termsError)
        .map((b) => (
          <div key={`terms-${b.gymId}`} style={{ marginTop: space.md }}>
            <ErrorBanner>
              {/* The gym's space is full: undoing and importing again helps only after MettleUp adds space. */}
              {saysGymFull(b.termsError)
                ? multi
                  ? `${named(b.gymId)}: members are saved, but not all their plans and payments, because your gym’s space on MettleUp is full. Write to contact@mettleup.fit. After we add space, open that branch and tap “Undo this import” on this page, then import the same file again.`
                  : 'Members are saved, but not all their plans and payments, because your gym’s space on MettleUp is full. Write to contact@mettleup.fit. After we add space, tap “Undo this import”, then import the same file again.' // member-words
                : multi
                  ? `${named(b.gymId)}: members are saved, but not all their plans and payments. ${b.termsError} Open that branch and tap “Undo this import” on this page. Then import the same file again, so every payment comes in only once.`
                  : `Members are saved, but not all their plans and payments. ${b.termsError} Tap “Undo this import” below. Then import the same file again, so every payment comes in only once.`}
            </ErrorBanner>
          </div>
        ))}
      {result.termsForStaff && (
        <p style={{ ...muted, marginTop: space.sm }}>
          Only the owner can add the plans and payments in this file. Ask the owner to import the same file. Members already added are skipped.
        </p>
      )}
      {result.branches
        .filter((b) => saysGymFull(b.stopped) && !b.openError)
        .map((b) => (
          <div key={`space-${b.gymId}`} style={{ marginTop: space.md }}>
            <ErrorBanner>{`${multi ? `${named(b.gymId)}: ` : ''}${b.stopped}`}</ErrorBanner>
          </div>
        ))}
      {result.branches
        .filter((b) => b.stopped && !saysGymFull(b.stopped) && !b.openError)
        .map((b) => (
          <div key={`stopped-${b.gymId}`} style={{ marginTop: space.md }}>
            <ErrorBanner>
              {`Saving stopped halfway${multi ? ` in ${named(b.gymId)}` : ''}: ${b.stopped} `}
              {b.added > 0
                ? `${b.added === 1 ? '1 member was' : `${b.added} members were`} saved (up to row ${b.lastSavedRow}). The rest may not be saved. `
                : 'No new members were saved. '}
              When the internet is back, tap “Try again” below, or import the same file again. Members already added are skipped, so nobody is added twice.
            </ErrorBanner>
          </div>
        ))}
      {result.branches
        .filter((b) => b.openError)
        .map((b) => (
          <div key={`open-${b.gymId}`} style={{ marginTop: space.md }}>
            <ErrorBanner>{`${named(b.gymId)} could not be opened: ${b.openError} Its rows are waiting below. Tap “Try again”.`}</ErrorBanner>
          </div>
        ))}
      {intoOthers && (
        <p style={{ ...muted, marginTop: space.sm }}>
          Each branch has its own “Past imports” list on this page. To undo what went into another branch, switch to that branch and open this page there.
        </p>
      )}
      {waiting.length > 0 && (
        <div style={{ marginTop: space.lg }}>
          <SectionTitle>Rows to check</SectionTitle>
          <p style={muted}>{`${n(waiting.length, 'row')} ${waiting.length === 1 ? 'is' : 'are'} not saved yet. Tap “Try again” to send just ${waiting.length === 1 ? 'this row' : 'these rows'}.`}</p>
          <div style={{ display: 'grid', gap: space.xs, marginTop: space.sm }}>
            {waiting.slice(0, CHECK_ROWS).map((s: SkippedRow) => (
              <div key={s.row.rowNumber} style={{ ...muted, color: color.ink, overflowWrap: 'anywhere' }}>
                {`Row ${s.row.rowNumber} · ${s.row.draft?.fullName || s.row.name || '(no name)'}: ${s.reason}`}
              </div>
            ))}
          </div>
          {waiting.length > CHECK_ROWS && <p style={{ ...muted, marginTop: space.sm }}>{`And ${waiting.length - CHECK_ROWS} more.`}</p>}
          <div style={{ marginTop: space.md }}>
            <Button wrap onClick={onRetry}>
              Try again
            </Button>
          </div>
        </div>
      )}
      {result.skipped.length > 0 && (
        <p style={{ ...muted, marginTop: space.sm }}>
          Download the skipped rows and fix them in Excel. The reason is in the first column. Then import that file.
        </p>
      )}
      <Row gap={space.sm}>
        <div style={{ marginTop: space.lg }}>
          <Button wrap onClick={() => navigate('/members')}>
            Open members
          </Button>
        </div>
        {result.skipped.length > 0 && (
          <div style={{ marginTop: space.lg }}>
            <Button variant="ghost" wrap onClick={onDownload}>
              {`Download ${n(result.skipped.length, 'skipped row')}`}
            </Button>
          </div>
        )}
        {nextSheet !== null && (
          <div style={{ marginTop: space.lg }}>
            <Button variant="ghost" wrap onClick={onNextSheet}>
              {`Import the next sheet: “${nextSheet.slice(0, 30)}”`}
            </Button>
          </div>
        )}
        <div style={{ marginTop: space.lg }}>
          <Button variant="ghost" wrap onClick={onStartOver}>
            Import another file
          </Button>
        </div>
      </Row>
    </Card>
  );
}

/** "Row 25" / "Rows 25, 26 and 3 more". PURE. */
function rowsWord(nums: readonly number[]): string {
  if (nums.length === 1) return `Row ${nums[0]}`;
  const more = nums.length > 8 ? ` and ${nums.length - 8} more` : '';
  return `Rows ${nums.slice(0, 8).join(', ')}${more}`;
}

const muted: CSSProperties = {
  margin: 0,
  fontFamily: font.body,
  fontSize: 14,
  color: color.inkSecondary,
};

const list: CSSProperties = {
  margin: `0 0 ${space.lg}px`,
  paddingLeft: 20,
  display: 'grid',
  gap: space.sm,
  fontFamily: font.body,
  fontSize: 14,
  color: color.inkSecondary,
};

const NO_MONEY: ImportMoneyPreview = { receipts: 0, paidP: 0, markedPaidP: 0, askMembers: 0, duesP: 0, duesMembers: 0, bookedP: 0, owing: [], plans: [] };

/**
 * Data migration (15 Oct 2026): before importing, what the plans in the sheet become - so the owner
 * sees their members will arrive WITH their plans, end dates and payments, not as bare names.
 *
 * R-1065: and what they will owe. Every amount is what this import will really save (U-A10), and a price
 * with nothing about paying is asked about here, once, instead of becoming a due nobody saw.
 */
function TermsLine({
  rows,
  owner,
  shown,
  ready,
  answer,
  onAnswer,
  notOpened,
  plans,
  failed,
  branchOf,
}: {
  rows: readonly ImportRow[];
  owner: boolean;
  shown: MoneyShown | null;
  /** False while the amounts are worked out again. */
  ready: boolean;
  answer: PriceOnlyAnswer;
  onAnswer: (a: PriceOnlyAnswer) => void;
  notOpened: readonly string[];
  /** The plans this file will make, with their lengths; null while they are worked out. */
  plans: readonly PreviewPlan[] | null;
  failed: boolean;
  branchOf: (gymId: string) => string;
}) {
  // C7-37: every payment row counts, repeats of a member included.
  const { members: count, names } = termsPreview(rows);
  const money = shown?.money ?? null;
  const unknown = shown !== null && money === null;
  const other: readonly ImportOtherBalance[] = money?.otherBalance ?? [];
  // The amounts could not be worked out: the question is still asked, counted from the rows themselves.
  const ask = useMemo(
    () =>
      money
        ? money.askMembers
        : unknown
          ? new Set(settlePriceOnly(termItems(rows, answer)).filter((i) => i.term.priceOnly).map((i) => i.phone)).size
          : 0,
    [money, unknown, rows, answer],
  );
  if (count === 0) return null;
  if (!owner) {
    return (
      <Card>
        <SectionTitle>Plans and payments</SectionTitle>
        <p style={moneyLine}>
          {`${count === 1 ? '1 member has' : `${count} members have`} a plan in this file. Only the owner can add plans and payments. Members are added now. Plans are added when the owner imports the same file.`}
        </p>
      </Card>
    );
  }
  const question = `${ask === 1 ? '1 member has' : `${ask} members have`} a price but nothing paid in your file. ${ask === 1 ? 'Has this member paid?' : 'Have they paid?'}`;
  return (
    <Card>
      <SectionTitle>Plans and payments</SectionTitle>
      <p style={moneyLine}>
        {`${count === 1 ? '1 member comes' : `${count} members come`} with their plan and its dates (${countOf(names, 'plan name')}). Expiry reminders work for them from day one.`}
      </p>
      <NewPlans plans={plans} failed={failed} branchOf={branchOf} />
      {ask > 0 && (
        <div data-testid="r1065-question" style={{ marginTop: space.lg, maxWidth: 560 }}>
          <p style={{ ...moneyLine, fontWeight: 700 }}>{question}</p>
          <ChoiceTiles
            label={question}
            testIdPrefix="r1065-paid-"
            value={answer}
            onChange={(v) => onAnswer(v === 'paid' ? 'paid' : 'owe')}
            min={200}
            options={
              ask === 1
                ? [{ value: 'paid', label: 'Yes, paid' }, { value: 'owe', label: 'No, still owes' }]
                : [{ value: 'paid', label: 'Yes, they have paid' }, { value: 'owe', label: 'No, they still owe' }]
            }
          />
          {answer === 'owe' && (
            <p style={{ ...muted, marginTop: space.sm }}>{`Plans that ended more than ${OWED_AFTER_END_DAYS} days ago are not counted as owed.`}</p>
          )}
        </div>
      )}
      <div role="status" aria-live="polite" aria-busy={!ready} data-testid="r1065-money" style={{ marginTop: space.lg, display: 'grid', gap: space.xs, opacity: ready ? 1 : 0.6 }}>
        {!ready && !money && <p style={muted}>Adding up the money. The Add button works once this is done.</p>}
        {ready && unknown && <p style={muted}>We couldn’t add up the money and dues in this file before the import. Each receipt is still checked when it is added.</p>}
        {money && (
          <>
            {money.paidP > 0 && <p style={moneyLine}>{`Paid in your file: ${formatINR(money.paidP)}.`}</p>}
            {money.markedPaidP > 0 && <p style={moneyLine}>{`Marked paid by your answer: ${formatINR(money.markedPaidP)}.`}</p>}
            {money.duesP > 0 ? (
              <p style={{ ...moneyLine, fontWeight: 700 }}>
                {`This import adds ${formatINR(money.duesP)} in dues for ${money.duesMembers === 1 ? '1 member' : `${money.duesMembers} members`}.`}
              </p>
            ) : (
              ask > 0 && <p style={{ ...moneyLine, fontWeight: 700 }}>This import adds no dues.</p>
            )}
            {money.bookedP > 0 && <p style={moneyLine}>{`Booked, not started: ${formatINR(money.bookedP)}.`}</p>}
          </>
        )}
        {notOpened.map((name) => (
          <p key={name} style={{ ...muted, color: color.warning }}>{`Not counted: ${name} could not be opened.`}</p>
        ))}
      </div>
      {money && money.owing.length > 0 && <SeeWho id="r1065" rows={owingRows(money.owing)} />}
      {other.length > 0 && (
        <div data-testid="other-balance" style={{ marginTop: space.lg, display: 'grid', gap: space.xs, opacity: ready ? 1 : 0.6 }}>
          {otherBalanceLines(otherBalanceMembers(other)).map((l) => (
            <p key={l.id} data-testid={l.id} style={moneyLine}>{l.text.replace('{n}', String(l.n))}</p>
          ))}
          <SeeWho
            id="other-balance"
            rows={other.map((o) => ({ name: o.name, under: `${o.plan} · In this file: ${formatINR(o.fileP)} · In MettleUp: ${formatINR(o.nowP)}` }))}
          />
        </div>
      )}
    </Card>
  );
}

const moneyLine: CSSProperties = { margin: 0, fontFamily: font.body, fontSize: 14, color: color.ink };

interface WhoRow {
  name: string;
  under: string;
  amountP?: number;
}

/** Who owes: the plans that have started first, then the booked ones. PURE. */
function owingRows(owing: readonly ImportOwing[]): WhoRow[] {
  return [...owing.filter((o) => !o.booked), ...owing.filter((o) => o.booked)].map((o) => ({
    name: o.name,
    under: o.booked ? `${o.plan} · Booked, not started` : o.plan,
    amountP: o.amountP,
  }));
}

/** R-1065: the names behind a line, folded. Every name can be read before Add. */
function SeeWho({ id, rows: inOrder }: { id: string; rows: readonly WhoRow[] }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const rows = all ? inOrder : inOrder.slice(0, SHOW_OWING);
  return (
    <div style={{ marginTop: space.sm, maxWidth: 560 }}>
      <Button variant="ghost" data-testid={`see-who-${id}`} onClick={() => setOpen(!open)}>
        {open ? 'Hide who' : 'See who'}
      </Button>
      {open && (
        <ul data-testid={`who-${id}`} style={{ listStyle: 'none', margin: `${space.sm}px 0 0`, padding: 0 }}>
          {rows.map((o, i) => (
            <li key={i} style={{ borderTop: `1px solid ${color.border}`, padding: `${space.sm}px 0`, display: 'flex', gap: space.md, alignItems: 'baseline', fontFamily: font.body, fontSize: 14, color: color.ink }}>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                {o.name}
                <span style={{ display: 'block', fontSize: 13, color: color.inkSecondary }}>{o.under}</span>
              </span>
              {o.amountP !== undefined && <span style={{ fontFamily: font.mono }}>{formatINR(o.amountP)}</span>}
            </li>
          ))}
        </ul>
      )}
      {open && !all && inOrder.length > rows.length && (
        <Button variant="ghost" data-testid={`show-all-${id}`} onClick={() => setAll(true)}>{`Show all ${inOrder.length}`}</Button>
      )}
    </div>
  );
}

/**
 * desk-day-fixes (R-842, his pick 2 Dec 2026: "show each plan name with the length read in the preview"): each plan the
 * file will make, with its length, before the owner adds the list. Nothing while it is worked out, or with no new plan.
 */
export function NewPlans({
  plans,
  failed,
  branchOf,
}: {
  plans: readonly PreviewPlan[] | null;
  failed: boolean;
  branchOf: (gymId: string) => string;
}) {
  const line: CSSProperties = { margin: `${space.sm}px 0 0`, fontSize: 14, color: color.ink };
  const quiet: CSSProperties = { ...line, color: color.inkSecondary };
  if (failed) {
    return (
      <p role="status" data-testid="import-new-plans-failed" style={quiet}>
        {t('We could not read the length of the new plans. After the import, open the Plans page and correct any length that is wrong.')}
      </p>
    );
  }
  if (!plans || plans.length === 0) return null;
  const more = plans.length - SHOW_PLANS;
  return (
    <div data-testid="import-new-plans" style={{ marginTop: space.md }}>
      <p style={line}>{t('New plans from this file:')}</p>
      {plans.slice(0, SHOW_PLANS).map((p, i) => (
        <p key={i} data-testid="import-new-plan" style={{ ...line, overflowWrap: 'anywhere' }}>
          {newPlanLine(p, p.gymId === null ? null : branchOf(p.gymId))}
        </p>
      ))}
      {more > 0 && <p style={line}>{t('and {n} more', { n: more })}</p>}
      {/* "Imported plan" does not stand in the file, so its name cannot be corrected there. */}
      {plans.some((p) => p.name !== IMPORTED_PLAN_NAME) && (
        <p style={quiet}>{t('If a length is wrong, correct the plan name in your file, then tap “Choose another file”.')}</p>
      )}
    </div>
  );
}

function newPlanLine(p: PreviewPlan, branch: string | null): string {
  const length = durationLabel(p.unit, p.count);
  if (p.name === IMPORTED_PLAN_NAME) {
    return branch === null
      ? t('Rows with no plan name get the plan “Imported plan”: {length}', { length })
      : t('{branch}, rows with no plan name get the plan “Imported plan”: {length}', { branch, length });
  }
  return branch === null ? `${p.name}: ${length}` : `${branch}, ${p.name}: ${length}`;
}

/**
 * "Undo this import" (16 Oct 2026): every import still in the gym, newest first, each with one
 * undo. Owner only (the server refuses the front desk). Two steps: the button shows what goes and
 * what stays, then "Yes, undo it". What the gym used since the import always stays.
 */
function PastImports() {
  const { snapshot, undoImport } = useCrm();
  const { session } = useAuth();
  const key = session?.online ? session.ownerKey : null;
  // R-1367: the members the server knows as users of the app, measured and so on (0220). A gym on this device only has none.
  const [inUse, setInUse] = useState<ReadonlySet<string>>(new Set());
  const list = useMemo(() => (snapshot ? pastImports(snapshot, inUse) : []), [snapshot, inUse]);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const ask = asking && snapshot ? planUndo(snapshot, asking, inUse) : null;
  if (list.length === 0 && !done) return null;

  /** First who is in use, then the question: without the answer an undo could remove somebody who uses the app. */
  const start = async (importId: string) => {
    setDone(null);
    setFailed(null);
    if (!key) return setAsking(importId);
    setBusy(true);
    try {
      const now = await peopleInUse(key);
      setInUse(now);
      const plan = snapshot ? planUndo(snapshot, importId, now) : null;
      // The gym uses all that is left of it: say so, for the import leaves this list now.
      if (plan && undoCount(plan) === 0) setDone(`Nothing was removed.${keptWords(plan.kept)}`);
      else setAsking(importId);
    } catch (e) {
      console.warn('[ForgeErr] who is in use', e);
      setFailed(CANNOT_SEE_WORDS);
    } finally {
      setBusy(false);
    }
  };

  const run = async (importId: string) => {
    setBusy(true);
    setFailed(null);
    // Asked again: somebody can have joined the app while the question was open.
    let used = inUse;
    try {
      if (key) used = await peopleInUse(key);
      setInUse(used);
    } catch (e) {
      console.warn('[ForgeErr] who is in use', e);
      setFailed(CANNOT_SEE_WORDS);
      setAsking(null);
      setBusy(false);
      return;
    }
    try {
      const r = await undoImport(importId, used);
      setDone(undoneWords(r));
      setAsking(null);
    } catch (e) {
      console.warn('[ForgeErr] undo import', e);
      setFailed(
        'The import was not fully undone. Check the internet and tap Undo again. What is already removed stays removed.',
      );
    } finally {
      setBusy(false);
    }
  };

  const when = (at: number | null) =>
    at == null ? 'Earlier import' : new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  return (
    <Card style={{ marginTop: space.lg }}>
      <SectionTitle>Past imports</SectionTitle>
      {done && (
        <p role="status" aria-live="polite" style={{ ...muted, color: color.ink, fontWeight: 700 }}>
          {done}
        </p>
      )}
      {failed && <ErrorBanner>{failed}</ErrorBanner>}
      {list.map((imp) => (
        <div key={imp.importId} style={{ padding: `${space.sm}px 0`, borderTop: `1px solid ${color.border}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, color: color.ink }}>{when(imp.at)}</div>
              <div style={muted}>
                {`${n(imp.members, 'member')} · ${n(imp.memberships, 'plan')} with dates · ${n(imp.payments, 'receipt')}`}
              </div>
            </div>
            {asking !== imp.importId && (
              <Button variant="ghost" tone="danger" disabled={busy} onClick={() => void start(imp.importId)} ariaLabel={`Undo the import of ${when(imp.at)}`}>
                Undo this import
              </Button>
            )}
          </div>
          {asking === imp.importId && ask && (
            <div style={{ marginTop: space.sm, display: 'grid', gap: space.md }}>
              <p style={{ ...muted, color: color.ink }}>
                {removesWords(ask.members.length, ask.memberships.length, ask.payments.length, ask.plans.length)}
                {keptWords(ask.kept)}
                {pricesWords(snapshot && asking ? pricesThatGoBack(snapshot, ask, asking) : 0)}
                {' Nothing you added yourself is removed. If the file filled in empty details of members you already had, those details stay.'}
              </p>
              <Row gap={space.sm}>
                <Button tone="danger" disabled={busy} onClick={() => run(imp.importId)}>
                  {busy ? 'Undoing…' : 'Yes, undo it'}
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setAsking(null)}>
                  Keep it
                </Button>
              </Row>
            </div>
          )}
        </div>
      ))}
    </Card>
  );
}

const CANNOT_SEE_WORDS = 'We could not see which members use the MettleUp app, so nothing was removed. Check the internet, then tap “Undo this import” again.';

/** "3 members, 2 plans with dates and 1 receipt": only what there is, never "0 receipts". PURE. */
function partsWords(members: number, memberships: number, payments: number, plans: number): string {
  const parts: string[] = [];
  if (members > 0) parts.push(n(members, 'member'));
  if (memberships > 0) parts.push(`${n(memberships, 'plan')} with dates`);
  if (payments > 0) parts.push(n(payments, 'receipt'));
  if (plans > 0) parts.push(n(plans, 'plan name'));
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The question before the undo. A file that only changed members or prices added nothing: then no list. PURE. */
function removesWords(members: number, memberships: number, payments: number, plans: number): string {
  const parts = partsWords(members, memberships, payments, plans);
  if (parts === '') return 'This takes back what this file changed.';
  return `This removes what this file added: ${parts}${plans > 0 ? ' from Plans' : ''}.`;
}

/** What the undo did. A first try whose answer was lost did it all already: then nothing is left to count. PURE. */
function undoneWords(r: UndoImportResult): string {
  const counts = r.members + r.memberships + r.payments + r.plans === 0 ? 'Import undone.' : `Import undone: ${partsWords(r.members, r.memberships, r.payments, r.plans)} removed.`;
  const prices = r.prices === 0 ? '' : r.prices === 1 ? ' 1 plan has the price from before this file again.' : ` ${r.prices} plans have the price from before this file again.`;
  return `${counts}${prices}${keptWords(r.kept)}`;
}

/** " 1 plan gets back the price from before this file." PURE. */
function pricesWords(count: number): string {
  if (count === 0) return '';
  return count === 1 ? ' 1 plan gets back the price from before this file.' : ` ${count} plans get back the price from before this file.`;
}

/** " 2 members, 1 plan with dates stay, with their receipts, because the gym or the member uses them." PURE. */
function keptWords(kept: { members: number; memberships: number; plans: number }): string {
  const parts: string[] = [];
  if (kept.members > 0) parts.push(n(kept.members, 'member'));
  if (kept.memberships > 0) parts.push(`${n(kept.memberships, 'plan')} with dates`);
  if (kept.plans > 0) parts.push(n(kept.plans, 'plan name'));
  if (parts.length === 0) return '';
  const one = kept.members + kept.memberships + kept.plans === 1;
  return ` ${parts.join(', ')} ${one ? 'stays' : 'stay'}, with their receipts, because the gym or the member uses them (for example the MettleUp app, a check-in, a payment at the desk, a trainer or a diet plan).`;
}

/** "1 member", "3 members". PURE. */
function n(count: number, word: string): string {
  return `${count} ${count === 1 ? word : `${word}s`}`;
}

/** Rows with anything in them (the Sheet picker's count). PURE. */
function filledRows(rows: readonly (readonly Cell[])[]): number {
  return rows.filter((r) => r.some((c) => cellText(c) !== '')).length;
}
