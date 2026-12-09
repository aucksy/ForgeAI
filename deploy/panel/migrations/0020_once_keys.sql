-- NOT APPLIED LIVE YET (R-946 slice 1, 9 Dec 2026). Waits for the owner's yes with the other R-944/R-945/R-946 live steps.
-- Cloudflare D1 `forgeai-web` (our web server's own small database), NOT the gym server. Re-runnable.
-- Apply with: npx wrangler d1 execute forgeai-web --remote --file migrations/0020_once_keys.sql   (from deploy/panel)
-- Deploy order (docs/designs/R-946.md): this file first, then supabase 0139, then the Workers, then the apps.
--
-- A retry after a lost answer, or a double tap, never saves twice (family D-09). One row per write that carried a
-- once-only id: which write (scope), gym, who (actor), the id, 'running' while the first try runs, 'done' with a SMALL
-- answer (ids, status and numbers only; never names or message text). Only successes stay: a refusal or an error
-- deletes the row. Kept 2 days (the nightly clean-up in worker.js, once.js deleteOldOnceKeys).
-- The Workers work without this file: withOnce (once.js) treats a missing table as "store down".
CREATE TABLE IF NOT EXISTS once_keys (
  scope  TEXT NOT NULL,
  gym_id TEXT NOT NULL,
  actor  TEXT NOT NULL,
  key    TEXT NOT NULL,
  state  TEXT NOT NULL DEFAULT 'running',
  answer TEXT,
  at     TEXT NOT NULL,
  PRIMARY KEY (scope, gym_id, actor, key)
);
CREATE INDEX IF NOT EXISTS once_keys_at ON once_keys (at);
