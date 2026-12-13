from unittest import TestCase

from routing.topic_matcher import calculate_topic_match


class TopicMatcherTests(TestCase):
    def test_partial_match(self):
        result = calculate_topic_match(
            ["Digital Payments", "Cashback Offers", "Banking"],
            ["Digital Payments", "Cashback Offers", "Food Delivery"],
        )

        self.assertEqual(
            result["matched_topics"], ["cashback offers", "digital payments"]
        )
        self.assertEqual(result["total_matches"], 2)
        self.assertEqual(result["total_post_topics"], 3)
        self.assertEqual(result["score"], 66.67)

    def test_full_match_is_case_and_whitespace_insensitive(self):
        result = calculate_topic_match(
            [" Digital Payments "], ["digital payments"]
        )

        self.assertEqual(result["score"], 100.0)
        self.assertEqual(result["matched_topics"], ["digital payments"])

    def test_empty_post_topics_score_zero(self):
        result = calculate_topic_match(["Payments"], [])

        self.assertEqual(result["score"], 0)
        self.assertEqual(result["matched_topics"], [])

    def test_blank_terms_are_dropped(self):
        result = calculate_topic_match(["Payments", ""], ["Payments", "  "])

        self.assertEqual(result["total_post_topics"], 1)
        self.assertEqual(result["matched_topics"], ["payments"])

    def test_none_is_treated_as_empty(self):
        result = calculate_topic_match(None, None)

        self.assertEqual(result["score"], 0)
        self.assertEqual(result["matched_topics"], [])

    def test_non_string_term_raises_value_error(self):
        with self.assertRaises(ValueError):
            calculate_topic_match([123], ["123"])

        with self.assertRaises(ValueError):
            calculate_topic_match(["Payments"], [123])

    def test_single_string_is_not_a_term_list(self):
        with self.assertRaises(ValueError):
            calculate_topic_match("Payments", ["Payments"])

        with self.assertRaises(ValueError):
            calculate_topic_match(["Payments"], "Payments")
