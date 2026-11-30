-- NOT APPLIED LIVE YET (R-702, 30 Nov 2026; the owner's trust yes for item 18b). The main chat applies it, once.
-- Cloudflare D1 `forgeai-web` (our web server's own small database), NOT the gym server. Re-runnable: the UPDATE only
-- touches extra open rows, and the table and index are IF NOT EXISTS.
-- Apply with: npx wrangler d1 execute forgeai-web --remote --file migrations/0017_one_open_shop_request.sql   (from deploy/panel)
-- Look first (how many open shop requests share an order; each extra one is closed below):
--   SELECT gym_id, ref, COUNT(*) FROM pay_requests WHERE kind = 'shop' AND status = 'open' GROUP BY gym_id, ref HAVING COUNT(*) > 1;
--
-- R-702 H2 (R702-Q3): a member who taps "Pay" on a shop order twice at once could get two payment requests, and two
-- live links at the payment company, for one order. From here the server keeps ONE open request per shop order and
-- gives every tap the same link:
--   1. extra open requests for one order are closed (the newest stays: it is the one the app shows). A payment that
--      still lands on a closed one is kept as late (pay.js markPaid), never lost, and the sweep cancels its link at the
--      company (pay.js checkWithCompany).
--   2. a unique index: at most one OPEN shop request per gym and order (pay.js shopRequest inserts with OR IGNORE and
--      reads the one that is there).
--   3. pay_link_holds: the tap that makes the company link holds it for 20 seconds; another tap waits for that link
--      instead of making a second one (pay.js holdLink).
-- Until this is applied, pay.js works as before (no index to meet; no hold table = every tap may make the link).
-- No member names or phone numbers are kept here.

UPDATE pay_requests SET status = 'cancelled'
WHERE kind = 'shop' AND status = 'open' AND EXISTS (
  SELECT 1 FROM pay_requests AS p2
  WHERE p2.gym_id = pay_requests.gym_id AND p2.kind = 'shop' AND p2.ref = pay_requests.ref AND p2.status = 'open'
    AND (p2.created_at > pay_requests.created_at OR (p2.created_at = pay_requests.created_at AND p2.id > pay_requests.id))
);

CREATE UNIQUE INDEX IF NOT EXISTS pay_requests_one_open_shop ON pay_requests (gym_id, ref) WHERE kind = 'shop' AND status = 'open';

-- One row while a tap is making a request's company link; `until` is an ISO time (the hold ends by itself).
CREATE TABLE IF NOT EXISTS pay_link_holds (
  request_id TEXT PRIMARY KEY,
  until      TEXT NOT NULL
);
