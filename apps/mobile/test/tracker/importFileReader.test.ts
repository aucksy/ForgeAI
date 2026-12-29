/**
 * R-1158: spreadsheets (.xlsx) are read by ONE library in the app and the gym panel, in a version that has the repairs of
 * 0.19.3 and 0.20.2. The panel had them and the app did not, so this holds both, and the lock file that builds use.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';

import { parseHevyBase64 } from '@/tracker/services/hevyImport';

const root = join(__dirname, '../../../..');
const json = (p: string): Record<string, unknown> => JSON.parse(readFileSync(join(root, p), 'utf8')) as Record<string, unknown>;

/** [0, 20, 3] as one number that can be compared. */
const size = (v: string): number => v.split('.').reduce((n, x) => n * 1000 + Number(x), 0);

describe('the library that reads spreadsheets', () => {
  it('is the same in the app and the panel', () => {
    const of = (p: string) => (json(p).dependencies as Record<string, string>).xlsx;
    expect(of('apps/mobile/package.json')).toBe(of('apps/dashboard/package.json'));
  });

  it('stands one time in the lock file, at 0.20.2 or newer', () => {
    const all = Object.entries(json('package-lock.json').packages as Record<string, { version?: string }>).filter(([k]) => k.endsWith('node_modules/xlsx'));
    expect(all.map(([k]) => k)).toEqual(['node_modules/xlsx']);
    expect(size(all[0]![1].version!)).toBeGreaterThanOrEqual(size('0.20.2'));
  });
});

describe('the import reads the same workouts from each kind of file (plan import-file-reader, scenario "A member imports a spreadsheet")', () => {
  const csv = readFileSync(join(__dirname, '../../qa/fixtures/qa-r952.csv'), 'utf8');
  const want = parseHevyBase64(Buffer.from(csv, 'utf8').toString('base64'));
  /** The cells of the .csv as a spreadsheet: numbers as numbers, all else as text. */
  const book = (type: 'xlsx' | 'biff8'): string => {
    const cells = csv.trim().split(/\r?\n/).map((l) => [...l.matchAll(/(?:^|,)(?:"([^"]*)"|([^,]*))/g)].map((m) => m[1] ?? (m[2] === '' ? null : /^-?[\d.]+$/.test(m[2]!) ? Number(m[2]) : m[2]!)));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cells), 'workouts');
    return XLSX.write(wb, { type: 'base64', bookType: type }) as string;
  };

  it('the .csv has workouts, so the cases below compare something', () => {
    expect(want.workouts.length).toBeGreaterThan(1);
  });

  it('.xlsx and .xls', () => {
    expect(parseHevyBase64(book('xlsx')).workouts).toEqual(want.workouts);
    expect(parseHevyBase64(book('biff8')).workouts).toEqual(want.workouts);
  });

  it('text in UTF-16, as a spreadsheet program can save it', () => {
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(csv, 'utf16le')]).toString('base64');
    expect(parseHevyBase64(utf16).workouts).toHaveLength(want.workouts.length);
  });

  it('a wrong file says why: a list of other things, and a broken spreadsheet', () => {
    const b64 = (t: string): string => Buffer.from(t, 'utf8').toString('base64');
    expect(() => parseHevyBase64(b64('name,phone\nAsha,1\n'))).toThrow(/look like a Hevy export/);
    expect(() => parseHevyBase64(b64('PK\u0003\u0004 this is no spreadsheet'))).toThrow(/Could not read that file|look like a Hevy export|no rows to import/);
  });
});
