#!/usr/bin/env python3
"""R-915 on the iPhone: a stand-in for our server on the test Mac (28 Dec 2026).

"Start as a new member" and "Remove test member" (panel, Crispy Curves only) take the gym row and the MettleUp account
away on the server. This proves the PHONE's half: what the iPhone keeps when the app is deleted, or not deleted.
ios_reset_proof.sh sends our server names to this Mac, so the app under test is unchanged and the live server gets
nothing. The answers have the shapes of the real functions (0093, 0099, 0020, 0175). A function that it does not know
answers PGRST202, as a server without it. Made-up people and numbers only.

  reset_standin.py <cert.pem> <key.pem> <log file>     port 443
  POST /test/reset     the owner taps "Start as a new member": the account and the gym row of the last person go
"""
import base64
import datetime as dt
import http.server
import json
import socket
import ssl
import sys
import threading
import time
import uuid

GYM = "11111111-2222-4333-8444-555555555555"
LOCK = threading.Lock()
S = {"n": 0, "joins": 0, "accounts": {}, "gone": {}, "keys": {}, "dead_keys": set(), "checks": {}, "tokens": {}}
LOG = None


def b64(d):
    return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")


def today(days=0):
    return (dt.date.today() + dt.timedelta(days=days)).isoformat()


def log(line):
    if LOG:
        LOG.write(time.strftime("%H:%M:%S ") + line + "\n")
        LOG.flush()


def person():
    """The account of the test number: the one that lives, else a new one."""
    live = [u for u in S["accounts"] if u not in S["gone"]]
    if live:
        return live[-1], False
    S["n"] += 1
    uid = f"00000000-0000-4000-8000-{S['n']:012d}"
    S["accounts"][uid] = S["n"]
    return uid, True


def session(uid):
    now = int(time.time())
    n = S["accounts"][uid]
    tok = ".".join([b64({"alg": "HS256", "typ": "JWT"}),
                    b64({"sub": uid, "aud": "authenticated", "role": "authenticated", "exp": now + 3600, "iat": now,
                         "session_id": str(uuid.uuid4())}), "c2ln"])
    user = {"id": uid, "aud": "authenticated", "role": "authenticated", "email": f"m-test{n}@phone.mettleup.fit",
            "app_metadata": {"via": "phone", "provider": "email"}, "user_metadata": {}, "identities": [],
            "created_at": "2026-12-28T00:00:00Z", "updated_at": "2026-12-28T00:00:00Z"}
    return {"access_token": tok, "token_type": "bearer", "expires_in": 3600, "expires_at": now + 3600,
            "refresh_token": f"refresh-of-{n}", "user": user}


def who(auth):
    """Whose sign-in the phone sent: the user id, or None."""
    parts = (auth or "").replace("Bearer ", "").split(".")
    if len(parts) != 3:
        return None
    try:
        return json.loads(base64.urlsafe_b64decode(parts[1] + "==")).get("sub")
    except ValueError:
        return None


def function(fn, a):
    if fn == "phone_sign_in_find":
        return 200, {"ok": True, "matches": [{"gymId": GYM, "gymName": "Reset Test Gym", "joinCode": "RSTGYM",
                                             "role": "member", "endsOn": today(60), "pass": False, "brand": None}]}
    if fn == "member_account_state":
        u = a.get("p_user")
        if u in S["gone"]:
            return 200, {"state": "reset", "at": S["gone"][u]}
        return 200, {"state": "here" if u in S["accounts"] else "gone"}
    if fn == "member_join":
        S["joins"] += 1
        key, mid = f"key-{S['joins']}-{uuid.uuid4().hex}", f"00000000-0000-4000-9000-{S['joins']:012d}"
        S["keys"][key] = mid
        log(f"JOINED as gym member {S['joins']}")
        return 200, {"memberKey": key, "memberId": mid, "gymId": GYM, "gymName": "Reset Test Gym", "joinCode": "RSTGYM",
                     "name": a.get("p_name", "")}
    key = a.get("p_key")
    if key is not None and (key in S["dead_keys"] or key not in S["keys"]):
        return 400, {"code": "P0001", "details": None, "hint": None, "message": "BAD_KEY"}
    if fn == "member_claim_phone":
        return 200, {"ok": True, "linked": True}
    if fn in ("member_products", "member_orders"):  # a gym with an empty shop: else the Gym tab says it could not reach the gym
        return 200, []
    if fn == "member_membership":
        plan = {"planName": "Monthly", "startsOn": today(-3), "endsOn": today(60), "ptSessions": None, "ptUsed": 0, "trainer": None}
        return 200, {"ok": True, "gymName": "Reset Test Gym", "memberName": "Riya", "day": today(), "next": None,
                     "lastEndedOn": None, "current": plan, "visitsThisMonth": 0}
    return 404, {"code": "PGRST202", "details": None, "hint": None, "message": f"Could not find the function public.{fn}"}


