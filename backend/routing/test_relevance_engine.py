from unittest import TestCase

from routing.relevance_engine import calculate_relevance


class RelevanceEngineTests(TestCase):
    def test_weighted_combination(self):
        result = calculate_relevance(
            ["UPI", "cashback", "transactions"],
            ["UPI", "cashback", "transactions"],
            ["Digital Payments", "Cashback Offers", "Banking"],
            ["Digital Payments", "Cashback Offers", "Food Delivery"],
        )

        self.assertEqual(result["keyword_score"], 100.0)
        self.assertEqual(result["topic_score"], 66.67)
        self.assertEqual(result["relevance_score"], 86.67)
        self.assertEqual(
            result["matched_keywords"], ["cashback", "transactions", "upi"]
        )
        self.assertEqual(
            result["matched_topics"], ["cashback offers", "digital payments"]
        )

    def test_no_overlap_scores_zero(self):
        result = calculate_relevance(["upi"], ["cashback"], ["Payments"], ["Food"])

        self.assertEqual(result["relevance_score"], 0.0)
        self.assertEqual(result["matched_keywords"], [])
        self.assertEqual(result["matched_topics"], [])

    def test_malformed_terms_raise_value_error(self):
        with self.assertRaises(ValueError):
            calculate_relevance([123], ["123"], [], [])

        with self.assertRaises(ValueError):
            calculate_relevance([], [], ["Payments"], [123])

    def test_topic_only_post_is_renormalized(self):
        # No post keywords: topic score carries the full weight instead
        # of being capped at 40 by the absent keyword dimension.
        result = calculate_relevance(
            ["upi"], [], ["Payments", "Cards"], ["Payments", "Cards"]
        )

        self.assertEqual(result["keyword_score"], 0)
        self.assertEqual(result["topic_score"], 100.0)
        self.assertEqual(result["relevance_score"], 100.0)
        self.assertEqual(result["evidence_count"], 2)
        self.assertFalse(result["single_clue_discount"])

    def test_keyword_only_post_is_renormalized(self):
        result = calculate_relevance(
            ["upi", "cashback"], ["upi", "cashback"], ["Payments"], []
        )

        self.assertEqual(result["keyword_score"], 100.0)
        self.assertEqual(result["topic_score"], 0)
        self.assertEqual(result["relevance_score"], 100.0)
        self.assertEqual(result["evidence_count"], 2)

    def test_post_with_no_keywords_or_topics_scores_zero(self):
        result = calculate_relevance(["upi"], [], ["Payments"], [])

        self.assertEqual(result["relevance_score"], 0)
        self.assertEqual(result["evidence_count"], 0)

    def test_single_generic_keyword_is_discounted(self):
        result = calculate_relevance(["offer"], ["offer"], ["Cars"], ["Payments"])

        self.assertEqual(result["keyword_score"], 100.0)
        self.assertEqual(result["relevance_score"], 30.0)
        self.assertEqual(result["evidence_count"], 1)
        self.assertTrue(result["single_clue_discount"])
        self.assertEqual(result["total_keyword_matches"], 1)
        self.assertEqual(result["total_topic_matches"], 0)

    def test_single_keyword_with_topic_corroboration_not_discounted(self):
        result = calculate_relevance(
            ["upi"], ["upi"], ["Payments"], ["Payments"]
        )

        self.assertEqual(result["relevance_score"], 100.0)
        self.assertEqual(result["evidence_count"], 3)
        self.assertFalse(result["single_clue_discount"])

    def test_threshold_boundary_exactly_60(self):
        # Topic-only post dimension: 3 of 5 post topics match -> T=60.
        result = calculate_relevance(
            [],
            [],
            ["a", "b", "c"],
            ["a", "b", "c", "d", "e"],
        )

        self.assertEqual(result["topic_score"], 60.0)
        self.assertEqual(result["relevance_score"], 60.0)

    def test_just_below_threshold(self):
        # Topic-only: 2 of 5 post topics match -> T=40.
        result = calculate_relevance(
            [],
            [],
            ["a", "b"],
            ["a", "b", "c", "d", "e"],
        )

        self.assertEqual(result["relevance_score"], 40.0)
        self.assertLess(result["relevance_score"], 60)

    def test_duplicate_and_mixed_case_terms_do_not_inflate(self):
        result = calculate_relevance(
            ["UPI", "upi", " UPI "],
            ["upi", "UPI", "cashback"],
            ["Payments"],
            ["payments", "PAYMENTS"],
        )

        self.assertEqual(result["total_keyword_matches"], 1)
        self.assertEqual(result["total_topic_matches"], 1)
        # K = 1/2 = 50, T = 1/1 = 100 -> 0.6*50 + 0.4*100 = 70
        self.assertEqual(result["relevance_score"], 70.0)
