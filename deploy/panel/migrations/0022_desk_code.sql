-- NOT APPLIED LIVE YET (R-1403, 28 Dec 2026). Waits for the owner's yes for the live step.
-- Cloudflare D1 `forgeai-web`. Goes live BEFORE the panel that uses it. Run it once: SQLite has no "ADD COLUMN IF NOT EXISTS".
-- Apply with: npx wrangler d1 execute forgeai-web --remote --file migrations/0022_desk_code.sql   (from deploy/panel)
--
-- The front desk types the code while WhatsApp is down (openspec/changes/desk-types-the-code).
--   phone_inbound.page      the page of the app where the try began (join, signin, backup, find); null = an app that does not say it.
--   phone_inbound.desk_gym  the gym whose desk confirmed this try; null = verified with WhatsApp. Such a row is no message from
--                           WhatsApp, so the watch (whatsappStatus.js) leaves it out. Goes with the row after 2 days.
--   desk_door               one row: when WhatsApp was last seen down. No person in it.
--   desk_tries              one row for each wrong try of a gym: gym and time, never a number or a code. 1 day.
ALTER TABLE phone_inbound ADD COLUMN desk_gym TEXT;
ALTER TABLE phone_inbound ADD COLUMN page TEXT;
CREATE TABLE IF NOT EXISTS desk_door (
  id      INTEGER PRIMARY KEY CHECK (id = 1),
  down_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS desk_tries (
  gym_id TEXT NOT NULL,
  at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS desk_tries_gym ON desk_tries (gym_id, at);
