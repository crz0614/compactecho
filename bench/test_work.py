"""Offline integrity and accuracy checks for the work report."""

from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import tempfile
import unittest

from .work_report import WORK, load, report


class WorkResults(unittest.TestCase):
    def test_no_missing_or_duplicate_results(self):
        lines = WORK.read_text().splitlines()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'copy.jsonl'
            for data in [lines[1:], lines + lines[:1]]:
                path.write_text('\n'.join(data))
                with self.assertRaises(ValueError):
                    load(path)

    def test_cannot_hide_overcount_or_misprice(self):
        lines = WORK.read_text().splitlines()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'copy.jsonl'
            for correction in [dict(credits=0.001), dict(repeatedBytes=10**9), dict(verified=False)]:
                path.write_text('\n'.join([json.dumps({**json.loads(lines[0]), **correction}), *lines[1:]]))
                with self.assertRaises(ValueError):
                    load(path)

    def test_regression_blocks_the_claim(self):
        rows = load(WORK)
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertTrue(report(rows))
            rows['work', 'ms-parse'].update(hidden=False, correct=False)
            self.assertFalse(report(rows))
        self.assertIn('No consistent advantage established over manual grouping.', out.getvalue())
