"""Decide whether paired whole-session estimates justify enabling a change."""

from fractions import Fraction
from math import isfinite


def _number(value):
    # Only accept JSON numbers. Booleans compare equal to integers in Python.
    return type(value) is int or (type(value) is float and isfinite(value))


def _ratio(value):
    # Decimal comparisons keep exactly 5% from passing due to float rounding.
    return Fraction(str(value) if type(value) is float else value)


def gate(pairs, noise):
    """Require every (off, on, both_correct, extra_commands) pair to save.

    Controls are signed fractional changes from matching no-op runs.
    Compare total savings against the worst control and a strict 5% floor.
    """
    if not isinstance(pairs, (list, tuple)) or len(pairs) < 6:
        return False
    if not isinstance(noise, (list, tuple)) or len(noise) < 2 or not all(map(_number, noise)):
        return False

    threshold = max(Fraction("0.05"), _ratio(max(map(abs, noise))))
    total_off = total_on = 0
    for pair in pairs:
        if not isinstance(pair, (list, tuple)) or len(pair) != 4:
            return False
        off, on, correct, extra = pair
        if correct is not True or extra is not False:
            return False
        if not (_number(off) and _number(on) and 0 < on < off):
            return False
        total_off += _ratio(off)
        total_on += _ratio(on)
    return total_off - total_on > threshold * total_off