def answer(path, query, a, uid):
    if path == "/test/reset":
        for u in S["accounts"]:
            S["gone"].setdefault(u, int(time.time() * 1000))
        S["dead_keys"].update(S["keys"])
        log("RESET: the account and the gym row are gone")
        return 200, {"ok": True}
    if path.endswith("/api/phone-code/inbound/start"):
        cid = str(uuid.uuid4())
        S["checks"][cid] = 0
        return 200, {"id": cid, "code": "MU1234", "waNumber": "919876500199", "waText": "MU1234",
                     "expiresAt": int(time.time() * 1000) + 600000}
    if path.endswith("/api/phone-code/inbound/status"):
        cid = query.replace("id=", "")
        S["checks"][cid] = S["checks"].get(cid, 0) + 1
        return 200, {"state": "verified", "proof": "made-up-proof-" + cid} if S["checks"][cid] >= 2 else {"state": "waiting"}
    if path == "/functions/v1/phone-account":
        u, fresh = person()
        log(f"PHONE ACCOUNT {S['accounts'][u]} {'NEW' if fresh else 'known'}")
        S["tokens"]["hash-" + u] = u
        return 200, {"ok": True, "token_hash": "hash-" + u, "fresh": fresh, "linked": False}
    if path == "/auth/v1/verify":
        u = S["tokens"].get(a.get("token_hash"))
        return (200, session(u)) if u else (403, {"code": 403, "error_code": "otp_expired", "msg": "Email link is invalid or has expired"})
    if path == "/auth/v1/token":
        n = str(a.get("refresh_token", "")).replace("refresh-of-", "")
        u = next((x for x, k in S["accounts"].items() if str(k) == n and x not in S["gone"]), None)
        return (200, session(u)) if u else (400, {"code": 400, "error_code": "refresh_token_not_found",
                                                  "msg": "Invalid Refresh Token: Refresh Token Not Found"})
    if path == "/auth/v1/user":
        if uid and uid not in S["gone"]:
            return 200, session(uid)["user"]
        return 403, {"code": 403, "error_code": "user_not_found", "msg": "User from sub claim in JWT does not exist"}
    if path == "/auth/v1/logout":
        return 200, {}
    if path.startswith("/rest/v1/rpc/"):
        return function(path.rsplit("/", 1)[1], a)
    if path.startswith("/rest/v1/"):
        return 200, []
    return 404, {"error": "NOT_FOUND"}


def handle(method, full, a, auth):
    """One request, as the phone sends it: (status, body). The log says whose sign-in came with it."""
    path, _, query = full.partition("?")
    if path.startswith("/sb/"):
        path = path[3:]
    with LOCK:
        uid = who(auth)
        status, body = answer(path, query, a if isinstance(a, dict) else {}, uid)
        by = f"account {S['accounts'].get(uid, '?')}{' (GONE)' if uid in S['gone'] else ''}" if uid else "nobody"
        log(f"{method} {path}{'?' + query if 'grant_type' in query else ''} by {by} -> {status}")
    return status, body


class H(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def setup(self):
        """The handshake is here, in the call's own thread: one that waits holds no other, and a refused one is told."""
        self.request.settimeout(60)
        try:
            self.request.do_handshake()
        except OSError as e:
            log(f"NO CONNECTION: {type(e).__name__} {e}")
            raise
        super().setup()

    def log_message(self, *a):
        pass

    def one(self):
        n = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(n) if n else b""
        try:
            a = json.loads(raw) if raw else {}
        except ValueError:
            a = {}
        status, body = handle(self.command, self.path, a, self.headers.get("Authorization"))
        out = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("X-Forge-Proxy", "standin")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(out)

    do_GET = do_POST = do_PATCH = do_DELETE = do_HEAD = do_PUT = one


class Server(http.server.ThreadingHTTPServer):
    """Both address kinds (127.0.0.1 and ::1), so that no name of ours can lead to the live server."""
    address_family = socket.AF_INET6

    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


def main(argv):
    global LOG
    cert, key, path = argv[1:4]
    LOG = open(path, "a", encoding="utf-8")
    srv = Server(("::", 443), H)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, key)
    srv.socket = ctx.wrap_socket(srv.socket, server_side=True, do_handshake_on_connect=False)
    log("the stand-in server is up")
    srv.serve_forever()


if __name__ == "__main__":
    main(sys.argv)
