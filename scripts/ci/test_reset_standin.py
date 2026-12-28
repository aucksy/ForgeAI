"""The stand-in's story, with no network: join, reset, the old sign-in and the old gym key are dead, the number is new."""
import unittest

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
        self.assertEqual(ask("/sb/rest/v1/rpc/not_there")[1]["code"], "PGRST202")

    def test_the_number_check_waits_one_time(self):
        cid = r.handle("POST", "/api/phone-code/inbound/start", {}, None)[1]["id"]
        self.assertEqual(r.handle("GET", "/api/phone-code/inbound/status?id=" + cid, {}, None)[1]["state"], "waiting")
        self.assertEqual(r.handle("GET", "/api/phone-code/inbound/status?id=" + cid, {}, None)[1]["state"], "verified")


if __name__ == "__main__":
    unittest.main()
