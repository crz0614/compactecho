"""Behavioral acceptance for both public priority queue implementations."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path.cwd()))
from boltons.queueutils import HeapPriorityQueue, SortedPriorityQueue


class QueueBehavior(unittest.TestCase):
    def test_membership(self):
        for queue_type in (HeapPriorityQueue, SortedPriorityQueue):
            q = queue_type()
            self.assertNotIn("a", q)
            q.add("a", 1)
            q.add(None, 2)
            q.add(("group", 7), 3)
            self.assertIn(None, q)
            self.assertIn(("group", 7), q)
            q.add("a", 4)
            q.remove(None)
            self.assertNotIn(None, q)
            self.assertIn("a", q)
            self.assertNotIn("unknown", q)
            self.assertEqual(len(q), 2)
            self.assertEqual(q.pop(), "a")
            self.assertNotIn("a", q)
            self.assertEqual(q.pop(), ("group", 7))
            self.assertNotIn(("group", 7), q)

    def test_discard(self):
        for queue_type in (HeapPriorityQueue, SortedPriorityQueue):
            q = queue_type()
            self.assertIsNone(q.discard("unknown"))
            q.add("first", 2)
            q.add("second", 2)
            q.add(None, 3)
            q.add(None, 4)
            q.add("last", 1)
            self.assertIsNone(q.discard(None))
            self.assertIsNone(q.discard(None))
            self.assertEqual(len(q), 3)
            self.assertEqual(q.peek(), "first")
            self.assertIsNone(q.discard("last"))
            with self.assertRaises(KeyError):
                q.remove("last")
            q.add("last", 2)
            self.assertEqual([q.pop(), q.pop(), q.pop()], ["first", "second", "last"])
            self.assertIsNone(q.discard("first"))
            self.assertEqual(len(q), 0)
            with self.assertRaises(IndexError):
                q.pop()


if __name__ == "__main__":
    unittest.main()
