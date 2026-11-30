"""Tests for busy_reset_ratchet.py (R-702). Run: python3 -m unittest discover -s scripts/ci -p 'test_busy_reset_ratchet.py'"""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import busy_reset_ratchet as R  # noqa: E402


def handler(body: str) -> str:
    return "export default function Screen() {\n  const onSave = async () => {\n" + body + "\n  };\n}\n"


# The old New exercise limit branch (new.tsx lines 343-345 before R-702): busy on, pop-up, return. Spins for good.
OLD_LIMIT = handler("""
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (await atLimit()) {
        void explainLimit('customExercises', () => router.push('/plus'));
        return;
      }
      await createCustomExercise(input);
      router.back();
    } catch (err) {
      savingRef.current = false;
      setSaving(false);
    }
""")

# The clash path (new.tsx lines 297-326): busy cleared before its return; the navigation inside .then is ignored.
CLASH = handler("""
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    const clash = await findClash(name);
    if (clash) {
      savingRef.current = false;
      setSaving(false);
      void askConfirm('Already in your library').then((yes) => { if (yes) router.replace('/library/' + clash.id); });
      return;
    }
    await createCustomExercise(input);
    router.back();
""")

FINALLY = handler("""
    setBusy(true);
    try {
      if (!ok) return;
      await send();
    } finally {
      setBusy(false);
    }
""")

PUSH_THEN_RETURN = handler("""
    setBusy(true);
    if (!ok) {
      router.push('/plus');
      return;
    }
    await send();
    setBusy(false);
""")

REPLACE_THEN_RETURN = handler("""
    setBusy(true);
    if (!ok) {
      router.replace('/plus');
      return;
    }
    await send();
    setBusy(false);
""")

THEN_ONLY = handler("""
    setBusy(true);
    void send().then(() => { router.back(); setBusy(false); });
""")

PROMISE_FINALLY = handler("""
    setBusy(true);
    void send().finally(() => setBusy(false));
""")

FIXED = handler("""
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (await atLimit()) {
        await explainLimit('customExercises', () => router.push('/plus'));
        savingRef.current = false;
        setSaving(false);
        return;
      }
      await createCustomExercise(input);
      router.back();
    } catch (err) {
      savingRef.current = false;
      setSaving(false);
    }
""")


class Examples(unittest.TestCase):
    def test_old_limit_branch_is_unsafe(self):
        self.assertEqual(R.findings_in_text(OLD_LIMIT), ["onSave::Saving", "onSave::savingRef"])

    def test_clash_path_is_safe(self):
        self.assertEqual(R.findings_in_text(CLASH), [])

    def test_finally_clear_is_safe(self):
        self.assertEqual(R.findings_in_text(FINALLY), [])

    def test_push_then_return_is_unsafe(self):
        self.assertEqual(R.findings_in_text(PUSH_THEN_RETURN), ["onSave::Busy"])

    def test_replace_then_return_is_safe(self):
        self.assertEqual(R.findings_in_text(REPLACE_THEN_RETURN), [])

    def test_navigation_and_clear_inside_then_do_not_count(self):
        self.assertEqual(R.findings_in_text(THEN_ONLY), ["onSave::Busy"])

    def test_clear_in_a_promise_finally_counts(self):
        self.assertEqual(R.findings_in_text(PROMISE_FINALLY), [])

    def test_fixed_limit_branch_is_safe(self):
        self.assertEqual(R.findings_in_text(FIXED), [])

    def test_strings_and_comments_are_ignored(self):
        src = handler("    setBusy(true); // return\n    const s = 'return }';\n    setBusy(false);")
        self.assertEqual(R.findings_in_text(src), [])


class RealCode(unittest.TestCase):
    def test_new_exercise_save_is_not_listed(self):
        found = R.scan()
        self.assertFalse([x for x in found if x.startswith("apps/mobile/src/app/library/new.tsx::")], found)


class Gate(unittest.TestCase):
    def run_main(self, listed, found, argv=()):
        with tempfile.TemporaryDirectory() as d:
            base = Path(d) / "busy-reset-baseline.json"
            base.write_text(json.dumps({"handlers": listed}), encoding="utf-8")
            with mock.patch.object(R, "BASELINE", base), mock.patch.object(R, "scan", return_value=found), \
                    mock.patch.object(sys, "argv", ["x", *argv]):
                rc = R.main()
            return rc, json.loads(base.read_text(encoding="utf-8"))

    def test_a_new_pair_fails(self):
        rc, _ = self.run_main(["a.tsx::f::Busy"], ["a.tsx::f::Busy", "b.tsx::g::Saving"])
        self.assertEqual(rc, 1)

    def test_a_fixed_pair_passes_and_stays_until_update(self):
        rc, data = self.run_main(["a.tsx::f::Busy", "b.tsx::g::Saving"], ["a.tsx::f::Busy"])
        self.assertEqual(rc, 0)
        self.assertEqual(data["handlers"], ["a.tsx::f::Busy", "b.tsx::g::Saving"])

    def test_update_rewrites_the_list(self):
        rc, data = self.run_main(["a.tsx::f::Busy", "b.tsx::g::Saving"], ["a.tsx::f::Busy"], ["--update"])
        self.assertEqual(rc, 0)
        self.assertEqual(data["handlers"], ["a.tsx::f::Busy"])


if __name__ == "__main__":
    unittest.main()
