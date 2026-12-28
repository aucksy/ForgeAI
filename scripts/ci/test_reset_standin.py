"""The stand-in's story, with no network: join, reset, the old sign-in and the old gym key are dead, the number is new."""
import struct
import unittest

import ios_sim_keys as k
import reset_standin as r


class Story(unittest.TestCase):
    def test_reset_makes_the_number_new(self):
        def ask(path, a=None, auth=None):
            return r.handle("POST", path, a or {}, auth)
        one = ask("/sb/functions/v1/phone-account", {"proof": "x"})[1]
        self.assertTrue(one["fresh"])
        s1 = ask("/sb/auth/v1/verify", {"token_hash": one["token_hash"]})[1]
        auth1 = "Bearer " + s1["access_token"]
        self.assertEqual(r.who(auth1), s1["user"]["id"])
        g1 = ask("/sb/rest/v1/rpc/member_join", {"p_name": "Riya"}, auth1)[1]
        self.assertEqual(ask("/sb/rest/v1/rpc/member_membership", {"p_key": g1["memberKey"]})[0], 200)
        self.assertEqual(ask("/sb/auth/v1/token?grant_type=refresh_token", {"refresh_token": s1["refresh_token"]})[0], 200)
        self.assertFalse(ask("/sb/functions/v1/phone-account")[1]["fresh"])
        self.assertEqual(ask("/test/reset")[0], 200)
        self.assertEqual(ask("/sb/rest/v1/rpc/member_membership", {"p_key": g1["memberKey"]})[1]["message"], "BAD_KEY")
        self.assertEqual(ask("/sb/auth/v1/token?grant_type=refresh_token", {"refresh_token": s1["refresh_token"]})[0], 400)
        self.assertEqual(ask("/sb/rest/v1/rpc/member_account_state", {"p_user": s1["user"]["id"]})[1]["state"], "reset")
        two = ask("/sb/functions/v1/phone-account")[1]
        self.assertTrue(two["fresh"])
        self.assertNotEqual(two["token_hash"], one["token_hash"])
        g2 = ask("/sb/rest/v1/rpc/member_join", {"p_name": "Riya"})[1]
        self.assertNotEqual(g1["memberId"], g2["memberId"])
        self.assertEqual(ask("/sb/rest/v1/rpc/member_products", {"p_key": g2["memberKey"]}), (200, []))
        self.assertEqual(ask("/sb/rest/v1/rpc/not_there")[1]["code"], "PGRST202")

    def test_the_number_check_waits_one_time(self):
        cid = r.handle("POST", "/api/phone-code/inbound/start", {}, None)[1]["id"]
        self.assertEqual(r.handle("GET", "/api/phone-code/inbound/status?id=" + cid, {}, None)[1]["state"], "waiting")
        self.assertEqual(r.handle("GET", "/api/phone-code/inbound/status?id=" + cid, {}, None)[1]["state"], "verified")


class SimKeys(unittest.TestCase):
    def test_the_names_go_into_the_free_room_and_nothing_else_moves(self):
        sect = struct.pack("<16s16s2Q8I", b"__text", b"__TEXT", 0x100001000, 16, 4096, 0, 0, 0, 0, 0, 0, 0)
        seg = struct.pack("<2I16s4Q4I", 0x19, 152, b"__TEXT", 0x100000000, 8192, 0, 8192, 5, 5, 1, 0) + sect
        after = struct.pack("<2I", 0x2A, 16) + b"\1" * 8
        head = struct.pack("<8I", 0xFEEDFACF, 0x100000C, 0, 2, 2, len(seg + after), 0, 0)
        prog = (head + seg + after).ljust(4096, b"\0") + b"\x1f" * 4096
        out = k.add(prog, "com.mettleup.app")
        self.assertEqual(len(out), len(prog))
        self.assertEqual(out[4096:], prog[4096:])
        self.assertEqual(struct.unpack("<I", out[32 + 64:32 + 68])[0], 3)
        self.assertEqual(out[32 + 152 + 160:][:16], after)
        for n, name, blob in ((1, b"__entitlements", k.plist("com.mettleup.app")), (2, b"__ents_der", k.der("com.mettleup.app"))):
            row = out[32 + 72 + 80 * n:][:80]
            at, = struct.unpack("<I", row[48:52])
            self.assertEqual((row[:16].rstrip(b"\0"), out[at:at + len(blob)]), (name, blob))
        with self.assertRaises(ValueError):
            k.add(prog[:400] + b"\1" * 3000 + prog[3400:], "com.mettleup.app")


if __name__ == "__main__":
    unittest.main()
