"""Offline acceptance checks for whole-session savings."""

import unittest

if __package__:
    from .gate import gate
else:
    from gate import gate


class SavingsGate(unittest.TestCase):
    pairs = [(1, 0.8, True, False)] * 6
    controls = [0.03, -0.04]

    def test_accepts_consistent_savings(self):
        self.assertTrue(gate(self.pairs, self.controls))
        self.assertTrue(gate(self.pairs + [(1, 0.999, True, False)], [0, 0]))

    def test_requires_enough_observations(self):
        for missing in [None, {}, "", [], self.pairs[:5]]:
            self.assertFalse(gate(missing, self.controls))
        for missing in [None, {}, "", [], [0.0]]:
            self.assertFalse(gate(self.pairs, missing))

    def test_rejects_any_regression_or_anomaly(self):
        for bad in [
            (1, 1, True, False),
            (1, 1.01, True, False),
            (1, 0.8, False, False),
            (1, 0.8, True, True),
            (1, 0.8, 1, False),
            (1, 0.8, True, 0),
            (1, 0.8, True),
            (1, 0.8, True, False, None),
            None,
            {},
        ]:
            self.assertFalse(gate(self.pairs + [bad], self.controls))

    def test_invalid_numbers(self):
        invalid = [float("nan"), float("inf"), -float("inf"), True, False, "0.01", None, []]
        for value in invalid:
            self.assertFalse(gate(self.pairs, self.controls + [value]))
        for value in invalid + [0, -1]:
            for off, on in [(value, 0.01), (2, value)]:
                self.assertFalse(gate(self.pairs + [(off, on, True, False)], self.controls))

    def test_strict_floor_and_worst_absolute_noise(self):
        self.assertFalse(gate([(1, 0.95, True, False)] * 6, self.controls))
        self.assertFalse(gate(self.pairs, [0, -0.20]))
        self.assertFalse(gate(self.pairs, [0, 0.21]))
        self.assertTrue(gate(self.pairs, [0, 0.199]))

    def test_uses_total_cost_instead_of_mean_percentage(self):
        self.assertFalse(gate(self.pairs + [(100, 99, True, False)], self.controls))


if __name__ == "__main__":
    unittest.main()
