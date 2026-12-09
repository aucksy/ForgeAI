-- NOT APPLIED LIVE YET (R-945 part 6, 9 Dec 2026). Waits for the owner's yes with the other R-944/R-945 live steps.
-- Cloudflare D1 `forgeai-web` (our web server's own small database), NOT the gym server. Re-runnable (IF NOT EXISTS).
-- Apply with: npx wrangler d1 execute forgeai-web --remote --file migrations/0018_join_ref_index.sql   (from deploy/panel)
--
-- Today's "Joined online" now also looks up each listed person's paid join requests of any age ("any paid attempt
-- wins"), by gym, kind and enquiry id. This index keeps that lookup to a few rows instead of the gym's whole history.
-- The panel works without it (only slower), so the order of this file and the Worker deploy does not matter.
CREATE INDEX IF NOT EXISTS pay_requests_ref ON pay_requests (gym_id, kind, ref);
