// R-1416 (audit C-24): two things of this Worker could stop with only a hidden log line: the 10-minute payment check (pay.js), and the AI
// when its money for the month is used up (help.js, assist.js). This file writes them down; HQ reads them (deploy/hq/panelWatch.js).
//
// Kept in the table assist_usage (D1 forgeai-web, migrations/0015) beside its month rows, as aiService.js does (those rows are read by
// their exact name, so nothing here counts as AI use):
//   month 'job:pay'                 calls = checks ever, failed = failed checks in a row, tokens_in = when the first of them failed,
//                                   tokens_out = when the last good check ended (ms)
//   month 'limit:<part>:<YYYY-MM>'  part = help | trial; calls = questions that got no AI answer, tokens_in / tokens_out = the first / last
// No name, no gym, no question. Nothing here throws.

const quiet = (e) => console.warn('[job-watch] not written', e instanceof Error ? e.name : 'error');

/** How one 10-minute payment check ended. One write for each check. */
export async function notePayCheck(db, ok, now = Date.now()) {
  if (!db) return;
  try {
    await db
      .prepare(
        "INSERT INTO assist_usage (month, calls, failed, tokens_in, tokens_out) VALUES ('job:pay', 1, ?1, ?2, ?3) " +
          'ON CONFLICT(month) DO UPDATE SET calls = calls + 1, ' +
          'tokens_in = CASE WHEN ?1 = 1 AND failed = 0 THEN ?2 ELSE tokens_in END, ' +
          'tokens_out = CASE WHEN ?1 = 0 THEN ?3 ELSE tokens_out END, ' +
          'failed = CASE WHEN ?1 = 0 THEN 0 ELSE failed + 1 END',
      )
      .bind(ok ? 0 : 1, ok ? 0 : now, ok ? now : 0)
      .run();
  } catch (e) {
    quiet(e);
  }
}

/** A question passed the limit again (it was raised): the line in HQ goes. Writes only when there is a row. */
export async function clearLimit(db, part, month) {
  if (!db) return;
  try {
    await db.prepare('DELETE FROM assist_usage WHERE month = ?').bind(`limit:${part}:${month}`).run();
  } catch (e) {
    quiet(e);
  }
}

/** A question got no AI answer, because the money of this month is used up. `part`: 'help' | 'trial'. */
export async function noteLimit(db, part, month, now = Date.now()) {
  if (!db) return;
  try {
    await db
      .prepare(
        'INSERT INTO assist_usage (month, calls, tokens_in, tokens_out) VALUES (?1, 1, ?2, ?2) ' +
          'ON CONFLICT(month) DO UPDATE SET calls = calls + 1, tokens_out = ?2',
      )
      .bind(`limit:${part}:${month}`, now)
      .run();
  } catch (e) {
    quiet(e);
  }
}
