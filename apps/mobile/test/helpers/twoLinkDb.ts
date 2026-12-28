/**
 * R-1407: a REAL database FILE with more than one link, as on a phone (realDb.ts has one link in memory, so it can never
 * show "database is locked"). `withExclusiveTransactionAsync` does what expo-sqlite 56 does: its own link, a plain BEGIN,
 * no wait time. Foreign keys are ON on that link too, which is stricter than the phone. Install it with `bootRealApp({ db: twoLinks as unknown as RealDb })`.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

type Bind = string | number | boolean | null | undefined | Uint8Array;

function values(params: unknown[]): SQLInputValue[] {
  const list = params.length === 1 && Array.isArray(params[0]) ? (params[0] as unknown[]) : params;
  return (list as Bind[]).map((v) => (v === undefined || v === null ? null : typeof v === 'boolean' ? Number(v) : v));
}

class Link {
  readonly raw: DatabaseSync;
  /** Called once after the first read or change on this link that went through. */
  afterFirstStep: (() => void) | null = null;

  constructor(readonly file: string) {
    this.raw = new DatabaseSync(file);
  }
  async execAsync(sql: string): Promise<void> {
    this.raw.exec(sql);
  }
  async runAsync(sql: string, ...params: unknown[]): Promise<{ changes: number; lastInsertRowId: number }> {
    const r = this.raw.prepare(sql).run(...values(params));
    this.step();
    return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
  }
  async getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]> {
    const rows = this.raw.prepare(sql).all(...values(params)) as T[];
    this.step();
    return rows;
  }
  async getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null> {
    return (await this.getAllAsync<T>(sql, ...params))[0] ?? null;
  }
  private step(): void {
    const then = this.afterFirstStep;
    this.afterFirstStep = null;
    then?.();
  }
}

export class TwoLinkDb extends Link {
  private readonly dir: string;
  private readonly others: DatabaseSync[] = [];
  /** Runs right after the first step of the next big save, for example between its first read and its first change. */
  between: (() => void) | null = null;
  bigSaves = 0;

  constructor() {
    const dir = mkdtempSync(join(tmpdir(), 'mettleup-links-'));
    super(join(dir, 'app.db'));
    this.dir = dir;
  }

  async withTransactionAsync(task: () => Promise<void>): Promise<void> {
    this.raw.exec('BEGIN');
    try {
      await task();
      this.raw.exec('COMMIT');
    } catch (e) {
      this.raw.exec('ROLLBACK');
      throw e;
    }
  }

  async withExclusiveTransactionAsync(task: (tx: Link) => Promise<void>): Promise<void> {
    this.bigSaves++;
    const tx = new Link(this.file);
    tx.raw.exec('PRAGMA foreign_keys = ON');
    tx.afterFirstStep = this.between;
    this.between = null;
    try {
      tx.raw.exec('BEGIN');
      await task(tx);
      tx.raw.exec('COMMIT');
    } catch (e) {
      tx.raw.exec('ROLLBACK');
      throw e;
    } finally {
      tx.raw.close();
    }
  }

  /** One more link that no test helper touches: another save of the app. */
  other(): DatabaseSync {
    const d = new DatabaseSync(this.file);
    this.others.push(d);
    return d;
  }

  one<T>(sql: string): T | undefined {
    return this.raw.prepare(sql).get() as T | undefined;
  }

  async closeAsync(): Promise<void> {
    for (const d of this.others) if (d.isOpen) d.close();
    if (this.raw.isOpen) this.raw.close();
    rmSync(this.dir, { recursive: true, force: true });
  }
}
