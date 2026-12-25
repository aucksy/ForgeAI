-- NOT APPLIED LIVE YET (R-1283, ios-store-review). Needs the owner's yes that names it. Apply it before the panel deploy.
-- Cloudflare D1 `forgeai-web` (our web server's own small database), NOT the gym server. Re-runnable.
-- Apply with: npx wrangler d1 execute forgeai-web --remote --file migrations/0021_review_number_uses.sql   (from deploy/panel)
-- Undo with: DROP TABLE review_number_uses;
--
-- One row for each use of the app-review phone number (phoneInbound.js): when, the step ('start' or 'code'), if it worked,
-- and a coded form of the network address. It holds no number, no code and no member. The wrong codes of the last 24 hours
-- are counted here before a code is compared (20 a day). Kept 1 year (the nightly clean-up in worker.js, deleteOldReviewUses).
-- Without this file only the review number fails (503); every other number works as today.
CREATE TABLE IF NOT EXISTS review_number_uses (
  at     INTEGER NOT NULL,
  what   TEXT NOT NULL,
  ok     INTEGER NOT NULL,
  ip_key TEXT
);
CREATE INDEX IF NOT EXISTS review_number_uses_at ON review_number_uses (at);
