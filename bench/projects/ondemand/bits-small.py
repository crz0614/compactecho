"""Direct behavior tests for the module deprecation helpers."""
from pathlib import Path
import sys
from types import ModuleType
import unittest
import warnings

sys.path.insert(0, str(Path.cwd()))
from boltons import deprutils


class DeprecationTests(unittest.TestCase):
    def setUp(self):
        self.name = "_temporary_test_module"
        module = ModuleType(self.name)
        module.first = self.value = object()
        module.second = 0
        sys.modules[self.name] = module
        self.addCleanup(sys.modules.pop, self.name)

    def test_once(self):
        register = deprutils.deprecate_module_member
        register(self.name, "first", "old message")
        register(self.name, "second", "second message")
        register(self.name, "later", "added later")
        mod = sys.modules[self.name]
        with warnings.catch_warnings(record=True) as seen:
            warnings.simplefilter("always")
            with self.assertRaises(AttributeError):
                mod.later
            mod.later = None
            for _ in range(2):
                self.assertIs(mod.first, self.value)
                self.assertEqual(mod.second, 0)
                self.assertIsNone(mod.later)
            register(self.name, "first", "replacement")
            self.assertIs(mod.first, self.value)
            self.assertIs(mod.first, self.value)
        self.assertEqual([str(w.message) for w in seen],
                         ["old message", "second message", "added later", "replacement"])
        self.assertTrue(all(w.category is DeprecationWarning for w in seen))

    def test_cancel(self):
        cancel = deprutils.undeprecate_module_member
        self.assertIs(cancel(self.name, "first"), False)
        register = deprutils.deprecate_module_member
        register(self.name, "first", "obsolete")
        register(self.name, "second", "still deprecated")
        mod = sys.modules[self.name]
        self.assertIs(cancel(self.name, "first"), True)
        self.assertIs(cancel(self.name, "first"), False)
        with warnings.catch_warnings(record=True) as seen:
            warnings.simplefilter("always")
            self.assertIs(mod.first, self.value)
            self.assertEqual(mod.second, 0)
            register(self.name, "first", "again")
            self.assertIs(mod.first, self.value)
        self.assertEqual([str(w.message) for w in seen], ["still deprecated", "again"])


if __name__ == "__main__":
    unittest.main()
