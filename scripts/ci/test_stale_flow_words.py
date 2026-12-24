"""Self-test for stale_flow_words.py (R-932 / TF-031). Seconds, no network."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stale_flow_words as s  # noqa: E402

CORPUS = s.corpus_words([
    "label={`Previous: ${word(v.then)}. Open that workout`}",
    "<Text>Picture</Text> spoken='Share as a picture'",
    "`+${word(v.diff)} more than previous`",
    "`Mostly ${best.name}: ${why}.`",
    "`${fmtKg(d)} ${dw > 0 ? 'heavier' : 'lighter'}`",
    "accessibilityLabel={`Body weight in ${wUnit}`} kg lb",
    "`\"${v.name}\" is no longer in ${placeWords(v)}` 'your food log'",
    "Barbell Bench Press Workout complete Update routine",
    "{ name: 'Mango lassi' }",
])


class Phrases(unittest.TestCase):
    def test_numbers_and_anchors_split(self):
        self.assertEqual(s.phrases(r"^Previous: 3,200 kg\. Open that workout$"), ["previous", "kg", "open that workout"])

    def test_cut_words_are_dropped(self):
        # '.*' may complete the word next to it, a class and an optional letter break a word: those are dropped.
        self.assertEqual(s.phrases(r".*Every target met[.].*"), ["target"])
        self.assertEqual(s.phrases(r"[Ii]n use"), ["use"])
        self.assertEqual(s.phrases(r"^New records, .*, see (them|it)$"), ["new records", "see"])
        self.assertEqual(s.phrases(r"2 lifts? beat"), ["beat"])

    def test_variables_and_flags_break(self):
        self.assertEqual(s.phrases(r"(?i)^allow$"), ["allow"])
        self.assertEqual(s.phrases("Hello ${NAME} there"), ["hello", "there"])

    def test_capitals_after_the_first_word_stand_alone(self):
        self.assertEqual(s.phrases("More for Barbell Bench Press"), ["more for", "barbell", "bench", "press"])


class Missing(unittest.TestCase):
    def test_todays_words_pass(self):
        for t in (r"^Previous: 3,200 kg\. Open that workout$", r"^Share as a picture$", r"^Picture$",
                  r".*\+25 kg more than previous.*", r"Mostly Barbell Bench Press: 2\.5 kg heavier\.",
                  "Body weight in kg", '^"Mango lassi" is no longer in your food log$',
                  "Update routine|Workout complete"):
            self.assertEqual(s.missing(t, CORPUS), [], t)

    def test_gone_words_fail(self):
        self.assertEqual(s.missing("^Share to Instagram stories$", CORPUS), ["share to", "instagram", "stories"])
        self.assertEqual(s.missing("Body weight in stones", CORPUS), ["body weight in stones"])

    def test_one_alternative_is_enough(self):
        self.assertEqual(s.missing("Nearby share|Picture", CORPUS), [])
        self.assertNotEqual(s.missing("Nearby share|Quick Share", CORPUS), [])


class Reading(unittest.TestCase):
    FLOW = "\n".join([
        "appId: x",
        "---",
        '- assertVisible: "Gone words here"',
        "- tapOn:",
        "    text: 'Old button'",
        "- tapOn:",
        '    text: "Maybe a dialog"',
        "    optional: true",
        '- tapOn: "Wait"',
        "- tapOn:",
        '    text: "Also maybe"',
        "    optional: true",
        "- scrollUntilVisible:",
        '    element: "Far row"',
        "- extendedWaitUntil:",
        '    notVisible: "Never mind"',
        "- runFlow:",
        "    when:",
        '      visible: "A condition"',
        "    file: sub-see.yaml",
        "    env:",
        "      FIND: 'It''s here'",
        '- assertNotVisible: "Old words are fine here"',
    ])

    def test_positive_checks_only(self):
        got = [t for _, t in s.checked_texts(self.FLOW)]
        # R-1099 12a A6.1: a `when:` condition is read now (it was skipped before).
        self.assertEqual(sorted(got), sorted(["Gone words here", "Old button", "Wait", "Far row", "It's here",
                                              "A condition"]))

    def test_findings_and_allow_list(self):
        corpus = s.corpus_words(["Old button Wait Far row It's here A condition"])
        bad, used = s.findings({"f.yaml": self.FLOW}, corpus, {})
        self.assertEqual(len(bad), 1)
        self.assertIn("f.yaml:3", bad[0])
        bad, used = s.findings({"f.yaml": self.FLOW}, corpus, {"Gone words here": "Android's own screen, not the app"})
        self.assertEqual(bad, [])
        self.assertEqual(used, {"Gone words here"})


class UnusedEntries(unittest.TestCase):
    # 1b push (20 Dec 2026): "Dips" was flagged "remove it" because no WHOLE-RUN flow needed it, but an iPhone flow
    # did, and selector_check.py --all failed without it.
    def test_an_entry_another_flow_holds_is_kept(self):
        allow = {"Dips": "iPhone share flows", "Gone words": "old"}
        flows = ["- assertVisible: 'Dips'\n", "- tapOn: 'Start'\n"]
        self.assertEqual(s.unused_entries(allow, set(), flows), ["Gone words"])

    def test_a_used_entry_is_kept(self):
        self.assertEqual(s.unused_entries({"Dips": "why"}, {"Dips"}, []), [])


class WordsAreLookedUpOnce(unittest.TestCase):
    """R-1174: a set of all words answers first, and each phrase is looked up one time; the answers stay."""

    def test_four_words_in_the_wrong_order_are_refused(self):
        self.assertFalse(s.present("one two three four", " four x three x two x one "))

    def test_three_words_that_stand_apart_still_pass(self):
        self.assertTrue(s.present("one two three", " three x two x one "))  # two cuts are allowed

    def test_a_word_is_a_whole_word(self):
        self.assertFalse(s.present("rest", " resting arrest "))
        self.assertTrue(s.present("rest", " rest "))

    def test_words_at_the_edge_count_only_with_a_space_on_both_sides(self):
        self.assertEqual(s._word_set("a b c"), {"b"})
        self.assertEqual(s._word_set(" a b "), {"a", "b"})

    def test_a_second_look_comes_from_the_memory(self):
        s.present.cache_clear()
        c = s.corpus_words(["Start workout"])
        self.assertTrue(s.present("start workout", c))
        self.assertTrue(s.present("start workout", c))
        self.assertEqual((s.present.cache_info().hits, s.present.cache_info().misses), (1, 1))


class ShownText(unittest.TestCase):
    # R-1099 (TF-174, 20 Dec 2026): F438 removed "Start empty workout", but the words stayed in code comments and in
    # an old What's new note that names the button in quotes, so 5 old parts that look for it passed this check.
    def test_comments_do_not_count(self):
        src = '/**\n * Below it, the old "+ Start empty workout" row\n */\n// Start empty workout went here\n<Text>Pick a body part</Text>\n'
        c = s.corpus_words([s.shown_text("workout.tsx", src)])
        self.assertFalse(s.present("start empty workout", c))
        self.assertTrue(s.present("pick a body part", c))

    def test_a_url_in_a_string_is_kept(self):
        c = s.corpus_words([s.shown_text("a.ts", "const u = 'https://mettleup.fit'; const t = 'Open help';\n")])
        self.assertTrue(s.present("open help", c))

    def test_whats_new_quotes_of_old_buttons_do_not_count(self):
        src = "      { text: 'Tap \"Start empty workout\" to get the exercises of your last one.' },\n"
        c = s.corpus_words([s.shown_text("whatsNew.ts", src)])
        self.assertFalse(s.present("start empty workout", c))
        self.assertTrue(s.present("to get the exercises of your last one", c))


if __name__ == "__main__":
    unittest.main()
