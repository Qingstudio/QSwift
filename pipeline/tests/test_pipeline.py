"""Unit tests for pipeline logic: incremental dedupe, distractors, meanings, roots."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PIPELINE_DIR))

import build_packs  # noqa: E402
from distractor_lib import generate_distractors, gloss_conflicts, levenshtein  # noqa: E402
from meaning_lib import (  # noqa: E402
    _parse_ecdict_translation,
    build_exam_meaning,
    gloss_is_usable,
    split_glosses,
)
from root_lib import build_morpheme_data, decompose_word, format_hint  # noqa: E402
from syllable_lib import heuristic_syllables, syllabify  # noqa: E402
from context_lib import (  # noqa: E402
    example_contains_target,
    normalize_enrichment_payload,
    rare_meaning_duplicates_main,
    validate_word_example,
    validate_word_rare_meanings,
)


class IncrementalDedupTest(unittest.TestCase):
    def test_cet6_inc_is_strict_difference_of_cet6_and_cet4(self) -> None:
        k4 = ["abandon", "ability", "course"]
        k6 = ["ability", "abolish", "course", "embryo"]
        sets = build_packs.compute_pack_word_sets(k4, k6)
        self.assertEqual(sets["cet4_full"], ["abandon", "ability", "course"])
        self.assertEqual(sets["cet6_inc"], ["abolish", "embryo"])
        self.assertEqual(sets["cet6_full"], ["abandon", "ability", "abolish", "course", "embryo"])
        self.assertFalse(set(sets["cet4_full"]) & set(sets["cet6_inc"]))
        self.assertTrue(set(sets["cet6_inc"]) <= set(sets["cet6_full"]))
        self.assertTrue(set(sets["cet4_full"]) <= set(sets["cet6_full"]))

    def test_core_selection_is_frequency_ordered_prefix(self) -> None:
        ranks = {"a": 50, "b": 10, "c": 30, "d": 5}
        core = build_packs.select_core_words(list(ranks), ranks, size=2)
        self.assertEqual(core, ["d", "b"])
        full = set(ranks)
        self.assertTrue(set(core) <= full)


class DistractorTest(unittest.TestCase):
    def _entries(self) -> list[dict]:
        return [
            {"word": "adapt", "pos": "v.", "glosses": ["适应"], "meaning": "v. 适应", "rank": 100},
            {"word": "adopt", "pos": "v.", "glosses": ["收养"], "meaning": "v. 收养", "rank": 110},
            {"word": "adjust", "pos": "v.", "glosses": ["调整"], "meaning": "v. 调整", "rank": 120},
            {"word": "admit", "pos": "v.", "glosses": ["承认"], "meaning": "v. 承认", "rank": 105},
            {"word": "admire", "pos": "v.", "glosses": ["钦佩"], "meaning": "v. 钦佩", "rank": 130},
            {"word": "adore", "pos": "v.", "glosses": ["崇拜"], "meaning": "v. 崇拜", "rank": 140},
            {"word": "apple", "pos": "n.", "glosses": ["苹果"], "meaning": "n. 苹果", "rank": 100},
            {"word": "ankle", "pos": "n.", "glosses": ["脚踝"], "meaning": "n. 脚踝", "rank": 110},
        ]

    def test_same_pos_three_unique_and_deterministic(self) -> None:
        entries = self._entries()
        first = generate_distractors(entries)
        second = generate_distractors(entries)
        self.assertEqual(first, second)
        for word, ds in first.items():
            self.assertEqual(len(ds), 3, word)
            self.assertEqual(len(set(ds)), 3, word)
            target = next(e for e in entries if e["word"] == word)
            for d in ds:
                self.assertTrue(d.startswith(target["pos"] + " "), f"{word}: {d}")
                self.assertNotEqual(d, target["meaning"])

    def test_excludes_synonym_with_shared_gloss_characters(self) -> None:
        self.assertTrue(gloss_conflicts(["适应"], ["使适应"]))
        self.assertTrue(gloss_conflicts(["收养"], ["收养"]))
        self.assertFalse(gloss_conflicts(["收养"], ["适应"]))
        entries = self._entries() + [
            {"word": "acclimate", "pos": "v.", "glosses": ["适应"], "meaning": "v. 适应", "rank": 101},
        ]
        out = generate_distractors(entries)
        self.assertNotIn("v. 适应", out["adapt"])
        self.assertNotIn("v. 适应", out["acclimate"])

    def test_injects_near_shape_word(self) -> None:
        out = generate_distractors(self._entries())
        self.assertEqual(levenshtein("adapt", "adopt"), 1)
        self.assertIn("v. 收养", out["adapt"])
        self.assertIn("v. 适应", out["adopt"])

    def test_fallback_skips_gloss_overlap(self) -> None:
        entries = [
            {
                "word": "a",
                "pos": "art.",
                "glosses": ["一个", "每一"],
                "meaning": "art. 一个；每一",
                "rank": 1,
            },
        ]
        out = generate_distractors(entries)
        for d in out["a"]:
            self.assertNotIn("一个", d)


class MeaningParseTest(unittest.TestCase):
    def test_interj_and_single_char_glosses_parse(self) -> None:
        groups = _parse_ecdict_translation("interj. 喂, 嘿")
        self.assertEqual(len(groups), 1)
        self.assertEqual(groups[0]["pos"], "int.")
        self.assertIn("喂", groups[0]["glosses"])
        and_g = _parse_ecdict_translation("conj. 和, 与")
        self.assertTrue(any("和" in g["glosses"] for g in and_g))

    def test_gloss_is_usable_rejects_placeholders_and_kb_junk(self) -> None:
        self.assertFalse(gloss_is_usable("（释义待补）"))
        self.assertFalse(gloss_is_usable("在里ad进"))
        self.assertTrue(gloss_is_usable("和"))
        self.assertIn("象", split_glosses("象"))


class ExamMeaningTest(unittest.TestCase):
    def test_rare_sense_is_marked(self) -> None:
        full = [
            {"pos": "n.", "glosses": ["地址", "演说"]},
            {"pos": "v.", "glosses": ["解决", "对付"]},
        ]
        exam = build_exam_meaning(full, {"pos": "v.", "rare": ["解决", "演讲"], "common": "n. 地址"})
        self.assertTrue(exam["isRareSense"])
        self.assertEqual(exam["text"], "v. 解决；演讲")
        self.assertEqual(exam["commonMeaning"], "n. 地址")

    def test_primary_pos_sense_kept_without_override(self) -> None:
        full = [
            {"pos": "n.", "glosses": ["前景", "展望"]},
            {"pos": "v.", "glosses": ["勘探"]},
        ]
        exam = build_exam_meaning(full, None)
        self.assertEqual(exam["pos"], "n.")
        self.assertEqual(exam["text"], "n. 前景；展望")
        self.assertNotIn("isRareSense", exam)


class RootExtractionTest(unittest.TestCase):
    def test_decompose_and_family_index(self) -> None:
        words = ["prospect", "inspect", "respect", "abandon", "evening"]
        gloss_map = {
            "prospect": ["前景", "展望"],
            "inspect": ["检查"],
            "respect": ["尊敬"],
            "abandon": ["放弃"],
            "evening": ["傍晚"],
        }
        info, roots = build_morpheme_data(
            words=words,
            gloss_map=gloss_map,
            overrides={},
            etymology_notes={},
            kaikki={},
        )
        self.assertEqual(info["prospect"]["rootId"], "spect")
        self.assertEqual(info["inspect"]["rootId"], "spect")
        self.assertIn("spect", info["prospect"]["morphemeHint"])
        self.assertIn("前景", info["prospect"]["morphemeHint"])
        self.assertIn("spect", roots)
        self.assertEqual(set(roots["spect"]["words"]), {"prospect", "inspect", "respect"})
        self.assertIsNone(roots.get("spect", {}).get("onlyone"))
        for entry in roots.values():
            self.assertGreaterEqual(len(entry["words"]), 2)

    def test_weak_decompositions_are_left_blank(self) -> None:
        self.assertIsNone(decompose_word("evening"))
        self.assertIsNone(decompose_word("apple"))
        info, roots = build_morpheme_data(
            words=["apple"], gloss_map={"apple": ["苹果"]}, overrides={}, etymology_notes={}, kaikki={}
        )
        self.assertEqual(info["apple"]["morphemeHint"], "")
        self.assertFalse(info["apple"]["rootId"])
        self.assertEqual(roots, {})

    def test_hint_format_matches_spec_style(self) -> None:
        dec = decompose_word("prospect")
        assert dec is not None
        hint = format_hint(dec, ["前景", "展望"])
        self.assertEqual(hint, "pro-（向前）+ spect（看）→ 前景；展望")


class ContextEnrichmentTest(unittest.TestCase):
    def test_example_must_contain_inflected_target(self) -> None:
        self.assertTrue(example_contains_target("They will address the issue in class tomorrow.", "address"))
        self.assertTrue(example_contains_target("The plants were watered before dawn broke.", "water"))
        self.assertFalse(example_contains_target("Students should focus on vocabulary every day.", "address"))

    def test_rare_not_duplicate_meaning(self) -> None:
        self.assertTrue(rare_meaning_duplicates_main("v. 适应；调整", "v. 适应；调整"))
        self.assertFalse(rare_meaning_duplicates_main("v. 调整", "v. 适应；调整"))

    def test_validate_optional_fields(self) -> None:
        good = {
            "id": "address",
            "word": "address",
            "meaning": "n. 地址；演说",
            "example": {
                "en": "The president will address the nation on live television tonight.",
                "zh": "总统今晚将通过电视向全国发表讲话。",
            },
            "rareMeanings": ["v. 处理；对付"],
        }
        self.assertEqual(validate_word_example(good), [])
        self.assertEqual(validate_word_rare_meanings(good), [])

    def test_normalize_drops_duplicate_rare(self) -> None:
        out = normalize_enrichment_payload(
            {"example": {"en": "We must address this problem in the final exam review.", "zh": "我们必须在期末复习中处理这个问题。"}, "rareMeanings": ["n. 地址；演说"]},
            meaning="n. 地址；演说",
        )
        assert out is not None
        self.assertEqual(out.get("rareMeanings"), [])


class SyllableTest(unittest.TestCase):
    def test_syllables_preserve_spelling(self) -> None:
        for word in ["prospect", "abandon", "computer", "university", "adapt", "through"]:
            parts, stress = syllabify(word)
            self.assertEqual("".join(parts), word.lower())
            self.assertTrue(0 <= stress < len(parts))
            self.assertEqual("".join(heuristic_syllables(word)), word.lower())


if __name__ == "__main__":
    unittest.main()
