-- NOT APPLIED LIVE YET (R-945 part 2, 9 Dec 2026). Waits for the owner's yes with the other R-944/R-945 live steps.
-- Cloudflare D1 `forgeai-web` (our web server's own small database), NOT the gym server. Apply ONCE (SQLite has no
-- "ADD COLUMN IF NOT EXISTS": a second run stops at the first line and changes nothing).
-- Apply with: npx wrangler d1 execute forgeai-web --remote --file migrations/0019_feed_marks.sql   (from deploy/panel)
--
-- The HQ Worker's every-minute pay feed (deploy/hq/payFeed.js) looked only at the last 15 minutes, so a fee request
-- or an online payment made while the gym server was down for longer never reached the member or the gym. Each
-- request now carries its own mark: when it was handed, 'late' (a fee note older than 1 day is not sent: the desk may
-- have settled it), or 'skipped' (a row the feed cannot read). The feed looks back 7 days at unmarked rows only.
-- Every row that exists now is marked as handed, so nothing old is sent again. The Worker works without this file
-- (it falls back to the 15-minute window), so the order of this file and the Worker deploy does not matter.
ALTER TABLE pay_requests ADD COLUMN fee_fed_at TEXT NOT NULL DEFAULT '';
ALTER TABLE pay_requests ADD COLUMN paid_fed_at TEXT NOT NULL DEFAULT '';
UPDATE pay_requests SET fee_fed_at = 'before-0019', paid_fed_at = 'before-0019';
CREATE INDEX IF NOT EXISTS pay_requests_fee_feed ON pay_requests (kind, status, fee_fed_at, created_at);
CREATE INDEX IF NOT EXISTS pay_requests_paid_feed ON pay_requests (status, paid_fed_at, paid_at);
