from unittest import TestCase

from routing.keyword_matcher import calculate_keyword_match


class KeywordMatcherTests(TestCase):
    def test_partial_match(self):
        result = calculate_keyword_match(
            ["UPI", "cashback", "digital payments"],
            ["UPI", "cashback", "transactions"],
        )

        self.assertEqual(result["matched_keywords"], ["cashback", "upi"])
        self.assertEqual(result["total_matches"], 2)
        self.assertEqual(result["total_post_keywords"], 3)
        self.assertEqual(result["score"], 66.67)

    def test_full_match_is_case_and_whitespace_insensitive(self):
        result = calculate_keyword_match([" UPI ", "Cashback"], ["upi", "CASHBACK"])

        self.assertEqual(result["score"], 100.0)
        self.assertEqual(result["matched_keywords"], ["cashback", "upi"])

    def test_empty_post_keywords_score_zero(self):
        result = calculate_keyword_match(["upi"], [])

        self.assertEqual(result["score"], 0)
        self.assertEqual(result["matched_keywords"], [])

    def test_blank_terms_are_dropped(self):
        result = calculate_keyword_match(["upi", "", "  "], ["upi", ""])

        self.assertEqual(result["total_post_keywords"], 1)
        self.assertEqual(result["matched_keywords"], ["upi"])

    def test_none_is_treated_as_empty(self):
        result = calculate_keyword_match(None, None)

        self.assertEqual(result["score"], 0)
        self.assertEqual(result["matched_keywords"], [])

    def test_non_string_term_raises_value_error(self):
        with self.assertRaises(ValueError):
            calculate_keyword_match([123], ["123"])

        with self.assertRaises(ValueError):
            calculate_keyword_match(["upi"], [123])

    def test_single_string_is_not_a_term_list(self):
        with self.assertRaises(ValueError):
            calculate_keyword_match("upi", ["upi"])

        with self.assertRaises(ValueError):
            calculate_keyword_match(["upi"], "upi")
